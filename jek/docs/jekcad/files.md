---
layout: docs
docs: jekcad
title: Files, the cloud and exports
permalink: /jek/docs/jekcad/files/
description: "Saving and opening .jekcad files, autosave, part studios in the cloud on JEKsuite, STEP import, and STEP and STL export, with what each needs."
---

<p class="dx-lead">A part studio is kept as its feature list, not its geometry. The file is small, and the part is rebuilt from it when you open it.</p>

## .jekcad files

**File › Save as .jekcad** downloads the part studio as a .jekcad file: its variables, its features in order, the rollback bar, and its parts' names, colours and materials. **File › Open** opens one, as does dropping it on the view. Saving and opening the file need no account. The first time you save a document that is still called Untitled, JEKcad asks for a name, offers one and says what the file will be called. **Save** on the bar, and Ctrl+S, download it too, unless you have JEKrayPro: then they save to the cloud (below).

The part studio is kept in this browser as you work and comes back on the next visit. A sketch you had not finished, or a feature's panel you had not closed with OK, comes back open as you left it. **File › New document** asks before it takes changes you have not saved off the page, an open sketch among them, and can save them first. Undo brings the last part studio back, with the sketch open. Deleting a tab or a drawing's sheet asks the same way. The dot at **Save** means there are changes since the last save. **File › Earlier versions in this browser…** lists the copies kept along the way: every few minutes, when the page was closed, and before another document took this one's place.

**File › Share a link…** makes a link to the part studio as it is now. Signed in, it opens on the links you have, and **Make a link** makes one. The link is short (`jeksys.net/c/` and ten letters) and the part studio is kept with your account. JEKsuite's My links lists your links, to delete. A free account keeps three short links at once. When a short link cannot be made, the part studio is written into the link itself, which makes a long link for a big part studio. Anyone with either link opens a copy to look at, turn and measure, marked **copy** beside its name. Changes you make later do not show in a link you made before. Making a link needs a free account, and so does changing what a link opens.

Changing a part studio (sketching, adding or editing features, typing dimensions) needs a free account. Looking at one does not.

A .jekcad file is JSON. Fields a newer JEKcad adds are given defaults when an older file opens.

A Part Studio that takes more than a quarter of a second to make is kept in this browser once made: its parts, not your file. Opening it again reads them back rather than making every feature again. The lens holder in our tests opens in under a tenth of a second this way, against a second the first time. The browser keeps the 24 Part Studios used last, 80 MB at most, and keeps them only when it keeps your work (as autosave does).

## Autosave

The part studio you are working on is kept in this browser as you work. When you come back, it is where you left it. Undo goes back through every change since the page opened.

## The cloud and JEKsuite

Signed in with JEKrayPro, or as a member of a team with a plan, **File › Save to cloud** puts the part studio in your folders or a team's: a window asks for its name and folder, and can make a new folder. **File › Open from Files…** opens one from there. From then on it saves as you work and keeps its history: **File › History in the cloud…** lists its versions on JEKsuite. A newer version saved elsewhere waits until you finish the sketch or close the panel you have open. Your part studios are listed on [JEKsuite](/jek/tools/jeksuite.html#app=jekcad) with your work from the other apps. Open one there and it opens in JEKcad. **New › JEKcad part studio** in JEKsuite starts one. If someone else has it open, JEKcad says who, and you can look, take over, or carry on in a copy. If it was saved in another tab or on another computer while you had changes here, JEKcad asks which to carry on with, and keeps the other.

A part studio in the cloud can be at most 10 MB. An imported STEP file is kept inside the part studio, so a large one can take it over that limit. Keep those as .jekcad files.

## STEP and STL import

**File › Import STEP**, or dropping a .step file on the view, adds an **Import** feature at the rollback bar. Each solid in the file becomes a part. You can fillet, cut and pattern it like any other part. Its faces are named by their order in the file. A file with one part in it gives the part the file's name.

A file that cannot be read leaves nothing in the list, and JEKcad says why. A DXF drawing or a picture goes into a sketch: see [Sketching](/jek/docs/jekcad/sketching/).

**File › Import STEP or STL** takes an .stl file the same way. Its triangles are sewn together and each closed mesh becomes a solid part; triangles that lie flat in one plane are merged into one face, so a mount's flat faces come in as faces you can sketch on, while a curved surface stays its triangles. An STL file has no units: its numbers are taken as millimetres. A mesh of more than 20,000 triangles is refused (it would be too slow to work on); bring the part in as a STEP file, or a coarser mesh. A mesh that is not closed has no inside to make a solid of, so it is left out.

Signed in, **Import STEP or STL** opens your cloud folders, so a STEP file kept there can be used; **From this computer…** takes one from your computer instead, kept in the folder shown too while **Keep it in this folder too** is ticked. The same goes for a sketch's **DXF** and **Picture** tools. An Import feature from the folders says which file and version it came from; when the file has been uploaded again since, its dialog offers the new version (**Version 3 is there now: take it in**). Nothing changes until you take it in.

## Exports

| Export | What it holds |
|---|---|
| **Export all parts as STEP** | Every part, as solids, in millimetres (AP242) |
| **Export all parts as STL** | Every part, as binary STL triangles |
| A part's **⋯ › Export as STEP / STL** | That part alone |

An exported file is named after the document. The tab's name follows where the document has several Part Studios, and for an assembly; the part's name follows when you export one part. A drawing takes its title if it has one.

Exports need a free account. Sign in from the top right; your work stays in the page while you do.

## What each thing needs

| What you do | What it needs |
|---|---|
| Open a .jekcad file, the example or a shared link, look at it, measure it and save it as a .jekcad file | Nothing |
| Change a part studio (sketch, add or edit features, import STEP or STL) | A free account |
| Export STEP or STL | A free account |
| Keep part studios in the cloud, with their history | JEKrayPro, or a team with a plan |
