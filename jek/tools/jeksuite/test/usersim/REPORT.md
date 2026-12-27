# JEKsuite QA campaign: findings, 26 Dec 2026

76 visits: the 62 of the syllabus, 6 more on the API as it was before migration 0025 (one of them the storage-full visit, whose first two tries were not full), and 8 on clarity. **No one lost work for good in any
of them.** `SUITE-BUGS.md` has 128 entries, most still one person's word: each is to be reproduced before it is fixed. What has been fixed since is at the end of that file and in *Where it ended*, below.

Average marks of the first 61 visits, out of 7: easy to start 6.0, would use again 5.5, easy to find things 5.0, trust 5.0, clear what it is doing 4.2.

## Where it ended
Twelve of the visits were made again on the branch with everything built (26 Dec 2026): the same people and jobs, nothing lost, eleven done and one partly.

| Average mark, out of 7 | before | after |
|---|---|---|
| Easy to start | 6.0 | 6.4 |
| Easy to find things | 4.8 | 5.8 |
| Clear what it is doing | 3.8 | 4.8 |
| Trust | 4.7 | 5.3 |
| Would use again | 5.2 | 5.9 |

What they still met (SU-130 to 137, and SU-6, 13, 46 and 60 again) has been repaired since, each with a check, and has not been visited again. Left: the Bin
forgets the folder of a file deleted with its folder (needs the API), the picture of a file shut within 20 s of its last change, and a tab for each file
(decision 7, to be built by itself). `clarity.mjs`, 17 screens in both looks at two widths: nothing cut off without a tip, no control without a name, no page
too wide; three kinds of link are 20 px high.

## What matters most
1. **Work that can go astray or look lost.** A design reopened as a stock lens, edits to it not saved (SU-15, reproduced). "Work on a copy" refused in a circle (55).
   Taking over with changes on both sides, unasked (122). A viewer's or a signed-out person's work kept, but nowhere they are shown (18, 19, 86, 87, 119).
   A blank document in the place of the last one (8, 96). Changes made offline waiting unsaid (17).
2. **Saying what has happened.** Saved or not is a dot (7, 120); two statements at once (16, 20, 21); a replaced bench says so for seconds (56); "Earlier versions" is not in the menu (57);
   offline is "Failed to fetch" and stays (24, 25); a refused file unsaid (63).
3. **Getting stuck.** A full account cannot make room (104). 120 writes a minute stop a big delete part way (1). Folders deleted for good, unasked (45 to 47).
4. **Finding and opening.** Click on a name does nothing (28); a double-click on a folder opens a file (27); search from Recent covers 24 (2); the folder's name cut off (76); reload and Back
   (14); Recent not by date (108); the pointer changes the file acted on (110).
5. **Reading and understanding.** Compare full of defaults and code names (13, 128); bench, fork, workspace (32, 107); JEKray's and Coating's colours (106); contrast, small text and small
   targets (60, 99 to 101); a phone (91, 92, 102, 103).

## Decisions for the owner
**The owner said yes to all twelve as recommended, 26 Dec 2026.** For 12 (phones) pictures are shown to the owner before it is built.

Each with what is recommended. Everything else above is repaired without asking, and nothing here changes a saved file.

1. **Empty the Bin.** Storage counts the Bin for 30 days and nothing can be deleted for good. *Recommended:* add Delete for good and Empty the Bin, each asking first. Needs an API change, in the deploy at the
   end; no migration.
2. **Deleting a folder that has files in it.** Refused today. *Recommended:* ask once, then put its files in the Bin and delete the folder, with an Undo that puts all of it back.
3. **Say in words whether work is saved**, beside the name in every app, as the Coating designer does: "Saving…", "Saved to the cloud 14:02", "Not saved: offline, kept in this browser". *Recommended:* yes.
4. **Save sooner.** A change goes up to 30 s after it is made. *Recommended:* about 5 s after the last change, and at least every 30 s while working.
5. **"Fork" becomes "Make a copy"** in menus and buttons. *Recommended:* yes; the history still shows what came from what.
6. **"My benches" becomes "My files"**, and each thing is called what it is (bench, coating, part, design, file). *Recommended:* yes. It touches every app's menu and the docs.
7. **A tab for each file.** Opening a second one replaces the first in the app's one tab. *Recommended:* each file in its own tab, and one already open brought forward. The tab says the file's name.
8. **Work kept only in this browser, shown in JEKsuite** (free, signed out, or never saved): a short list, "In this browser only", with Open. *Recommended:* yes.
9. **Teams.** *Recommended:* ask before a file is moved into or out of a team; mark a viewer's files "View only"; a viewer's copy goes to their own files.
10. **Colours.** Coating is a shade of JEKray's yellow on purpose. *Recommended:* a clearly different colour in JEKsuite, and darker text on the orange Get Pro.
11. **An app's page.** Four starting buttons compete. *Recommended:* keep two, "Open JEKray" and "New bench"; the file beside the list changes at a click, not as the pointer passes.
12. **Phones.** *Recommended:* a menu button holding apps, folders and Bin, two-line names, and dates in the list. Pictures first.
