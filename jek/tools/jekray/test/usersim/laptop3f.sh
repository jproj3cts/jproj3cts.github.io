#!/usr/bin/env bash
# The third campaign's last speed run on the owner's laptop, on the version with the fixes (about 45 minutes):  bash laptop3f.sh
# The same benches as before, to set beside the first figures. Installs, commits and closes nothing; writes over nothing;
# auto-maximize as in laptop3.sh. To pause it, make the file ~/jekray-visits-3/pause: it ends after the run it is on.
cd "$(dirname "$0")" || exit 1
SHA=d495785df238c06e8735b02a17e2e8b58fdb64a8 REPO=$(git rev-parse --show-toplevel)
OUT=$HOME/jekray-visits-3/after SITE=$HOME/jekray-site-3-after
mkdir -p "$OUT" "$SITE"; rm -f "$HOME/jekray-visits-3/pause"
exec > "$OUT/progress.txt" 2>&1
was=$(gsettings get org.gnome.mutter auto-maximize)
trap 'gsettings set org.gnome.mutter auto-maximize "$was"; echo "ended $(date -u +%H:%M), auto-maximize back to $was"' EXIT
trap 'exit 1' INT TERM HUP
git -C "$REPO" cat-file -e "$SHA" 2>/dev/null || git -C "$REPO" fetch -q origin claude/intelligent-brahmagupta-h1s4f4 || exit 1
git -C "$REPO" archive "$SHA" | tar -x -C "$SITE" || exit 1
gsettings set org.gnome.mutter auto-maximize false
echo "began $(date -u +%H:%M); load $(cut -d' ' -f1-3 /proc/loadavg); mains $(cat /sys/class/power_supply/AC/online)"
export USERSIM_WINDOW=1 USERSIM_SITE=$SITE
go() { [ -e "$HOME/jekray-visits-3/pause" ] && exit 0; local name=$1; shift; node speed.mjs "$@" --json "$OUT/$name.json" > "$OUT/$name.txt" 2>&1; echo "$name $(date -u +%H:%M)"; }
go speed-driven --scenes driven
go speed-driven-slowed --scenes modulated-beam@live,mixed-drives@live,driven-24@live,power-lock@slow --slow 3
go speed-usual
go speed-driven2 --scenes driven2
go speed-soak --scenes driven-24@live --soak 10
