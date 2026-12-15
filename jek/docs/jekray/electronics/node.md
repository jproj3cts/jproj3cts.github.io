---
layout: docs
title: Node
permalink: /jek/docs/jekray/electronics/node/
redirect_from: /jek/docs/jekray2d/electronics/node/
description: "The JEKray wire node: a junction on the wiring that hands on what reaches it, to route and fan out wires."
element: { palette: Electronics, type: elec, kind: node }
---

<p class="dx-lead">A node is a BNC tee on the wiring: one cable in and two out. It routes cables round a busy bench and splits a signal to two inputs.</p>

## Ports

One point, both its input and its output: wire an output into it, then drag wires out of its centre, three cables in all (a tee has three arms). A fourth is refused; for more, chain a second node on.

## The model

It hands on what reaches it, unchanged: the same DC, tones and noise on every wire out of it. Any output can already feed several inputs, so a node changes nothing in the solution; it only tidies the drawing.

On the bench it is a small dot, with its name shown only when it is selected. Drag its ring to move it. In 3D it is a BNC tee, and each cable ends in a BNC plug on an arm: the two cables heading most along the tee take its side arms, the third its top arm, rising from it before it turns over. A cable on an instrument's or a detector's BNC jack ends in the same plug.

## Settings

A node has no settings.

## Related

- [Electronics: solving the network](/jek/docs/jekray/electronics/#solving-the-network).
