---
layout: docs
title: Custom component
permalink: /jek/docs/jekray/electronics/custom-component/
description: Write and test a function that converts a voltage or a current on a JEKray bench, applied to the signal's DC, tones and noise.
element: { palette: Electronics, type: elec, kind: custom }
---

Custom component is experimental. Sign in with a free account or JEKrayPro and open **Settings › Experimental features**. Turn on experimental features and make sure **Custom component** is ticked. If you turn it off later, saved components still run and show their outputs. Turn it back on to edit their functions.

Choose **Add › Circuits › Custom component** to place the part. It starts with one input and one output, both set to **None**, and empty body and return fields.

Select the part to set its input and output in the right-hand panel. Choose Voltage (V) or Current (A) for each port. The function header shows `voltageV` or `currentA`. Write the body in the code field and type the name of the result variable between the parentheses on the return line. Try a sample value with **Test**, then click **Apply** to update the part. What you type is kept with the part while you look at something else, marked as not applied yet; **Revert** puts back the function the block is running. The bench file stores the port types, function body, and return variable.

For a voltage limiter, choose Voltage for both ports and enter this body.

```text
let gain = 2;
let output = gain * voltageV;
if (output > 5) {
  output = 5;
}
```

Type `output` in the return field. An input of 3 V gives 5 V. You can also write a current-to-voltage conversion as `let output = currentA * 1000;` and return `output`. At 1000 V/A, an input of 2 mA gives 2 V.

The body supports numeric `let` and `const` declarations, assignments, and `if/else` blocks. End declarations and assignments with a semicolon. Expressions use JEKray formula syntax, including arithmetic, functions such as `min`, `max` and `abs`, and conditions such as `voltageV > 2 ? 5 : 0`. The body can be at most 2048 characters; a longer one in a file is kept, and the block says it is too long until it is shortened.

## Assumptions

## Tones and noise

The function is applied to the signal as it is in time, with no memory: the output at each instant is the function of the input at that instant.

- **DC alone.** The output is the function of the DC level.
- **Tones.** The input's waveform over one period is put through the function, and the output's DC and harmonics (up to the 99th) are read from the result. A gain of 2 doubles a tone. The limiter above clips a sine that reaches past 5 V, which puts odd harmonics on the output and lowers its DC. `voltageV * voltageV` turns a 1 kHz tone into a DC level and a 2 kHz tone.
- **Noise.** With no tones, the output's mean and rms are the function's over the noise, taken as Gaussian, and its density keeps the noise's shape. With tones, the function is averaged over the noise at each moment of the period, so the DC and tones are exact (`voltageV * voltageV` puts the noise's variance in the DC). The noise in step with the input's is moved by the function's mean slope through the period, and the rest takes the input noise's spectrum ([Limits and clipping](/jek/docs/jekray/electronics/#limits-and-clipping)).

## Assumptions

The function has no memory, so it cannot filter or delay. Tones too far apart in frequency to share a period (they are not all harmonics of one frequency) are not worked out, and the part says so. Noise is taken as Gaussian, and the part of the output's noise not in step with the input's is given the input noise's spectrum. Harmonics above the 99th (the 511th with noise on the input), or above 10 GHz, are left off. Its return variable must be in scope and have a finite numeric value for the input. A mismatch or function error leaves the output unavailable and shows a note in the part panel. The wired output of a configured component with an open input is zero.
