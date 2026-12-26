# JEKsuite's bug ledger: files and saving

What the simulated users met (`SYLLABUS.md`). A **note** is what one visit said, not yet reproduced; a **bug** has been made to happen
again by someone who did not make the visit. Nothing is fixed until the visits are done (owner, 25 Dec 2026).

## Reproduced while scoping (at 8ca2c255)

- **SU-1** Deleting 150 benches at once stops at 120 (the API's limit of writes a minute): the note says only "Too many requests
  just now", not that 120 are in the bin, and gives no Undo. (`binItems`, `ui/home.js`; `moveItems` has the same loop.)
- **SU-2** A search made while in Recent covers only the 24 most recent results: 24 found, where My benches finds 41. (`ui/home.js`, the
  cut to 24 is made on `P.view === 'recent'`, search or not.)
- **SU-3** Signed out at 1366 wide, "Sign in" at the top right is cut off at both sides.

## Notes from visits, to be reproduced

Pilot, 25 Dec 2026, at 74af228c. No work was lost in any of the four.
- **SU-4** (G4D) A Save that fails (the API answering 500) and is retried by itself goes up as a plain save: the version asked for is not in
  the history, though Save promises one, and nothing says that the retry worked.
- **SU-5** (G4D) After a failed save the red message goes in seconds; only the small dot is left, the same as for any change.
- **SU-6** (D1S) JEKsuite's picture of a bench is behind what was saved, also after a reload; it made the person doubt the save.
- **SU-7** (D1S) On JEKray's page the only sign of saving is an unexplained dot; "Saved to the cloud 19:46" is at the foot of the File menu.
- **SU-8** (A2N) Free account: New part studio in JEKsuite, closed untouched, takes the place of the part that was there: Open JEKcad then
  gives a blank document, unsaid, with Undo grey. The part is only in Earlier versions in this browser.
- **SU-9** (A2N) Free account: Recent ("Nothing yet.") and search do not say that work is kept in the browser or in files; "0 B of 1.00 GB used"
  shows room the account cannot use. Save to cloud says "stays here while you sign in" to someone signed in.
- **SU-10** (C1S) Ticking the first row in the table brings up a bar that pushes the rows down, leaving the pointer on another row's tick.
- **SU-11** (C1S) A move has no Undo, and is made as soon as a folder is chosen in the list; the note goes in about 3 s.
- **SU-12** (C1S) With an app's chip pressed the folders stay in the table, so the heading's tick would pick them too (not tried).
- **SU-13** (G4D) Compare names what the person never set ("named: none to on", "beamView: field to none", "coh: none to 0") and counts 11
  changes where one was made: likely defaults written into an older file. "1 change" is said where three were made.
- **SU-14** (G4D) Reloading JEKsuite on a history page goes to My benches.

Second batch, 25 Dec 2026 (parts D, E and G, 23 visits). No visit lost work for good; several could not tell. Letters at the end are visits.

### Work, or what is said about it
- **SU-15 (reproduced by the lead, 3 of 3)** Optics designer: change a radius, close the tab at once, open the design from JEKsuite: the page holds
  the changed design, but the designer draws the stock "New design" (radius 51.5). A radius typed there and saved makes a new
  version without it: the edit went nowhere. The second opening is right. In the visit the closing save had met a 409 at the
  next opening (the page's own save) and no lease was asked for. (D2E)
- **SU-16 (reproduced by the lead, as SU-15)** After the same quick close, or work done offline, File says both "Saved to the cloud" and "Not in the
  cloud": Fork and Cloud history are off, and pressing them shows a JEKrayPro sales window to someone who has it. Saving
  again does not cure it. (D2E, G1S)
- **SU-17** Changes made offline and left as the tab closed stay in the browser until the bench is opened again there, although the page
  said "will save to the cloud when back". JEKsuite shows the old one and says nothing of newer work waiting. (G1S)
- **SU-18** Signed out part way: Save says nothing; pressed again it says "Saving the file needs a free account", as to a stranger. (G5N)
- **SU-19** "Versions kept in this browser" does not list the bench the page has just said is kept in this browser. (G5N, G7S)
- **SU-20** Plan ended: File says "Saving to the cloud shortly", which it cannot; Save downloads a file and does not say that the cloud's copy is the old one. (G7S)
- **SU-21** JEKfilm's bar says "In the cloud, not saved yet · saved to the cloud". (D3S, E5D)
- **SU-22** A cloud bench whose copy is only in the browser, and a file's copy, look the same as the cloud's own in the bar; a bench brought back from
  the browser has no dot though it is not in the cloud. (D8N, D9E)
- **SU-23** Work never saved is not mentioned in JEKsuite to a Pro account either ("No JEKray benchs here yet"). (D8N)
- **SU-7 again**: no words for "saved" on the page: D1E, D4N, D7D, G3S, G8E. **SU-5 again**: G1S, G8E.

### The connection
- **SU-24** Offline, JEKsuite's whole list is replaced by "Could not reach your benches: Failed to fetch", with nothing to press, and it stays so once
  the connection is back. (G1S, G2E)
- **SU-25** An upload, a new folder or a move that fails offline says "Failed to fetch" for 5 s, not what failed; a typed folder name is lost. (G2E)
- **SU-26** The API slow (12 s): Save shows nothing at all until the answer; JEKsuite's History likewise. (G3S)

### Finding the way
- **SU-27** Double-clicking a folder opens it and then whatever file comes under the pointer. (E1E, E3E, G8E)
- **SU-28** Clicking a bench's name on its card does nothing, though the pointer is a hand; the picture opens it. (E1S twice, G7S)
- **SU-14 again** (reload on a history page or in a folder goes to the top): D7D, E1S, E1E, E5D, G2E, G3S, G8E. Browser Back is grey or does nothing in JEKsuite. (D7D, E4S)
- **SU-29** Right-clicking a card gives the browser's menu. (D9E, E1E, E3E, G8E)
- **SU-30** Benches have no Download in their menu, though the banner to an ended plan says they can be downloaded; Download everything says nothing. (G7S)
- **SU-31** Opening a second bench takes over the app's one tab unsaid; "open a copy of each version to look at them side by side" cannot be done. (E2D, E3E, E4S, E6S, G7S)
- **SU-32** "Fork" is not understood as a copy; a fork's menu does not say where its merge is. (E3E)
- **SU-33** The save window's folder list cannot make a folder. (D3S) Return in the New and Save to cloud windows does nothing. (D1E, D2E)
- **SU-34** Saving an Optics design under a new name leaves "New design" in the bar. (D2E)
- **SU-10 again**, and there the bar's red Delete lands under the pointer. (E4S)

### History and compare
- **SU-13 again** (defaults written into an older file shown as 11 to 14 changes): D7D, D9E, E3E, G1S, G8E; a merge's summary says 7 and lists 1. Compare's
  words are not the panel's ("length" for Width) and have no units. (E1S, E1E, G8E)
- **SU-35** Versions made minutes apart all say "just now"; no name can be given to one. (E1S, E1E)
- **SU-36** When the present state is not itself a kept version it is not in the list, so it cannot be compared; with one version Compare is a dead end. (D2E, D3S, D7D)
- **SU-37** Restore moves the rows, leaving the pointer on another version's Restore. (E5D, E6S) A restored bench's picture stays blank after it was opened and saved. (D7D)
- **SU-38** Two histories in every app's File menu, not told apart: D7D, E1E, E5D, E6S.
- **SU-39** A version is made by a save that changed nothing. (E4S; the test's own files are made so: check.)

### Small
- **SU-40** "benchs" for benches on the apps' empty pages. (D5S, D6S, D8N)
- **SU-41** The initials in the account menu's circle sit at its edge, faint. (D5S, D6S)
- **SU-42** "Before opening Opening the bench…" in the versions kept in the browser. (D8N, G5N, G7S)
- **SU-43** On loading, the bar shows Get Pro and Sign in for a moment to someone signed in. (D5S, D7D)
- **SU-6 again** (picture behind, or cropped by the view): D2E, D4N, D5S, D7D, G3S.
- **SU-44** JEKsuite's dark setting did not carry to JEKion. (D6S) Storage used is twice the one file's size, unexplained. (D5S, D6S)

Not faults: the broken picture on Michelson and cavity cards (the test's copies shared one stored picture; mended). To do again: G6, whose account was not in
fact full.

Third batch, 25 Dec 2026 (C1E C2D C4E C7E; then the allowance was low). Every file moved, binned or restored was where the cloud said.
- **SU-45** Deleting a folder is for good: no question, no Undo, not in the Bin, and "Folder deleted" does not say so. (C2D, C4E, C7E)
- **SU-46** What is restored from the bin after its folder was deleted goes to the top, and "Restored 4 benches" does not say where. In the bin the
  Folder column then says "My benches" for all, so where each came from is lost. (C2D, C4E)
- **SU-47** Delete is offered on a folder that is not empty, then refused ("1 folder kept: empty it first") with no way to delete what is in it as
  well. A folder whose row says 0 benches is refused too, for the empty folders inside it. (C2D, C4E, C7E)
- **SU-48** An app's chip stays pressed on going into another folder: right after a move both folders looked empty ("No Files files here."). (C1E)
- **SU-49** Search does not find folders, nor say that it does not. (C4E)
- **SU-50** Dragging ten picked rows shows only the one held. (C1E)
- **SU-51** With one bench picked, the heading's tick unpicks it instead of picking all; there is no Select all with the cards. (C4E)
- **SU-52** No way to take everything out of a folder's folders at once; eight files of one name end up side by side, unsaid. "18 benches" is said of 17 and
  a file. (C7E)
- **SU-53** JEKsuite never says that what it lists is in the cloud. (C1E, C1S, C4E, C7E)
- **SU-54** A strip of the folder shown before stays painted above the new one until scrolled. Perhaps the test's drawing: check. (C1E)
- **SU-10, 11, 12, 14, 29 again**: C1E, C4E, C7E.

Not a fault: a bench's size falling as it is renamed (C2D). The test's copies kept the size of the indented file they were made from; mended.

Fourth batch, 26 Dec 2026 (F, H, I1, on the API with migration 0025). In all six visits of F every version made could still be got back.
### Two places at once
- **SU-55** Someone else is editing, a change here: "Work on a copy" does not make the copy, but says "… is editing this bench … Take over, or work
  on a copy" again. A circle. (F3E)
- **SU-56** A bench replaced by a newer one from another computer, or taken over, says so for a few seconds only; whoever comes back finds their change
  gone, Undo grey, and no word of where it is. (F1D, F2E, F2S twice, F3E)
- **SU-57** "Saved somewhere else" sends people to "Earlier versions (File menu)", which JEKray's menu calls "Versions kept in this browser…". (F1D, F2E,
  F2S) It does not say what differs, and "Save mine over it" is the button picked out. (F1D, F2E, F2S)
- **SU-58** It offers no merge, as "version 6 is no longer in the history", where the version both came from was an autosave not kept. (F1D)
- **SU-59** What is typed just as a newer version comes in is dropped (F1D): US-299 again?
- **SU-60** The "… is editing this bench" notice is pale text on cream in the dark theme, and a tall box over the bench once a panel is open; no way to close it. (F3E)
- **SU-61** A bench brought back from Versions kept in this browser looks like the cloud's own, and Save makes a second of the same name. (F2S)
- **SU-62** JEKsuite's list does not follow what is done on another computer; a rename there is written over unsaid; renaming a deleted one says "No such
  bench." and nothing of the bin. (F4D)
### Files and links
- **SU-63** Several files uploaded, one of a kind not kept: only "Kept 4 files in the folder" is seen, not the one refused. Alone it is told clearly, but not by
  name. The kinds taken are not said beforehand. (H1E, H1S)
- **SU-64** A project already open does not offer the new version of a file it uses, though JEKsuite has just said it would, until the part is picked. (H2D)
- **SU-65** A file's card says no version number, nor that the version before is not kept. (H2D)
- **SU-66** A deleted link says so for a moment over the last shared bench, still named and shown as if the link worked. (H3S)
- **SU-67** A bench opened from a link looks like one's own; the address no longer holds the link. (H3S) No Share in a bench's menu in JEKsuite. (H3S)
- **SU-68** A JEKcad document that holds only a sketch has an empty dark picture. (H1E, H1S)
- **SU-69** "Keep it in this folder too" stands ticked when choosing a file already in the folder. (H1E, H1S, H2D)
- **SU-70** The zip of everything, opened in JEKray, "is not valid JSON at line 47"; it is named jekray-export and nothing says what is in it. (G7S, H4E)
- **SU-71** Opening a bench and picking a part made a new version with nothing changed. (H2D)
- **SU-72** Insert a DXF is found only by guessing at an unlabelled button in a sketch. (H1E, H1S; JEKcad's own, only logged)
- **SU-73** The New window says "in the folder you are looking at" beside "In: My benches", and does not name the folder. (H1E, H2D)
### Teams
- **SU-74** An editor can move their own bench into the team with one choice in a list, unasked, and cannot take it back; Move to does not say why the team's
  files cannot be moved out. (I1S)
- **SU-75** On the bench's page nothing says it is the team's. Who may do what is only in the account menu, and is not explained. (I1S)
- **Again**: SU-7 F2S; SU-13 F1D, H2D; SU-14 H1E; SU-28 F2S; SU-29 F4D, H1E, H4E; SU-30 H4E; SU-33 H1E; SU-36 F3E, H2D; SU-42 F2S; SU-6 G6E.

G6 was not full enough again (the files just fitted): once more, with 5 KB left.

Fifth batch, 26 Dec 2026 (I2, I3, B, C3, C5, C6, J, A). With A2S (SU-8, 9, 23, 40, 42 again) all 62 are made. No file was lost.
### Finding
- **SU-2 again**: B3E ("All 24" for a search that 300 names nearly all match).
- **SU-76** A bench's folder is cut off at its end, with no dots and no tip: the last folder, the one that matters. (B1E, B1S, B2N, B4D, B5S, J2S)
- **SU-77** A new search keeps the page scrolled where it was, so the results open part way down. (B4D, B5S)
- **SU-78** Names sort letter by letter: 10, 14, 2, 20, 4. (B4D)
- **SU-79** The sort box says Name while the rows are by date, after sorting a search by Folder and going into a folder. (B4D)
- **SU-80** No way to see, count or sort everything in all folders. Sizes are not shown finely enough to rank; no year on the dates. (B2N, B3E, B5S, B6E)
- **SU-81** An app's page chip carries into a search and hides its results ("No JEKcad part studios here"). As SU-48. (B3E)
- **SU-82** The rail's rows are squeezed together once the tree is open. (B1S, B2N)
- **SU-83** JEKray does not say which folder the open bench is in; its browser tab says only JEKray. (B2N, B4D, C5S, F5S, A3S, A3E, E4S)
### Folders and picking
- **SU-84** A folder's card counts what is in its folders as its own and does not mention the folders: "0 benches" with two folders in it. A coating or a file
  is called a bench. (A3E, A3S, C3N, C6D; with SU-52)
- **SU-85** A dragged card hides the folder it is over; several picked go as one card (SU-50). (C6D)
### Teams
- **SU-86** A viewer: File > Fork this bench, whose tip promises a bench of their own, is refused ("Your role in this workspace cannot change
  benches.."), as it is aimed at the team; My benches is never offered. (I2N)
- **SU-87** A viewer's bench opens as if it could be saved; told only at Save, after the work. In JEKsuite nothing says view only; dragging does nothing, unsaid. (I2N)
- **SU-88** The owner drags a team's bench into their own files: no question, no Undo, nothing about the others losing it. (I3E)
- **SU-89** The team's Activity shows long codes for names ("bench move out: 308a6d49…"), and a folder deleted is not in it. (I3E)
- **SU-90** "You are an viewer of this team". (I2N) What a role may do is told only in the Invite list. (I3E)
### Phone
- **SU-91** Cards and rows cut names to "Trap for t…"; the list has no date or folder. (J1N, J2S)
- **SU-92** The Bin is at the far end of the strip of apps, two swipes away; the tree's folders are there as icons with no names, one drawn over Recent. (J2S)
- **SU-93** Renaming a bench found by a search makes its card vanish, unsaid. (J2S)
### Arriving
- **SU-94** The first page does not say what a bench is or what each app does; nor that JEKcad needs an account to make anything. (A1N, A1S)
- **SU-95** Signed out, the search takes words and does nothing. (A1N)
- **SU-96** Signed out or free, New bench puts the unsaved one aside unsaid. As SU-8. (A1N, A1S)
- **SU-97** The Upload window does not take the apps' own files (.jekray), nor say to open them in the app. (I2N)
- **SU-98** The browser's own box asks for a fork's name in JEKray. (I2N)
- **Again**: SU-3 A1N, A1S; SU-7 A3S, A3E, B1E, B1S; SU-10 C6D; SU-14 A3S, A3E, B6E, C3N, C5S; SU-19 A1N, A1S, I2N; SU-21 A3S, A3E; SU-22 A1N, A1S; SU-23 A1N, A1S; SU-27 B6E;
  SU-28 B4D, I3E; SU-29 B6E, C3N, I3E; SU-31 B4D, C5S; SU-32 C5S, J1N; SU-33 A3E; SU-36 I3E; SU-41 B5S, C3N, C6D, I3E; SU-45 I3E; SU-49 B4D; SU-53 B5S, C3N, C6D;
  SU-67 J1N; SU-73 A3S, A3E.

Not a fault: a team's folder vanishing under a viewer (I2N): the owner's visit (I3E) was deleting it in the same team at the time.

## Measured (`clarity.mjs`, 26 Dec 2026: 15 screens, dark and light, 1366 and 412 wide)
No control without a name, no page wider than its window, and the body text passes in both looks. What does not:
- **SU-99** Contrast under 4.5: Get Pro 2.8 (white on orange), the COATING tag 2.9, Delete in a card's menu 3.6 (both looks) and in the picked bar 3.2 (dark), the
  ⓘ beside My links and the history 3.2 (light), the account menu's initials 2.1 (SU-41).
- **SU-100** Text under 11 px: the apps' tags on the cards (10.9) and the numbers in the chips (10.7).
- **SU-101** Under 24 px high or wide to press: the rail's rows (20 to 21 on a screen 660 high, SU-82), the ▸ that opens a folder (18), the ticks (16),
  ⓘ (17 × 12), a folder's name in the table (22). Of these the ticks and ⓘ are as small on a phone.
- **SU-102** On a phone the table shows no date, size or folder, so the two of one name cannot be told apart (with SU-91); "Changed … by …" is cut with no tip.
- **SU-103** On a phone the bar takes three rows before the first folder, and the apps' strip cuts JEKcad and all after it off the side (with SU-92).

Old API (before migration 0025), 26 Dec 2026: F1D F2S F2E F3E F5S again, and G6E with an account that is full. No work was lost there either; every
version could be got back. SU-55 to 58, 27, 28, 29 and 13 were met again.
- **SU-104** Storage full: binning a file frees nothing, as the bin counts for its 30 days, and there is no way to empty it or delete for good, nor is
  either said. Someone who is full cannot make room. (G6E) An emptying needs a new API route: the owner's to decide.
- **SU-105** "Keep mine as a copy" puts the copy at the top level, not beside the original, and does not say where. (F1D)

Clarity visits, 26 Dec 2026 (K1N K1S K1E K2S K3N). Of the controls the first two people guessed at, 48 of 58 did as thought.
- **SU-106** JEKray and Coating are two nearly equal ambers in the dots and chips; a folder's dots have no words and their tip is "Open the folder". (K1N, K1S, K1E)
- **SU-107** "Bench" is used for a JEKray file, for any file, and for a coating; the page never says what one is. Optics designer (rail), Optical design (New), and no
  chip of its own. (K1N, K1S, K1E; with SU-52, 84, 94)
- **SU-108** Recent keeps the sort of the folder looked at before: sorted by App, the file changed just now came third. (K1N, K1E)
- **SU-109** An app in the rail opens a page about it, not the app; on it Open JEKray, New bench, New ▾ and Open in JEKray compete. (K1N, K1E)
- **SU-110** On that page the file beside the list follows the pointer, so passing over other rows to its buttons changes which file they act on. (K1N)
- **SU-111** "Open JEKray" brings an example called "Untitled bench", the name of the file just picked, with nothing saying it is an example. (K1N, K1E)
- **SU-112** The rail counts a folder with all inside it (148), All counts the folder alone (18), an app's page that app's alone (100), on one screen, unsaid. (K1N, K1S, K1E)
- **SU-113** History: the pictures and New stand out before the versions; "Open a copy", "Fork" and "Fork from here" are not told apart; nothing says whether Restore throws the
  later ones away. (K1N, K1E)
- **SU-114** The bin's line about 30 days goes once something is in it; no days left; Restore only behind ⋯. (K1N, K1E; with SU-104)
- **SU-115** Account menu: "Your account…" and "Your account on the JEK Systems site" not told apart; Delete account just under Sign out, not red; "monthly, renews 22 Oct 2027". (K1N, K1E; the
  renewal date is the test's)
- **SU-116** Create a team asks for its name in the browser's own box, with no word of what a team is or costs. (K1N; with SU-98)
- **SU-117** Experimental features: every tick shows on under a switch that is off. (K1N, D6S)
- **SU-118** The text over an empty picture ("Its picture is drawn the next time…") is pale grey on near white in the light look. (K1N)
- **SU-119** Signed out part way in JEKcad: "Making and changing parts needs a free account"; Save then downloads a file and its dot goes, as if the cloud had
  it. The tabs do not agree on who is signed in; the bar growing a row moved a box under a click, and a value was typed in the wrong one. (K3N; with SU-18)
- **SU-120** The apps tell of saving differently: JEKfilm in words, the rest by a dot. (K3N, A3S, A3E)
- **Again**: SU-2-like limits unsaid in Recent, SU-5 K2S; SU-7 K2S; SU-10 K1N, K1S, K1E; SU-13 K2S; SU-17 is right on the open page (K2S: it went up by itself once back);
  SU-19 K2S; SU-21 K3N; SU-29 K1E; SU-31 K1E; SU-33 K1E; SU-37 K1N; SU-41 K1N, K1E; SU-78 K1N; SU-79 K1E; SU-82 K1N, K1E; SU-14's Back K1N, K1S, K1E.

Last clarity visits (K4E K5S K5E).
- **SU-121** Someone taken over from, with a change of their own, is not told that a newer version was saved (40 s watched). (K4E)
- **SU-122** Taking a bench over while both had changed asked nothing; the clash was met only when the other closed it. All eight versions were in the history. (K4E: to be
  reproduced first, as it is about overwriting)
- **SU-123** The clash window has no "later" or Cancel, and its title does not say that two versions clash. (K4E; with SU-57)
- **SU-124** The red note about a locked bench lies over the two buttons it speaks of. (K4E) Notes in JEKsuite cover the sort box, the title or the bench's name. (K5S, K5E, G2E, G6E)
- **SU-125** Pictures are drawn in the look the bench was last saved in, so the page mixes dark and light, and cut to the view. (K5S, K5E; with SU-6)
- **SU-126** The ⋯ menu covers the name and picture of the bench it is for. (K5S)
- **SU-127** Move to… needs a second press to show the folders. (K5S)
- **SU-128** Compare: the version picked is not marked, and a long value is cut before the difference, so both sides read the same. (K5E, K5S, H2D)
- JEKray at 1100 wide, only logged: Map half covered by Diffracted field, the parts bar in three rows, labels under the panel. (K5S, K5E)
- **Again**: SU-10, 11, 13, 14, 28 (four more tries), 29, 60, 76, 82, 84, 85, 106, 114.

## Checked, 26 Dec 2026 (by agents who made none of the visits)
- **SU-129 (new, CONFIRMED 4 of 4, work leaves the cloud)** A's change is autosaved, never saved by hand. B opens the bench, or takes it over, with no change of their own, then changes
  and saves: A's version is replaced and is not in the history, though Take over had promised "their last save stays in its history". It is left only in A's own
  browser. Up to ten minutes' work. (`cloud-save.js` sends `over` only when the taker has changes; the API then lets a plain save replace another's autosave.)
- **SU-122 not a fault**: in every order tried what was replaced was in the history. The rest of its kind CONFIRMED: SU-4, 8, 17 (it goes up when the app is next opened in that browser, at any bench), 18, 19, 20, 55, 58,
  61, 71, 86, 96, 105, 119, 121.
- **JEKsuite's page** CONFIRMED: SU-1 (moving too: 120 of 209), 2, 3, 10, 12, 14, 24, 25, 27, 28, 33, 36, 37 (the pointer; not the blank picture), 45 to 49, 51, 62, 63, 76 to 79, 81, 82, 84 (partly), 89, 93,
  95, 108, 110, 112, 126, 127. SU-54 did not happen again.

## Repaired, 26 Dec 2026 (on `claude/qa-jeksuite`)
- **JEKsuite's page, first round**: SU-1 to 3, 10 to 12, 14, 24, 25, 27 to 29, 33 (Return and the folder's name), 36, 37 (the pointer), 40, 41, 45 to 52, 62, 63, 76 to 79, 81, 82, 84, 85, 90, 93, 95, 99 to 101, 106, 108 to 110, 112, 114, 126,
  127. **Second**: SU-9, 13, 17 and 23 (said in JEKsuite), 30, 32, 70, 74, 75, 87 to 89, 104 (its API part waits for the owner's deploy), 128.
- **Saving**: SU-4, 8, 15, 16, 18 to 20, 42, 55 to 58, 61 (by the note), 71, 86, 96, 98, 105, 119, 121, 129. The lead ran the checker's own scripts for SU-129, 86 and 18 again on the merged build: put right.
- **The last decisions**: SU-7, 21, 22 and 120 (saved or not in words, in every app), 17 (unsent changes kept for each file), 53, 107 (My files), 83 (the tab's title).
- Put right since: signed out, Save's tip still begins "Needs a free account" while the note says it rightly.
- **The folder window** (branch `qs-window`): SU-33 (New folder in Save to cloud) and 69 (the tick is for a file from this computer, and goes while one in the folder is chosen).

## Repeat visits, 26 Dec 2026 (twelve, on the branch at e1b45622 with its own API)
The same people and jobs, marks before and after, out of 7: easy to start 6.0 to 6.4, to find things 4.8 to 5.8, clear 3.8 to 4.8, trust 4.7 to 5.3, would use again 5.2 to 5.9. Nothing lost. Still met:
- **SU-130** "Sign in" in the red signed-out note closes the note and does nothing else. (G5N, twice) Pressing Save again changes nothing to be seen. **Fixed** 26 Dec (cloud-conflict 42).
- **SU-60 again** (F3E): the "… is editing" notice, pale on cream, and a tall column over the bench beside an open panel. **Fixed** 26 Dec (cloud-conflict 18).
- **SU-131** At 1366 and 1280 JEKray's saved line is only its mark: the words need the pointer on it. (D1S, B1S, K2S) Offline is only a struck-through mark, and only after an edit. (K2S) **Fixed** 26 Dec (cloud-conflict 58; offline before an edit is still unsaid).
- **SU-132** Clicking a part with nothing changed says "Not saved yet". (F2S, K2S; the page's half of SU-71) **Fixed** 26 Dec (cloud-conflict 58).
- **SU-133** Files lists only each app's last work kept in the browser: after New the one before is gone from it, though in Versions kept in this browser. (A2N) Under the list it says "No files yet". **Fixed** 26 Dec: each app's earlier versions are listed under the kept work and open there (`#versions`).
- **SU-46 again**: the Bin says "My files" of what was in a folder deleted with it. (C2D, C4E) The API forgets the folder: its part waits for a change there. Search leaves the Bin. (C4E) The search is **fixed** 26 Dec; the folder waits for the API.
- **SU-13 again**: "bench: none to b1" on every part, 9 changes for one. (K2S) **Fixed** 26 Dec (merge.test).
- **SU-134** Files shows changes waiting only once it has read them again (G1S: not at first), and sending them needs the app opened: offer it there. "Not connected" stays 10 s and more after the connection is back. (G1S) **Fixed** 26 Dec: marked with no connection too, looked at again every 5 s, and the strip opens the app to send them.
- **SU-135** Opening one's own kept version of a cloud file: the note still offers "Open mine"; Save offers the top folder, not the file's. (F2S) **Fixed** 26 Dec (cloud-conflict 59).
- **SU-6 again**: the picture behind what was saved. (D1S) A restored or merged file has none until opened and saved. (E3E) **Fixed** 26 Dec for the picture behind: the last change's own follows within 20 s (cloud-conflict 60). A page shut sooner than that, and a restored or merged file, still wait for the next opening.
- **SU-136** The clash window lists both sides' differences as if all were made here. (F2S) **Fixed** 26 Dec in JEKray (cloud-conflict 46, 59); the other apps' windows list no differences.
- **SU-137** Signed out part way, Files greets one as a stranger and does not say that work is kept in this browser. (G5N) **Fixed** 26 Dec.
- Small: Undo after 8 s only in the Bin, "Put back all 5" for 4 items (C2D); names cut in Recent though there is room (B1S); "Lab / in" on a phone's card (J1N); "current, not kept as a version yet" of a version just said to be kept (G1S). **Fixed** 26 Dec: "Put back", the names in Recent, "in" on a phone. Left: Undo only in the note and the Bin; the words of the history.
