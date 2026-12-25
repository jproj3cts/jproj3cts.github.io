# The user simulator, for JEKsuite

A simulated user opens JEKsuite and does one job with its files, with a mouse, a keyboard for typing into boxes, and what is on the
screen. Copied from JEKcad's (`jek/tools/jekcad/test/usersim/`, which explains a visit and how to go through one) and
changed for files and saving. The people, parts and rules are in `SYLLABUS.md`, the tasks as given in `tasks.mjs`.

Nothing reaches jeksys.net, its API or the usage counts: the pages are a frozen copy of the repository on localhost and the
accounts a copy of the API on this machine, with made-up people (`api.mjs`: nothing saved, a dozen files, 300 files, storage
full, a plan ended, teams of an owner, an editor and a viewer). Each is met once (`people.mjs`).

```
apt-get update && apt-get install -y xvfb xdotool openbox ffmpeg
cp -r <repository>/jek-api /tmp/api && (cd /tmp/api && npm ci)
mkdir -p /tmp/site && git archive HEAD | tar -x -C /tmp/site
node api.mjs --dir /tmp/api --site /tmp/site            # leave it running; it says "ready" after a minute or so
USERSIM_SITE=/tmp/site node campaign.mjs --out /tmp/visits --api /tmp/api --at 2 A2N C1S D1S G4D
```

What this one has that the others do not:
- **A door in front of the API** (port 8787; the API itself is on 8788) that notes each request a visit makes
  (`sealed/api.jsonl`) and fails it when the task says so: slow, down, no connection, signed out, an answer lost.
- **What the cloud holds before and after**, asked of the API itself and compared in `report.md`: the measure of every "saved".
- **A Wi-Fi switch** (`wifi`), **a second computer** (`second`: the same person's, or a colleague's; its screens in `second/`) and
  **a phone** (`phone`).

`campaign.mjs` skips visits already made and hands out no more past 70% of the five-hour allowance or 88% of the week.
