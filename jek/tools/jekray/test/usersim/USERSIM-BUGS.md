# JEKray bugs found by the user simulator

A ledger kept by the user simulator's visits (`README.md` here): someone who has only a mouse, a keyboard and the screen
builds a bench from nothing. Each entry was reproduced by the session that went through the visit before it was written
down. Visits only add entries at the end; whoever fixes one marks its status (fixed in <commit>; not a bug, with why; or
can't reproduce) and leaves it in place.

Entry format: `## US-<n>: <title>` then Status, Kind (bug or usability), Area, Found (date, brief, person, screen size, commit),
What happens, Expected, Reproduce. "Confirmed" means made to happen again on purpose; "reported" means seen once and not
yet made to happen again. Seen again in a later visit: a "Seen again" line with the date and brief.

---
