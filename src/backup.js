// The daily copy of the whole database into the private R2 bucket (docs/design/backup.md).
// It reads the rows of every user, so it is the one reader besides src/store.js. It runs only
// from the cron trigger, never from a request, and it writes only to the bucket.

// On Workers Free a cron run gets 10 ms of CPU. A 3 MB copy took about 8 ms to build on a desktop
// CPU (2026-12-14), so past half of that the run logs a warning (docs/design/backup.md).
export const LARGE_BACKUP_BYTES = 1_500_000;

// The epoch names one copy of the database (docs/design/sync.md, "A restored server"). The file
// never carries it: loading the file makes a new one, so each device sees the restore and sends
// its records again.
const NEW_EPOCH = "INSERT INTO server_meta (key, value) VALUES ('epoch', lower(hex(randomblob(8))));";

// One SQL file that `wrangler d1 execute --file` loads into an empty database: the tables, their
// rows, then the indexes. D1's own tables (_cf_*) and SQLite's (sqlite_*) are left out.
export async function dumpDatabase(db) {
  const { results: schema } = await db
    .prepare(
      `SELECT type, name, sql FROM sqlite_master
       WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\'
       ORDER BY type = 'table' DESC, name`,
    )
    .all();
  const tables = schema.filter((item) => item.type === 'table');
  const lines = tables.map((table) => `${oneLine(table.sql)};`);
  const rowCounts = {};
  for (const { name } of tables) {
    if (name === 'server_meta') {
      lines.push(NEW_EPOCH);
      continue;
    }
    const { results: rows } = await db.prepare(`SELECT * FROM ${quoteName(name)} ORDER BY rowid`).all();
    rowCounts[name] = rows.length;
    if (rows.length === 0) continue;
    const prefix = `INSERT INTO ${quoteName(name)} (${Object.keys(rows[0]).map(quoteName).join(', ')}) VALUES (`;
    for (const row of rows) lines.push(`${prefix}${Object.values(row).map(sqlValue).join(', ')});`);
  }
  for (const item of schema.filter((item) => item.type !== 'table')) lines.push(`${oneLine(item.sql)};`);
  return { sql: `${lines.join('\n')}\n`, rowCounts };
}

// Hard limits, far below the R2 free tier: 10 GB-month of storage, 1 million Class A and 10
// million Class B operations a month. Owner's rule (2026-12-14): never reach 10% of any of them.
// Storage is billed by the peak of each day, so the limit holds at every moment. A GB is taken
// as 10^9 bytes, the smaller reading. test/worker/backup.test.js checks each number.
export const BACKUP_LIMITS = {
  keepDays: 90,                 // older daily copies are deleted (deletes are free)
  maxFileBytes: 5_000_000,      // 90 copies of 5 MB stay under maxStoredBytes
  maxStoredBytes: 500_000_000,  // 5% of the free 10 GB, other files in the bucket included
};
// Each run makes one list and at most one put (both Class A) and no get or head (Class B).
// The cron runs once a day, and a second run on the same day does not write.

const DAY_MS = 24 * 60 * 60 * 1000;
const COPY_KEY = /^backups\/(\d{4}-\d{2}-\d{2})\.sql$/;
const copyKey = (date) => `backups/${date.toISOString().slice(0, 10)}.sql`;

// Write today's copy as backups/YYYY-MM-DD.sql (UTC day), then delete the copies older than
// keepDays. A copy that would pass a limit is not written: the run throws, so Cloudflare marks
// it as failed. Files that are not daily copies count toward the storage, and are never deleted.
export async function backUp(db, bucket, now, limits = BACKUP_LIMITS) {
  const key = copyKey(now);
  const stored = await listAll(bucket);
  if (stored.some((object) => object.key === key)) return { key, written: false };

  const { sql, rowCounts } = await dumpDatabase(db);
  const bytes = new TextEncoder().encode(sql).length;
  if (bytes > limits.maxFileBytes) throw new Error(`backup: ${bytes} bytes is over the file limit of ${limits.maxFileBytes}; nothing written`);
  const oldest = copyKey(new Date(now.getTime() - (limits.keepDays - 1) * DAY_MS));
  const expired = stored.filter((object) => COPY_KEY.test(object.key) && object.key < oldest).map((object) => object.key);
  const storedBytes = stored.filter((object) => !expired.includes(object.key)).reduce((sum, object) => sum + object.size, 0) + bytes;
  if (storedBytes > limits.maxStoredBytes) throw new Error(`backup: the bucket would hold ${storedBytes} bytes, over the limit of ${limits.maxStoredBytes}; nothing written`);

  await bucket.put(key, sql, {
    httpMetadata: { contentType: 'application/sql; charset=utf-8' },
    customMetadata: { rows: JSON.stringify(rowCounts), madeAt: now.toISOString() },
  });
  if (expired.length) await bucket.delete(expired);
  return { key, written: true, bytes, storedBytes, deleted: expired.length, rowCounts };
}

// The bucket holds about 90 objects, so one list call (up to 1,000 keys) has them all. A longer
// list means files that no one expected: stop, as their size is unknown.
async function listAll(bucket) {
  const listing = await bucket.list();
  if (listing.truncated) throw new Error('backup: the bucket has more than 1,000 objects; nothing written');
  return listing.objects;
}

// Each schema statement on one line, as D1's exec splits its input on line breaks (the restore
// test uses it). The schema SQL has no text literals, so a run of white space can become one space.
// Row values need no such care: every stored text is an id, an ISO time or JSON, which has no
// raw line break.
const oneLine = (sql) => sql.replace(/\s+/g, ' ').trim();

const quoteName = (name) => `"${name.replaceAll('"', '""')}"`;

function sqlValue(value) {
  if (value === null) return 'NULL';
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value === 'string') return sqlText(value);
  throw new Error(`backup: a value of type ${typeof value} has no SQL form`);
}

const sqlText = (text) => `'${text.replaceAll("'", "''")}'`;
