-- The tables of docs/design/data.md. Every row belongs to one user (the Access `sub`).
-- `rev` is the user's change counter at the last write of the row; the pull asks for rows above
-- the device's last rev. `data` is the whole record as JSON text.

CREATE TABLE user_revs (
  user_id TEXT PRIMARY KEY,
  rev INTEGER NOT NULL
);

CREATE TABLE exercises (
  user_id TEXT NOT NULL, id TEXT NOT NULL, updated_at TEXT NOT NULL,
  deleted INTEGER NOT NULL, rev INTEGER NOT NULL, data TEXT NOT NULL,
  PRIMARY KEY (user_id, id)
);
CREATE INDEX exercises_user_rev ON exercises (user_id, rev);

CREATE TABLE routines (
  user_id TEXT NOT NULL, id TEXT NOT NULL, updated_at TEXT NOT NULL,
  deleted INTEGER NOT NULL, rev INTEGER NOT NULL, data TEXT NOT NULL,
  PRIMARY KEY (user_id, id)
);
CREATE INDEX routines_user_rev ON routines (user_id, rev);

CREATE TABLE sessions (
  user_id TEXT NOT NULL, id TEXT NOT NULL, updated_at TEXT NOT NULL,
  deleted INTEGER NOT NULL, rev INTEGER NOT NULL, data TEXT NOT NULL,
  PRIMARY KEY (user_id, id)
);
CREATE INDEX sessions_user_rev ON sessions (user_id, rev);

CREATE TABLE settings (
  user_id TEXT NOT NULL, id TEXT NOT NULL, updated_at TEXT NOT NULL,
  deleted INTEGER NOT NULL, rev INTEGER NOT NULL, data TEXT NOT NULL,
  PRIMARY KEY (user_id, id)
);
CREATE INDEX settings_user_rev ON settings (user_id, rev);
