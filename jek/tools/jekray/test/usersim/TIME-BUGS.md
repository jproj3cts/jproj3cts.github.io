# The third campaign's ledger: time on the bench

Findings of the campaign in `SYLLABUS-3.md`, tested at `c0ddb16b`. Each gives the bench file (`files/`, or an example), the light model,
the time view and the steps. Status: **to check** (a claim), **confirmed**, **fixed** (with the commit), **for the owner**, **not a fault**.

## TB-1: the overview map lies over a part, and a drag meant for the part moves the bench out of sight
- Status: to check. Seen by `speed.mjs`, window 1366 × 768.
- Bench: `modulated-beam`; Gaussian beams; Steady state (and Live).
- Steps: open the bench, Fit, click the photodiode at its lower half (its panel opens), drag it from there.
- What happens: the map is drawn over the photodiode; the drag is taken by the map and the bench leaves the view. Its X stays 100 mm.
- Expected: the map stands clear of parts, as the release notes say, or a press on a part under it takes the part.
