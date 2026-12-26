# JEKsuite test syllabus: files and saving

Agreed with the owner, 25 Dec 2026. **All visits come first; nothing is fixed until they are done.** Reset point
`pre-qa-jeksuite` (never push to it, merge into it or delete it); work on `claude/qa-jeksuite`; nothing goes to `main` without the
owner's word each time. The owner's old laptop is not used.

Three questions, in this order. Does anyone lose work, or get told it is saved when it is not? Could an ordinary person work out
where their file went? Does it run without freezes? 62 visits and about 10 repeats after fixes. The simulated users work
as in JEKray's and JEKcad's campaigns: a mouse, a keyboard for typing into boxes, and the screen.

## The people
N a newcomer; S a student with a term's work; E an engineer in a hurry with years of files; D a ditherer who moves things and
puts them back. Accounts: signed out (–), free (F), Pro (P), team owner, editor and viewer (T). Window 1366 × 768 for half,
the rest 1920 × 1080 and 1280 × 720. The full account holds 300 files: long names, the same name many times, folders six deep.

## Visits
| Part | What they are asked to do | Visits |
|---|---|---|
| A. Arriving | find out what JEKsuite is, signed out, free and Pro with nothing saved; start something and find it again | 6 |
| B. Finding | a bench from last week, one of forty "Untitled bench", one in a deep folder; search, sort, chips, Recent, the table | 7 |
| C. Putting in order | sort 60 loose files into folders; rename, copy, move, drag, pick many; delete, get it back from the bin, Undo | 8 |
| D. Saving from each app | make it, save it, close the tab, find it in JEKsuite, change it: JEKray, Optics designer, JEKfilm, JEKcad; once each JEKrf and JEKion | 10 |
| E. Versions | an old version opened, compared, restored; a fork and its merge; which copy is the latest? | 7 |
| F. Two places at once | one bench in two tabs, on two computers, and by two people | 6 |
| G. When it goes wrong | the connection lost in a save and in an upload; the API slow, then down; signed out part way; storage full; the plan ended; too many requests | 8 |
| H. Files and links | upload .stl, .step, .zmx, .dxf and a picture, use them, upload a newer one; share links; Download everything | 5 |
| I. Teams | an editor, a viewer and an owner each do what they may, and try what they may not; moving a bench out of a team | 3 |
| J. A phone | find and open a bench, send its link, bin a file and get it back | 2 |
| K. Clarity (added by the owner, 26 Dec 2026) | say what each screen and control is for before touching it; what each state of saving makes one believe; the light look in a small window | 8 |

Order: a pilot (one each of A, C, D, G), then D to G, as losing work matters most, then the rest, then repeats.

After every visit in C to I the lead's script compares what is in the local database with what the person was told: every
"saved", "moved" and "deleted" must be true, and nothing they made may be in neither the cloud, the bin, the history nor the browser.

`clarity.mjs` measures what a script can: contrast, text size, the size of what is pressed, and text cut off, on every JEKsuite screen in
both looks, at a laptop's and a phone's width.

## Speed targets
A click answered in 0.2 s; no freeze over 0.5 s; 300 files listed within 1 s of the API's answer; anything over 1 s shows progress.

## Rules
- Saving faults found inside any app are fixed; other faults there are only logged. JEKrf and JEKion get one saving visit each.
- One agent finds, a different one reproduces, another fixes. Each fix has a test that fails without it.
- **Waits for the owner**: layout; what is free, needs an account or is Pro; file formats; the API's limits; any migration; any
  large change in `shared/`. A fix in `jek-api/` is marked as needing the owner's deploy, and the pages must work without it.
- After a change in `shared/`, all five apps are rebuilt and tested, and `jek/tools/jekray/test/cloud-conflict.mjs` run.
- Only a local copy of the API with made-up accounts. Left out: payment, real sign-in, Firefox and Safari.

## Seen while scoping (each reproduced once on the local copy at 8ca2c255; not yet in a ledger)
1. Deleting 150 benches at once stops at 120 (the API's limit of 120 writes a minute). The note says only "Too many requests
   just now": not that 120 are in the bin, and with no Undo. Moving many goes through the same kind of loop (from reading, not run).
2. A search made while in Recent covers only the 24 most recent results: 24 found, where the same words from My benches find 41.
3. Signed out at 1366 wide, "Sign in" at the top right is cut off at both sides (also in JEKcad's report).
