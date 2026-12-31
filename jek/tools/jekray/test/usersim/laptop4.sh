#!/usr/bin/env bash
# The fourth campaign's timings on the owner's laptop, before the new parts and after the fixes (about 45 minutes):  bash laptop4.sh
# Installs, commits and closes nothing; writes only in ~/jekray-visits-4 and ~/jekray-site-4-*. Auto-maximize off while it runs, as
# in laptop3.sh, and put back. To pause it, make the file ~/jekray-visits-4/pause: it ends after the run it is on.
cd "$(dirname "$0")" || exit 1
OUT=$HOME/jekray-visits-4 REPO=$(git rev-parse --show-toplevel) OLD=37c0a6fb NEW=$(git rev-parse HEAD)
mkdir -p "$OUT"; rm -f "$OUT/pause"
exec > "$OUT/progress.txt" 2>&1
for v in old new; do sha=$OLD; [ $v = new ] && sha=$NEW; mkdir -p "$HOME/jekray-site-4-$v"; git -C "$REPO" archive "$sha" | tar -x -C "$HOME/jekray-site-4-$v" || exit 1; done
was=$(gsettings get org.gnome.mutter auto-maximize)
trap 'gsettings set org.gnome.mutter auto-maximize "$was"; echo "ended $(date -u +%H:%M), auto-maximize back to $was"' EXIT
trap 'exit 1' INT TERM HUP
gsettings set org.gnome.mutter auto-maximize false
echo "began $(date -u +%H:%M) at $NEW; load $(cut -d' ' -f1-3 /proc/loadavg); mains $(cat /sys/class/power_supply/AC/online)"
export USERSIM_WINDOW=1
go() { [ -e "$OUT/pause" ] && exit 0; local v=$1 name=$2; shift 2; USERSIM_SITE=$HOME/jekray-site-4-$v node "$@" "$OUT/$name-$v.json" > "$OUT/$name-$v.txt" 2>&1; echo "$name $v $(date -u +%H:%M)"; }
# (old, new, new, old: so a machine that warms up does not count for one of them)
go old usual speed.mjs --json; go new usual speed.mjs --json
go new driven speed.mjs --scenes driven --json; go old driven speed.mjs --scenes driven --json
go new field speed.mjs --scenes poissons-spot,youngs-double-slit,optical-lattice --json; go old field speed.mjs --scenes poissons-spot,youngs-double-slit,optical-lattice --json
go new card card-time.mjs
