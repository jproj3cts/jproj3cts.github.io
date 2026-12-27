#!/usr/bin/env bash
# The third campaign's part on the owner's laptop, all of it in one go, by itself (about two hours):  bash laptop3.sh
# Speed first, then the six visits of part G, one at a time, to a frozen copy of the version under test. Installs nothing,
# commits nothing, closes nothing. The desktop's auto-maximize is off while it runs (the test window must keep its size) and is
# put back as it was when it ends, however it ends. Everything it makes is in ~/jekray-visits-3 and ~/jekray-site-3.
cd "$(dirname "$0")" || exit 1
OUT=$HOME/jekray-visits-3 SITE=$HOME/jekray-site-3
mkdir -p "$OUT" "$SITE"
exec > "$OUT/progress.txt" 2>&1
was=$(gsettings get org.gnome.mutter auto-maximize)
trap 'gsettings set org.gnome.mutter auto-maximize "$was"; echo "ended $(date -u +%H:%M), auto-maximize back to $was"' EXIT
trap 'exit 1' INT TERM HUP
gsettings set org.gnome.mutter auto-maximize false
git -C "$(git rev-parse --show-toplevel)" archive c0ddb16b | tar -x -C "$SITE"
echo "began $(date -u +%H:%M); load $(cut -d' ' -f1-3 /proc/loadavg); mains $(cat /sys/class/power_supply/AC/online); Firefox $(pgrep -xc firefox) processes"
export USERSIM_WINDOW=1 USERSIM_SITE=$SITE
node speed.mjs --scenes driven --json "$OUT/speed-driven.json" > "$OUT/speed-driven.txt" 2>&1; echo "driven benches timed $(date -u +%H:%M)"
node speed.mjs --json "$OUT/speed.json" > "$OUT/speed.txt" 2>&1; echo "the usual benches timed $(date -u +%H:%M)"
node campaign.mjs --out "$OUT" --at 1 G31P G33P G35Q G32S G34Q G36S
