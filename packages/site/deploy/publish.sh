#!/bin/sh
# Copies the website next to the one being served and then swaps them, so nobody sees half of each. The last one stays in "previous".
set -eu
cd "${1:-/srv/site}"
rm -rf new
cp -r /site new
rm -rf previous
if [ -d current ]; then mv current previous; fi
mv new current
echo "Published: $(find current -name index.html | wc -l) pages"
