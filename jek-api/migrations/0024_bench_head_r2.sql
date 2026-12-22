-- A project's current version (its head) may be up to 10 MB. D1 keeps a string of at most 2,000,000 bytes, so a head
-- over 1 MB is kept in R2 instead, under head_key, with head_json left empty; one of 1 MB or less stays in head_json
-- as before (src/benches.js, stowHead and headOf). Existing rows are all small, so none changes.
ALTER TABLE benches ADD COLUMN head_key TEXT;
