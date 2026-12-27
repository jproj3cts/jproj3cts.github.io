#!/usr/bin/env bash
# The third campaign on the owner's laptop, what a locked screen spoiled the first time (about 40 minutes):  bash laptop3c.sh
# Waits for laptop3.sh and laptop3b.sh to end. Installs, commits and closes nothing; auto-maximize as in laptop3.sh.
cd "$(dirname "$0")" || exit 1
OUT=$HOME/jekray-visits-3/again SITE=$HOME/jekray-site-3
mkdir -p "$OUT"
exec > "$OUT/progress.txt" 2>&1
while pgrep -f 'usersim/laptop3b?.sh' > /dev/null; do sleep 20; done
was=$(gsettings get org.gnome.mutter auto-maximize)
trap 'gsettings set org.gnome.mutter auto-maximize "$was"; echo "ended $(date -u +%H:%M), auto-maximize back to $was"' EXIT
trap 'exit 1' INT TERM HUP
gsettings set org.gnome.mutter auto-maximize false
echo "began $(date -u +%H:%M); load $(cut -d' ' -f1-3 /proc/loadavg); mains $(cat /sys/class/power_supply/AC/online)"
export USERSIM_WINDOW=1 USERSIM_SITE=$SITE
node speed.mjs --scenes driven --json "$OUT/speed-driven.json" > "$OUT/speed-driven.txt" 2>&1; echo "driven benches timed $(date -u +%H:%M)"
node campaign.mjs --out "$OUT" --at 1 G31P G33P G35Q G32S
