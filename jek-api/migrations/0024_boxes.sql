-- Reusable cloud boxes; identities are independent of their component contents.
CREATE TABLE boxes (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  revision INTEGER NOT NULL,
  content TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  updated_by TEXT NOT NULL REFERENCES users(id)
);
CREATE INDEX boxes_workspace ON boxes(workspace_id);
CREATE TABLE box_versions (
  box_id TEXT NOT NULL REFERENCES boxes(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL,
  content TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  updated_by TEXT NOT NULL REFERENCES users(id),
  PRIMARY KEY (box_id, revision)
);
-- A serialisation barrier for the impact preview and its atomic application.
CREATE TABLE box_epoch (id INTEGER PRIMARY KEY CHECK(id=1), epoch INTEGER NOT NULL);
INSERT INTO box_epoch VALUES (1, 0);
CREATE TRIGGER box_bench_insert AFTER INSERT ON benches BEGIN UPDATE box_epoch SET epoch=epoch+1; END;
CREATE TRIGGER box_bench_update AFTER UPDATE ON benches BEGIN UPDATE box_epoch SET epoch=epoch+1; END;
CREATE TRIGGER box_bench_delete AFTER DELETE ON benches BEGIN UPDATE box_epoch SET epoch=epoch+1; END;
CREATE TABLE box_guard (id TEXT PRIMARY KEY, valid INTEGER NOT NULL CHECK(valid=1));
-- Close the race between validating a bench and committing it, including restores/forks.
CREATE TRIGGER box_current_insert BEFORE INSERT ON benches WHEN EXISTS (
  SELECT 1 FROM json_each(NEW.head_json,'$.boxes') j LEFT JOIN boxes b ON b.id=json_extract(j.value,'$.templateId')
  WHERE b.id IS NULL OR b.revision != json_extract(j.value,'$.revision')
) BEGIN SELECT RAISE(ABORT,'BOX_STALE'); END;
CREATE TRIGGER box_current_update BEFORE UPDATE OF head_json ON benches WHEN EXISTS (
  SELECT 1 FROM json_each(NEW.head_json,'$.boxes') j LEFT JOIN boxes b ON b.id=json_extract(j.value,'$.templateId')
  WHERE b.id IS NULL OR b.revision != json_extract(j.value,'$.revision')
) BEGIN SELECT RAISE(ABORT,'BOX_STALE'); END;
