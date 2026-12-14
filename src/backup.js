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

// Write today's copy as backups/YYYY-MM-DD.sql (UTC day). A second run on the same day replaces it.
export async function backUp(db, bucket, now) {
  const { sql, rowCounts } = await dumpDatabase(db);
  const key = `backups/${now.toISOString().slice(0, 10)}.sql`;
  await bucket.put(key, sql, {
    httpMetadata: { contentType: 'application/sql; charset=utf-8' },
    customMetadata: { rows: JSON.stringify(rowCounts), madeAt: now.toISOString() },
  });
  return { key, bytes: new TextEncoder().encode(sql).length, rowCounts };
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
