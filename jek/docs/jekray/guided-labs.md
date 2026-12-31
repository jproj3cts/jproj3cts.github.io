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

## The two built-in labs

| Lab | What the student measures | What it comes to |
|---|---|---|
| Double-slit interference | The fringe spacing on a screen at 500, 750 and 1000 mm from slits 0.5 mm apart, at 633 nm | 0.63, 0.94 and 1.25 mm, against λL/d of 0.63, 0.95 and 1.27 mm |
| Measuring the speed of light | The delay between two pulses for five positions of a mirror, by putting a cursor on each peak | A straight line whose slope gives 3.00 × 10⁸ m/s |

The readings come from JEKray's own light: the diffracted field on the screen for the slits, and the arrival times of
the traced pulses for the speed of light. **Adapt** opens a copy of either lab to change its slides and what students may adjust.

## Make a lab

1. Choose **Create lab**, or **File › Create a guided lab from this bench…** to start from the bench you have open.
2. Place the parts with **+ Add**. This layout is the one your students will build.
3. In **Student settings**, tick what students may change, set the range of each, and tick the readouts they see.
4. In **Lesson slides**, write the text. Each part has a slide of its own to start from. A PDF manual of up to 8 MB can be attached.
5. **Preview** runs the lab as a student sees it.

A lab you are making is kept in this browser as you go. If the page closes, Guided Labs offers it again under
**Carry on**. **Save locally** keeps the finished lab in this browser alone.

## Give it to students

**Export .jeklab** saves the lab as a file, which needs a free account. Students choose **Open .jeklab** in Guided Labs.
A lab opened from a file can only fill in a lesson's own words and settings, so one from someone else is safe to open.

The student's readings are kept in their browser until they finish the lab. **CSV**, on the last slides, exports them
and needs a free account.

## Assumptions

- The timing display draws each pulse at its optical arrival time and width. The photodiode's bandwidth and noise are left out, so a real oscilloscope would show broader peaks.
- The error on the speed of light is from the scatter of the points about the line, set by the cursors' 10 ps steps.
- λL/d is the small-angle spacing. The width of the slits shifts the measured peaks from it by about 1%.
