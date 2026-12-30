#!/bin/sh
# Copies the website next to the one being served and then swaps them, so nobody sees half of each. The last one stays in "previous".
# With "back" it swaps those two instead.
set -eu
cd /srv/site
# One at a time. If another one is running, this one waits for it.
exec 9> .lock
flock 9
# What an interrupted run may have left.
[ -d current ] || [ ! -d previous ] || mv previous current
rm -rf new
if [ "${1:-}" = back ]; then
	[ -d previous ] || { echo "There is no previous version to go back to" >&2; exit 1; }
	mv previous new
else
	cp -a /site new
	rm -rf previous
fi
[ ! -d current ] || mv current previous
mv new current
echo "Published: $(find current -name index.html | wc -l) pages"
