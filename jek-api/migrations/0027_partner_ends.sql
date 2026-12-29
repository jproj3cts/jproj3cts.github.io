-- When the owner ends an approved partner's part in the programme (Partner Terms 7: 30 days' notice), the day it ends.
-- They are emailed the notice and stay a partner until then; the daily run closes them on it. NULL: not ending.
ALTER TABLE partners ADD COLUMN ends_at INTEGER;
