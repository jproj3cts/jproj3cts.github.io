# Simulated visitors to the web site

A visitor is a Claude with a screen, a pointer and typing, and nothing else. It is shown one page and asked what it says
(`first`), or sent to find something (an errand). `visits.mjs` has the visits, `visit.mjs` how to run them, `screen.mjs` the
screen. Only the built copy on this machine is reached: the account service and outside addresses (the calculators' formulas
among them) do not load, so "Failed to fetch" and raw formulas are the copy's, not the site's. Findings: `LEDGER.md`.
