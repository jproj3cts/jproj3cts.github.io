---
layout: docs
title: Custom component
permalink: /jek/docs/jekray/electronics/custom-component/
description: Write and test a function that converts a DC voltage or current on a JEKray bench.
element: { palette: Electronics, type: elec, kind: custom }
---

Custom component is experimental. Sign in with a free account or JEKrayPro and open **Help › Experimental features**. Turn on experimental features and make sure **Custom component** is ticked. If you turn it off later, saved components still run and show their outputs. Turn it back on to edit their functions.

Choose **Add › Circuits › Custom component** to place the part. It starts with one input and one output, both set to **None**, and empty body and return fields.

Select the part to set its input and output in the right-hand panel. Choose DC voltage (V) or DC current (A) for each port. The function header shows `voltageV` or `currentA`. Write the body in the code field and type the name of the result variable between the parentheses on the return line. Try a sample value with **Test**, then click **Apply** to update the part. The bench file stores the port types, function body, and return variable.

For a voltage limiter, choose DC voltage for both ports and enter this body.

```text
let gain = 2;
let output = gain * voltageV;
if (output > 5) {
  output = 5;
}
```

Type `output` in the return field. An input of 3 V gives 5 V. You can also write a current-to-voltage conversion as `let output = currentA * 1000;` and return `output`. At 1000 V/A, an input of 2 mA gives 2 V.

The body supports numeric `let` and `const` declarations, assignments, and `if/else` blocks. End declarations and assignments with a semicolon. Expressions use JEKray formula syntax, including arithmetic, functions such as `min`, `max` and `abs`, and conditions such as `voltageV > 2 ? 5 : 0`.

## Assumptions

The component reads the DC level on the wire, omitting tones and noise, and produces a DC level. Its return variable must be in scope and have a finite numeric value for the input. A mismatch or function error leaves the output unavailable and shows a note in the part panel. The wired output of a configured component with an open input is zero.
