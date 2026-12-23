# The user simulator

A simulated user opens JEKray and does one job, with a mouse, a keyboard for typing into boxes and what is on the screen. It looks for what the other suites cannot see: a control a hand cannot reach, two features that do not work
together, a label that misleads, a number that disagrees with the physics.

The user is a Claude started in an empty folder with the screen's tools and nothing else: no files, no shell, no web, and
none of this repository's notes. The browser is a real window on a display of its own (Xvfb), so drop-down lists,
tooltips and the browser's dialogs are on the screen. The page is this working tree's, served on localhost to someone
signed out, or signed in on a copy of the API running on this machine; nothing reaches jeksys.net, its API or the usage
counts.

## A visit

```
apt-get update && apt-get install -y xvfb xdotool openbox ffmpeg
node run.mjs --brief michelson --persona student     # or --today: the date picks the brief, person and screen size
node replay.mjs <run folder> --to 41                 # its actions again, in a fresh browser
```

One visit is a brief from `briefs/` or a task of the syllabus (`SYLLABUS.md`, as given to the user in `tasks.mjs`). Many
at once are a campaign:

```
cp -r ../../../../../jek-api /tmp/api && (cd /tmp/api && npm ci)   # a copy: its database and secrets are made up
node api.mjs --dir /tmp/api                           # leave it running (port 8787)
git archive HEAD | tar -x -C /tmp/site                # what the users are served, so that fixes do not move under them
USERSIM_SITE=/tmp/site node campaign.mjs --out /tmp/visits --api /tmp/api --at 3 A1N C1S D1
```

`campaign.mjs` skips visits already in the folder and stops handing them out when the plan's allowance runs low.
Everyone works with the mouse: shortcuts are refused but in the few tasks about the keyboard (`keys: true`).

The run folder (in the system's temp folder, or `--out`) holds:

| | |
|---|---|
| `report.md` | the result, what to judge it by, the account, the notes, the page's errors |
| `screens/` | the screen after each action, `012.png` for step 12 (`-film` nine frames, `-zoom` a closer look) |
| `sealed/` | what the user never saw: `visit.mkv` the whole visit, `actions.jsonl`, `page.jsonl` (exceptions, console errors, times the page was held up over a second), `storage.json` (the browser's storage at the end, the bench in it), `transcript.jsonl` |

Run folders are never committed.

## Going through a visit

The session that started the visit does this. A note is a claim until it is reproduced.

1. Read `report.md`. Work out the brief's answer from `## Judge` and compare it with the result.
2. For each note, and each error in the page's own list, look at the screens before and after its step.
3. Do it again: `replay.mjs`, or the shortest route to it by hand through `openScreen` (`screen.mjs`). Only then read the
   source, to say where the cause is.
4. Sort it: **bug**, **usability**, or the simulator's own slip (a missed click, a misread screen, wrong physics). Slips
   stay out of the ledger; one that keeps happening is a fault of the simulator, to be fixed here.
5. Look in `USERSIM-BUGS.md` for the same thing. New: an entry at the end. Seen before: a line under that entry.
6. Do not fix anything in the same session unless asked. A fix comes with an ordinary test that fails without it.
   (In a campaign the checking and the fixing are done by others than the finder: the rules are in `SYLLABUS.md`.)

## Briefs

`briefs/<name>.md`: what to build, as someone would be asked to, then `## Judge`, which the user is not given: the known
answer and what can honestly change it. A brief needs an answer that can be worked out by hand.
