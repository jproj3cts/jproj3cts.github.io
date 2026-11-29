-- Files in the cloud folders: what an app reads in (a .stl, a .step, a .zmx or .zar, a .dxf, a picture), kept in
-- the same folders as the projects and listed, moved, renamed, binned and shared with them (src/files.js). A file
-- is a row of benches with tool 'file': its name is the file's own (with its extension), head_json says what it is
-- ({"format":"jekfile","ext":"stl",…}, written by the API only), head_version counts its uploads, and its bytes are
-- one object in R2, file_key, the latest upload only (an upload replaces the one before; a project that took the
-- file in keeps its own copy and the version it took). A project has no file_key.
ALTER TABLE benches ADD COLUMN file_key TEXT;

-- My parts become projects: each kept part a project of its own in a folder named "My parts" ("Team parts" in a
-- team) at the top of its workspace, which a person opens and copies parts from as from any project. A JEKray part
-- (a 'jekray-clip': elements, fibres, assemblies, mates) becomes a .jekray holding just that part; a JEKcad part,
-- kept with its whole Part Studio, becomes that Part Studio as a .jekcad. Each keeps its part's id, name and dates,
-- so this is safe to run again: a part already moved is left alone. The parts table stays, unchanged, for a release.
INSERT INTO folders (id, workspace_id, parent_id, name, created_at)
  SELECT 'parts-' || w.id, w.id, NULL, CASE w.kind WHEN 'personal' THEN 'My parts' ELSE 'Team parts' END,
         (SELECT MIN(created_at) FROM parts WHERE workspace_id = w.id)
    FROM workspaces w
   WHERE EXISTS (SELECT 1 FROM parts p WHERE p.workspace_id = w.id)
     AND NOT EXISTS (SELECT 1 FROM folders f WHERE f.workspace_id = w.id AND f.parent_id IS NULL
                        AND f.name = CASE w.kind WHEN 'personal' THEN 'My parts' ELSE 'Team parts' END);

INSERT OR IGNORE INTO benches (id, workspace_id, folder_id, name, head_json, head_version, size_bytes,
                               created_at, created_by, updated_at, updated_by, tool)
  SELECT id, workspace_id, folder_id, name, c, 1, length(CAST(c AS BLOB)), created_at, created_by, updated_at, created_by, tool
    FROM (SELECT p.id, p.workspace_id, p.name, p.created_at, p.created_by, p.updated_at,
                 (SELECT f.id FROM folders f JOIN workspaces w ON w.id = f.workspace_id
                   WHERE f.workspace_id = p.workspace_id AND f.parent_id IS NULL
                     AND f.name = CASE w.kind WHEN 'personal' THEN 'My parts' ELSE 'Team parts' END
                   ORDER BY f.created_at LIMIT 1) AS folder_id,
                 CASE WHEN json_extract(p.content, '$.format') = 'jekcad-part'
                      THEN json_set(json_extract(p.content, '$.studio'), '$.format', 'jekcad', '$.version', 1, '$.name', p.name)
                      ELSE json_set(json_remove(p.content, '$.from'), '$.format', 'jekray', '$.version', 1, '$.name', p.name)
                 END AS c,
                 CASE WHEN json_extract(p.content, '$.format') = 'jekcad-part' THEN 'jekcad' ELSE 'jekray' END AS tool
            FROM parts p
           WHERE json_valid(p.content));
