// The one data-access module: every query of the app is here, and each one that reads or
// writes user data has `user_id = ?` with the verified user id (the epoch is not user data).
// No other request code sends SQL; the daily backup (src/backup.js) reads every table, from the
// cron trigger only.
import { winners } from '../public/js/shared/merge.js';
import { TABLES } from './changes.js';

const D1_MAX_PARAMS = 100;

export function userStore(db, userId) {
  return {
    push: (changes) => push(db, userId, changes),
    pull: (sinceRev) => pull(db, userId, sinceRev),
  };
}

// Keep each incoming record that is newer than the stored copy, and give it the user's next rev.
// The WHERE on the upsert repeats the same rule inside the write, so two pushes at the same
// time cannot let an older copy win. updatedAt is normalized ISO text, so text order is time order.
async function push(db, userId, changes) {
  const statements = [];
  for (const table of TABLES) {
    const incoming = changes[table];
    if (!incoming.length) continue;
    const stored = await storedVersions(db, userId, table, incoming.map((r) => r.id));
    for (const record of winners(stored, incoming)) statements.push(bumpRev(db, userId), upsert(db, userId, table, record));
  }
  if (statements.length) await db.batch(statements);
  return { written: statements.length / 2, rev: await currentRev(db, userId) };
}

async function currentRev(db, userId) {
  const row = await db.prepare('SELECT rev FROM user_revs WHERE user_id = ?').bind(userId).first();
  return row?.rev ?? 0;
}

async function storedVersions(db, userId, table, ids) {
  const stored = new Map();
  for (let i = 0; i < ids.length; i += D1_MAX_PARAMS - 1) {
    const chunk = ids.slice(i, i + D1_MAX_PARAMS - 1);
    const marks = chunk.map(() => '?').join(', ');
    const { results } = await db
      .prepare(`SELECT id, updated_at FROM ${table} WHERE user_id = ? AND id IN (${marks})`)
      .bind(userId, ...chunk)
      .all();
    for (const row of results) stored.set(row.id, { id: row.id, updatedAt: row.updated_at });
  }
  return stored;
}

const bumpRev = (db, userId) =>
  db.prepare('INSERT INTO user_revs (user_id, rev) VALUES (?, 1) ON CONFLICT (user_id) DO UPDATE SET rev = rev + 1').bind(userId);

const upsert = (db, userId, table, record) =>
  db
    .prepare(
      `INSERT INTO ${table} (user_id, id, updated_at, deleted, rev, data)
       VALUES (?1, ?2, ?3, ?4, (SELECT rev FROM user_revs WHERE user_id = ?1), ?5)
       ON CONFLICT (user_id, id) DO UPDATE SET
         updated_at = excluded.updated_at, deleted = excluded.deleted, rev = excluded.rev, data = excluded.data
       WHERE excluded.updated_at > ${table}.updated_at`,
    )
    .bind(userId, record.id, record.updatedAt, record.deleted ? 1 : 0, JSON.stringify(record));

// Every record of the user above `sinceRev`, the user's current rev, and the database's epoch.
// One batch is one transaction, so the rev and the rows come from the same moment. The epoch
// is the one query with no user_id: it is not user data.
async function pull(db, userId, sinceRev) {
  const [epochResult, revResult, ...tableResults] = await db.batch([
    db.prepare("SELECT value FROM server_meta WHERE key = 'epoch'"),
    db.prepare('SELECT rev FROM user_revs WHERE user_id = ?').bind(userId),
    ...TABLES.map((table) =>
      db.prepare(`SELECT data FROM ${table} WHERE user_id = ? AND rev > ? ORDER BY rev`).bind(userId, sinceRev),
    ),
  ]);
  const changes = Object.fromEntries(
    TABLES.map((table, i) => [table, tableResults[i].results.map((row) => JSON.parse(row.data))]),
  );
  return { rev: revResult.results[0]?.rev ?? 0, epoch: epochResult.results[0].value, changes };
}
