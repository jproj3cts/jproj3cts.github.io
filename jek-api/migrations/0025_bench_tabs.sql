-- A lease for each tab: the tabs (or computers) a person has a bench open to edit in, each renewed as the lease is
-- (0010). The lease is still the person's, one a bench; it ends when the last of their tabs lets go or falls silent,
-- so closing one tab no longer lets go of the bench in another. A page from before this names no tab, kept as ''.
CREATE TABLE bench_tabs (
  bench_id  TEXT NOT NULL REFERENCES benches(id) ON DELETE CASCADE,
  user_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tab       TEXT NOT NULL,
  until     INTEGER NOT NULL,
  PRIMARY KEY (bench_id, user_id, tab)
);
CREATE INDEX bench_tabs_user ON bench_tabs(user_id);
