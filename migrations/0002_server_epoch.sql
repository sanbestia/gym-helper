-- The identity of this copy of the database (docs/design/sync.md, "A restored server").
-- Every pull returns the epoch. A device that sees a new epoch knows that the server is
-- another copy (a restore) and sends all of its records again. A backup file never carries
-- the epoch: restoring it makes a new one.
CREATE TABLE server_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
INSERT INTO server_meta (key, value) VALUES ('epoch', lower(hex(randomblob(8))));
