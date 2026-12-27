#!/usr/bin/env bash
# The third campaign on the owner's laptop, what was left when it was paused (about two hours):  bash laptop3e.sh
# Installs, commits and closes nothing; writes over nothing; auto-maximize as in laptop3.sh. To pause it, make the file ~/jekray-visits-3/pause
# : it ends after the run it is on.
cd "$(dirname "$0")" || exit 1
OUT=$HOME/jekray-visits-3 SITE=$HOME/jekray-site-3
mkdir -p "$OUT/again"; rm -f "$OUT/pause"
exec > "$OUT/progress-e.txt" 2>&1
was=$(gsettings get org.gnome.mutter auto-maximize)
trap 'gsettings set org.gnome.mutter auto-maximize "$was"; echo "ended $(date -u +%H:%M), auto-maximize back to $was"' EXIT
trap 'exit 1' INT TERM HUP
gsettings set org.gnome.mutter auto-maximize false
echo "began $(date -u +%H:%M); load $(cut -d' ' -f1-3 /proc/loadavg); mains $(cat /sys/class/power_supply/AC/online)"
export USERSIM_WINDOW=1 USERSIM_SITE=$SITE
go() { [ -e "$OUT/pause" ] && exit 0; local name=$1; shift; node speed.mjs "$@" --json "$OUT/$name.json" > "$OUT/$name.txt" 2>&1; echo "$name $(date -u +%H:%M)"; }
go speed-again-rest --scenes whole-experiment,levitated-trap,polarisation-spectroscopy
go again/speed-driven --scenes driven
go speed-driven-slowed --scenes modulated-beam@live,mixed-drives@live,driven-24@live,power-lock@slow --slow 3
go speed-soak --scenes driven-24@live,whole-experiment@live --soak 10
for v in G31P G33P G35Q G32S; do [ -e "$OUT/pause" ] && exit 0; node campaign.mjs --out "$OUT/again" --at 1 $v; done
