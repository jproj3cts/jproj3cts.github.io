# The user simulator, for the Coating designer

A simulated user opens the Coating designer (or JEKray, to design for a face) and does one job with a mouse, a keyboard for typing into
boxes, and what is on the screen. Copied from JEKsuite's (`claude/qa-jeksuite`, `jek/tools/jeksuite/test/usersim/`); JEKcad's README explains a
visit and how to go through one. People, parts and rules: `SYLLABUS.md`; the tasks as given: `tasks.mjs`; what was found: `FILM-BUGS.md`;
what belongs to JEKray: `FOR-JEKRAY-QA.md`.

Nothing reaches jeksys.net, its API or the usage counts: the pages are a frozen copy of the repository on localhost and the accounts a
copy of the API on this machine, with made-up people.

```
apt-get update && apt-get install -y xvfb xdotool openbox ffmpeg
cp -r <repository>/jek-api /tmp/api && (cd /tmp/api && npm ci)
mkdir -p /tmp/site && git archive HEAD | tar -x -C /tmp/site
node api.mjs --dir /tmp/api --site /tmp/site            # leave it running; it says "ready" after a minute or so
USERSIM_SITE=/tmp/site node campaign.mjs --out /tmp/visits --api /tmp/api --at 2 A2P B1S
python3 judge.py /tmp/visits/B1S --at 633,0,s           # the coating left there, worked out by separate code
```

`judge.py` (numpy) shares no code with the app: `--check` prints the figures the tasks quote, `--mc 2` runs its own tolerance.
`campaign.mjs` skips visits already made and hands out no more past 70% of the five-hour allowance or 88% of the week.
