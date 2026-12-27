# The web site's QA: findings

Round 1, 27 Dec 2026: 16 visits (6 first impressions, 10 errands) to the site with the RF lenses taken off, and a pass by script.
Each was checked on the built page. State: fixed (on `claude/qa-website`), to agree (words or structure: the owner's), owner (a fact only the owner has), left.

| No | Where | What | Seen by | State |
|---|---|---|---|---|
| W1 | Site search | Left out the docs and each calculator: "servo" and "finesse" found nothing or little; the Privacy Policy came first for "JEKray" | E8, script | fixed |
| W2 | 404 | No menu or search | E10, script | fixed |
| W3 | Orange buttons, orange labels | White on the orange 2.8, orange on white 2.4 (4.5 wanted) | script | fixed |
| W4 | Docs, app pages, validation | No share-card tags; JEKray's page had no description | script | fixed |
| W5 | Cavity finesse calculator | Labels half hidden by the boxes under them | E7 | fixed |
| W6 | Home | A stray closing tag | reading | fixed |
| W7 | Home | "Browse the products" leads where little is ready; JEKray said three times, "in development" twice | F1, F2, F3 | to agree |
| W8 | Home, Products | JEKcad and the JEK… names distract from what is on offer | F1, F2, F3, E6 | to agree |
| W9 | Products | Buttons unfold a list of one; each name said twice; software labelled Photonics | F3, E6, E9, E10 | to agree |
| W10 | Menu | Cart shows with nothing to put in it | F1, F2, F3 | to agree |
| W11 | Menu | No way to prices, docs or the universities page | E2, E8, E6 | to agree |
| W12 | Menu | JEKray opens the app, where a page about it was expected | E2 | to agree |
| W13 | JEKray page | Lens design, "free, no account" and what Pro adds each said twice; the designers' text too dense; about ten phone screens | F4 | to agree |
| W14 | Custom solutions | "What we have made" shows only the simulator, beside a gap; no hardware | F5, E4, E9 | to agree, owner |
| W15 | Custom solutions | No rough price, lead time, quantities or who owns the design | F5, E4 | owner |
| W16 | Photodetector | No bandwidth, noise or responsivity; no date. "Coming soon" and "In development" say one thing | F6, E3 | owner; words to agree |
| W17 | Universities | Repeats what JEKray is before the licence; the address to ask is at the bottom | E5 | to agree |
| W18 | Universities | No tier sizes or "from" price; whether one course can buy | E5, E6 | owner |
| W19 | JEKsuite's home (app) | The Optics and Coating designers have no line saying what they do | E1 | left: the apps are out of this |
| W20 | Calculators | Formulas load from another company's server (cdn.jsdelivr.net); the docs have their own copy of a library for it | script | left, to mention |
| W21 | JEKrf (app) | Still offers Quote now for RF lenses | reading | owner |
| W22 | Site header | Off the screen once scrolled | E9 | left |

`proposal-1.patch`: the wording, cuts and menu proposed to the owner on 27 Dec 2026, not yet agreed. Delete it once they are applied or turned down.
