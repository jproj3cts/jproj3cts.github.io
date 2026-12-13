---
layout: docs
title: Reusable boxes
permalink: /jek/docs/jekray/boxes/
description: "Save groups of components as cloud boxes, reuse them in experiments and share them with a team."
---

Cloud boxes are available to JEKrayPro users, including members with a paid team seat.
They contain the original components and connections; light and signals continue through the same simulation engines.

## Create and reuse

Choose **Create Box** to build a template on an empty bench, or select components and choose
**Create Box from Selection**. Save it to **My Boxes** or a team's workspace. Open the corresponding
library and choose **Add to Experiment**. Connections that do not terminate inside the box remain available.

Boxes start with a black cover. Selecting a box reveals its components. Choose **Uncover** to keep them
visible after deselecting. Drag the blue **Rotate Box** handle, or enter **Box rotation** in the panel.
Hold Shift while dragging to snap to 15-degree steps.

## Instance settings and template settings

The panel's diagram selects a component. Changes to its parameters belong to that instance in the current
experiment. A newly inserted instance starts from the template defaults. **Reset Instance** removes the overrides.

**Edit Box Template** opens a separate editor where components can be added, removed or adjusted. The
confirmation lists the affected saved experiments. Saving updates the template and its linked cloud experiments;
individual parameter overrides remain. Cancel restores the experiment without saving the template draft.
An edit that would remove a connected external port is refused until that connection is repaired.

Each template has its own identity. Copying a template with **Save Copy To…** creates an independent one.
Two boxes containing identical components do not share updates unless they refer to the same template.

## Team access and saved work

The team's owner, admins and editors can change its templates. A viewer who has Pro can read and insert
a template, but cannot change it. People outside the workspace cannot access its library.

Save experiments using **Save to cloud** so they can appear in the impact list. Unsaved experiments on
another computer cannot be listed. If a linked experiment is private to another workspace, the confirmation
shows its count without disclosing its name. Open pages check for template updates when focused and
periodically while visible. Concurrent experiment edits use the usual cloud save-conflict dialog.

Historical versions retain their previous contents. Restoring or forking an old experiment follows the current
version of any linked template. Browser recovery copies remain available, but there is no separate local Box library.
