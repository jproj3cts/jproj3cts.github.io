#!/usr/bin/env bash
# The third campaign's speed measurements on the owner's laptop, by itself (about two hours):  bash laptop3b.sh
# To be started when laptop3.sh has ended (it waits for it). Installs, commits and closes nothing; auto-maximize as in laptop3.sh.
cd "$(dirname "$0")" || exit 1
OUT=$HOME/jekray-visits-3 SITE=$HOME/jekray-site-3 OLD=$HOME/jekray-site-2
mkdir -p "$OUT" "$SITE" "$OLD"
exec > "$OUT/progress-b.txt" 2>&1
while pgrep -f 'usersim/laptop3.sh' > /dev/null; do sleep 20; done
was=$(gsettings get org.gnome.mutter auto-maximize)
trap 'gsettings set org.gnome.mutter auto-maximize "$was"; echo "ended $(date -u +%H:%M), auto-maximize back to $was"' EXIT
trap 'exit 1' INT TERM HUP
gsettings set org.gnome.mutter auto-maximize false
git -C "$(git rev-parse --show-toplevel)" archive c0ddb16b | tar -x -C "$SITE"; git -C "$(git rev-parse --show-toplevel)" archive c488b3ae | tar -x -C "$OLD"
echo "began $(date -u +%H:%M); load $(cut -d' ' -f1-3 /proc/loadavg); mains $(cat /sys/class/power_supply/AC/online)"
export USERSIM_WINDOW=1
go() { local site=$1 name=$2; shift 2; USERSIM_SITE=$site node speed.mjs "$@" --json "$OUT/$name.json" > "$OUT/$name.txt" 2>&1; echo "$name $(date -u +%H:%M)"; }
go "$SITE" speed-driven2 --scenes driven2
go "$OLD" speed-old
go "$SITE" speed-again
go "$SITE" speed-driven-slowed --scenes modulated-beam@live,mixed-drives@live,driven-24@live,power-lock@slow --slow 3
go "$SITE" speed-soak --scenes driven-24@live,whole-experiment@live --soak 10
