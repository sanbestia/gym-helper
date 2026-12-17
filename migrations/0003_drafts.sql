-- The session in progress (docs/design/data.md, "A session is a copy of its routine"), so that
-- every device of a user shows the same one. One record for each user, with the id `current`.
CREATE TABLE drafts (
  user_id TEXT NOT NULL, id TEXT NOT NULL, updated_at TEXT NOT NULL,
  deleted INTEGER NOT NULL, rev INTEGER NOT NULL, data TEXT NOT NULL,
  PRIMARY KEY (user_id, id)
);
CREATE INDEX drafts_user_rev ON drafts (user_id, rev);
