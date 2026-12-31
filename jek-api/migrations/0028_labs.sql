-- Lab links (src/labs.js): a guided lab a teacher shares, opened at /l/<id> by anyone with the link, no account.
-- The lab itself is in R2 (r2_key, lab/<user>/<id>/<random>), as JEKray wrote it, its PDF manual in it; the row says
-- whose it is, how often it has been opened, and whether it is closed. Nothing about the students is kept.
CREATE TABLE labs (
  id          TEXT PRIMARY KEY,               -- 10 base-32 capitals: the /l/ part of the link
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  r2_key      TEXT NOT NULL,
  size_bytes  INTEGER NOT NULL,
  version     INTEGER NOT NULL DEFAULT 1,     -- counts the times it was replaced: the link stays the same
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL,
  closed_at   INTEGER,                        -- when its teacher closed it; NULL: open
  opens       INTEGER NOT NULL DEFAULT 0,
  opened_at   INTEGER
);
CREATE INDEX labs_user ON labs(user_id, created_at);
-- The accounts that may share labs, put here by the owner (/ops/teachers).
CREATE TABLE teachers (
  user_id     TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  since       INTEGER NOT NULL,
  until       INTEGER,                        -- the day it runs out; NULL: no end
  note        TEXT
);
