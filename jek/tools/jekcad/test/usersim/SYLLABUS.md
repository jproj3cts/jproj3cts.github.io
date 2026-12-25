# JEKcad test syllabus

Agreed with the owner, 24 Dec 2026. The question is what JEKcad is like to use, and whether it runs without freezes.
70 visits and about 10 repeats after fixes. Reset point `pre-qa-jekcad` (never push to it, merge into it or delete it); work
on `claude/qa-jekcad`; nothing goes to `main` without the owner's word each time.

## The people
N a newcomer with a 3D printer who has never drawn a part; S an engineering student; E a design engineer from another CAD
program, in a hurry; D a ditherer who undoes and redoes. All work with the mouse; a few have a touchpad with no middle
button (D7, J6). Shortcuts in at most three tasks (A2, whose instructions name them). Free accounts but where a task says signed out or Pro, since
changing a part needs an account. Windows: half 1366 × 768, the rest 1920 × 1080 and 1280 × 720, one 1024 × 700.

## Visits
| Part | Visits |
|---|---|
| A. Arriving | A1N A1S A2N A3N A3E A4S |
| B. Sketching and constraints | B1N B1S B2S B2E B3E B4D B5S B6E B7D B8S |
| C. Features | C1S C2N C3S C4E C5E C6D C7S C8E C9D C10N |
| D. Assemblies and mates | D1S D2N D3E D4S D5D D6E D7N |
| E. Drawings, PDF and DXF | E1S E1E E2E E3N E4D E5S E6E |
| F. Import and export | F1E F2N F3D F4S F5E |
| G. Saving, sharing, going back | G1S G2D G3S G4S G5N G6D G7D |
| H. Every menu and right-click option | H1S H2E H3S H4E H5N H6D |
| I. Whole jobs | I1S I1E I2E I3N I4D I5S |
| J. Mistakes, small screens, heavy parts | J1D J2S J3E J4E J5S J6E |

Order: a pilot (A1N C1S D1S J3E/2), A to C, D to F, G to J, repeats. Two visits at a time and nothing heavy beside them;
checking and fixing between batches. `speed.mjs` measures the targets below (nothing else at work).

## Speed targets
| | Target |
|---|---|
| Dragging, zooming, 3D | 30 frames a second (3D is not judged on a server with no graphics chip) |
| A click answered | 0.2 s |
| Longest freeze of the page | 0.5 s |
| Usable after opening, the download aside | 5 s |
| Rebuilding an ordinary part | 1 s |
| Rebuilding a heavy part | 2 s; past that it shows progress and can be stopped |

## Rules
- One agent finds, a different one reproduces, another fixes. Each fix has a test that fails without it.
- **Waits for the owner**: layout; what is free, needs an account or is Pro; anything that changes the shape of a part already
  saved; the file format; default mouse controls and which constraints are added by themselves; any large change in `shared/`.
- Left out: phones and touch, Firefox and Safari, 3D frame rates, payment, real sign-in, teams, JEKsuite's own pages, the old laptop.
- No JEKray file is changed. A small fix in `shared/` is told to the owner, and all five apps' tests are run.
