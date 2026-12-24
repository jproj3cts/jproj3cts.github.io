# The user simulator, for JEKcad

A simulated user opens JEKcad and does one job with a mouse, a keyboard for typing into boxes, and what is on the screen.
Copied from JEKray's (`jek/tools/jekray/test/usersim/` on `qa-campaign-2`, December 2026) and changed for JEKcad; the two
are kept apart. The tasks, people and rules are in `SYLLABUS.md` (as given to the users in `tasks.mjs`), what was found in
`CAD-BUGS.md`.

The user is a Claude started in an empty folder with the screen's tools and nothing else. The browser is a real window on a
display of its own. The page is a frozen copy of the repository on localhost, its accounts a copy of the API on this machine:
nothing reaches jeksys.net, its API or the usage counts.

```
apt-get update && apt-get install -y xvfb xdotool openbox ffmpeg
cp -r <repository>/jek-api /tmp/api && (cd /tmp/api && npm ci)      # its database and secrets are made up
node api.mjs --dir /tmp/api                                       # leave it running (port 8787)
mkdir -p /tmp/site && git archive HEAD | tar -x -C /tmp/site      # what the users are served
USERSIM_SITE=/tmp/site node campaign.mjs --out /tmp/visits --api /tmp/api --at 2 A1N C1S J3E/2
node replay.mjs /tmp/visits/C1S --to 41 --api /tmp/api            # its actions again, in a fresh browser
```

`/2` holds the page's process, its kernel worker included, to half a core (a cgroup, so root is needed): Chrome's own
slowing does not reach workers. `campaign.mjs` skips visits already made and hands out no more past 70% of the five-hour
allowance or 80% of the week.

A visit's folder holds `report.md`, `screens/` (one an action) and `sealed/` (what the user never saw: the film, the
actions, the page's own errors, its storage, the files it brought down). Visit folders are never committed.

**Going through a visit**: read `report.md`; compare the result with "What to judge it by"; open the screens round each
note. A note is a claim until someone who did not make the visit has made it happen again. Slips of the simulated user stay
out of the ledger.
