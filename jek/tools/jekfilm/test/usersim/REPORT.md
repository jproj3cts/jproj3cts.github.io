# The Coating designer's QA campaign: findings, 27 Dec 2026

**Finished on the branch, not on main** (the owner, 27 Dec 2026: not to main for now). 56 visits and 10 repeats; nine rounds of repairs, each but the last checked by an agent that did not write it; the owner's
eleven decisions built. `FILM-BUGS.md` has 132 entries: what is left is under its rounds. The same ten jobs, first and repeat visit:

| Average mark, of 7 | First | Repeat |
|---|---|---|
| Easy to start | 6.0 | 6.1 |
| Easy to find things | 4.6 | 5.4 |
| Clear what it is doing | 4.1 | 5.2 |
| Trust | 4.4 | 5.6 |
| Would use again | 4.9 | 5.9 |

No deploy of the API or of the shop worker is needed. JEKray changes in this: a stack newly picked on a face has the published films, coating PDFs order only the limits given, and the shared saving and account
code. What is JEKray's own to mend is in `FOR-JEKRAY-QA.md` (FJ-1 to FJ-18; FJ-15 and FJ-1 first).

## As first found

56 visits. By their own account 44 did the whole job and 12 part of it. **Every figure they ended with was right but where FB-6 (repaired) or FB-56 was the cause.** The stack model agrees with a separate calculation to
rounding, and a coating reads the same on a JEKray bench but for the faults in `FOR-JEKRAY-QA.md`. `FILM-BUGS.md` has 95 entries. No one lost work for good; four ways to lose or misplace it were found.

| Average mark, of 7 | All 56 |
|---|---|
| Easy to start | 5.9 |
| Would use again | 5.2 |
| Easy to find things | 5.1 |
| Trust | 4.4 |
| Clear what it is doing | 4.1 |

What costs trust is what the page leaves unsaid.

## What would help most, in order (about how many visits met it)
1. Say what the figures assume; films with real dispersion (19). 2. Limits that belong to the person (18). 3. Edit the stack as a stack (19). 4. Searches that can be trusted (13).
5. An order sheet that stands alone (10). 6. One design, tied to its face (6). 7. Plots that can be read (12). 8. Plain words (18). 9. Say when what was typed is changed (3).
10. Versions and files that can be told apart (9).

## Decisions for the owner
**Answered by the owner, 27 Dec 2026:** 1 the real indices now, in this campaign, with JEKray tested too (not later, as recommended); 5 offered separately: Optimise stays as quick as it is, and a second
button searches from several starts. 2, 3, 4, 6, 7 and 8 as recommended, all of each. Built.
After the repeat visits (27 Dec 2026, all three as recommended): 9, a limit on a mean is judged at the worst angle, not averaged over the angles; 10, only limits the person gave count in the yield and go in the
order, automatic ones are offered as suggestions, and with none given the page says so before the PDF; 11, the searches aim at the limits given, when there are any.

Everything else is repaired without asking. None of these changes what a saved coating is or reads.

1. **The films' indices.** Each film has one index at every wavelength. *Recommended:* say so now, on the page and in the PDF; then, as a piece of its own agreed with JEKray's side, published n(λ) for the
   named films, in new coatings only, and a table of one's coater's own.
2. **Editing layers.** *Recommended:* insert, move, repeat a pair a number of times, type in quarter waves; a quarter wave stays one when its material changes.
3. **Limits.** *Recommended:* the reflectance needed given on the Design tab; each limit may have its own wavelengths or be left out; T min and a limit at λ₀ offered; automatic ones marked. New optional
   fields in the file, which older pages pass over.
4. **Choose materials** changes the stack at once. *Recommended:* it asks first which materials it may use.
5. **Optimise thicknesses** can stop at a poor answer. *Recommended:* it tries several starts, with Stop. Slower.
6. **λ₀ changed** leaves the layers as they were. *Recommended:* leave them, say so, and offer to rescale them.
7. **Presets.** *Recommended:* a mirror's preset sets the target to High reflector; the V-coat is of SiO2 and Ta2O5 and reaches zero at λ₀, in place of "Mid index".
8. **Plots and small windows.** *Recommended:* a mirror's plot opens on the scale its curve needs, s and p can be drawn over the band, larger numbers, and the layers' buttons always in sight.
