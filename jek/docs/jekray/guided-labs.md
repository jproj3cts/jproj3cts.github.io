---
layout: docs
title: Guided Labs
permalink: /jek/docs/jekray/guided-labs/
description: "Lessons on the JEKray bench: students place the parts, change what the teacher allows and record readings. Two are built in, and you can make your own."
---

A guided lab is a lesson that runs on the bench. Slides explain the experiment, the student puts each part in its place,
then changes the settings the teacher has left open and records readings. Your own bench is put aside while a lab is
open and comes back when you leave it.

Open **File › Guided Labs…**. A bench from the cloud has to be closed first (**File › New bench**).

A lab begins by asking whose work it is. The name, student number and class or group are optional and need no account. The name is
shown at the top of each slide, where it can be changed, and is on every row of the readings.

## The two built-in labs

| Lab | What the student measures | What it comes to |
|---|---|---|
| Double-slit interference | The fringe spacing on a screen at 500, 750 and 1000 mm from slits 0.5 mm apart, at 633 nm | 0.63, 0.94 and 1.25 mm, against λL/d of 0.63, 0.95 and 1.27 mm |
| Measuring the speed of light | The delay between two pulses for five positions of a mirror, by putting a cursor on each peak | A straight line whose slope gives 3.00 × 10⁸ m/s |

The readings come from JEKray's own light: the diffracted field on the screen for the slits, and the arrival times of
the traced pulses for the speed of light. **Adapt** opens a copy of either lab to change its slides and what students may adjust.

## Make a lab

Making a lab needs a teacher account. While Guided Labs is on trial we set these up by hand: sign in to JEKray once, then
email [support@jeksys.net](mailto:support@jeksys.net?subject=Teacher%20account%20for%20Guided%20Labs) from the address you signed in with.

1. Choose **Create lab**, or **File › Create a guided lab from this bench…** to start from the bench you have open.
2. Place the parts with **+ Add**. This layout is the one your students will build.
3. In **Student settings**, tick what students may change, set the range of each, and tick the readouts they see.
4. In **Lesson slides**, write the text. Each part has a slide of its own to start from. A PDF manual of up to 8 MB can be attached.
5. Say whether students can sweep a setting. A sweep plots the number readouts you tick, such as a screen's power.
6. **Preview** runs the lab as a student sees it.

A lab you are making is kept in this browser as you go. If the page closes, Guided Labs offers it again under
**Carry on**. **Save** keeps the lab in your account, so you can go on with it from any computer. Students cannot open it until you share it.

### Marked places or free placement

**Placing the parts**, in **Student settings**, sets how much of the layout students work out for themselves.

| Setting | What the student does | What Check layout asks for |
|---|---|---|
| Marked places | Puts each part on its own mark, already facing the right way | Every part on its mark |
| Free | Chooses where each part goes, drags it to move it, and types its position and angle. Every part starts at 0° | Every part on the bench, and at least a tenth of the light your own layout sends to each screen and detector |

With free placement the layout diagram is not shown, and students can go on moving and turning the parts for the rest of
the lab. The two built-in labs have marked places, because their readings are worked out from them.

## Give it to students

**Share link** gives the lab an address. Anyone who opens it goes straight into the lab, with no account and nothing to
install. A PDF manual goes with it.

Guided Labs lists the labs in your account under **My labs**, with how often students have opened each one.

- **Edit** and **Save** a shared lab and the address stays the same and opens the new version. Students who have started keep their results and go back to the first slide.
- **Stop sharing** stops students opening the lab. They cannot get back to results they have not downloaded until you share it again.
- **Make a copy** starts a new lab from one you have. To adapt a colleague's lab, open its link while signed in to your teacher account and choose **Make a copy to edit**.

The student's name and results stay in their own browser. We count how often a lab is opened, and not by whom.

A lab from a link can only fill in a lesson's own words and settings, so one from someone else is safe to open.

## Take results away for a report

Nothing is handed in through JEKray. Students download their own results and write the report themselves, with no account.
**My results**, on the bench and on the slides, lists what there is to take:

| Result | Files |
|---|---|
| Readings from the steps of the built-in labs | CSV, and a graph with the fitted line or λL/d |
| Readings noted with **Note reading**: the settings and the number readouts at that moment | CSV |
| Each sweep | CSV, and a graph for each readout |
| The graphs beside the bench, as they stand | CSV and PNG |
| The setup | A labelled picture, and a CSV of every part's settings |

**Download all (.zip)** has everything in one file. Graphs are black on white for a report, whichever theme the page is in.
Readings and sweeps carry the student's name, number and group, the lab and the time.

To run a sweep, choose a setting under **Sweep**, its range and the number of points. The bench is traced at each step, and
the setting goes back to where it was. In the diffracted field, each step can take half a second or more.

Results are kept in the browser until the student finishes the lab. JEKray asks first if they have not been downloaded.

## Assumptions

- The timing display draws each pulse at its optical arrival time and width. The photodiode's bandwidth and noise are left out, so a real oscilloscope would show broader peaks.
- The error on the speed of light is from the scatter of the points about the line, set by the cursors' 10 ps steps.
- λL/d is the small-angle spacing. The width of the slits shifts the measured peaks from it by about 1%.
