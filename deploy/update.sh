#!/usr/bin/env bash
# Moves the game to the last version, or to the one you ask for:
#
#   deploy/update.sh            the last one
#   deploy/update.sh 0.3.1      that one
#
# It builds the version, tells whoever is playing and gives them a minute, stops the game, copies the accounts and starts it. If it does not answer,
# it puts the one from before back. Before the first start there is nothing to copy or to start, so it only builds. docs/self-hosting.md explains it.
#
# It never touches bitlets.env or the key. With --without-copy it goes on when the server keeps no copies of the accounts.
set -Eeuo pipefail
# Nothing ends this in silence.
trap 'echo "Stopped. Line $LINENO of $0 has failed" >&2' ERR

image=localhost/bitlets
copies="$HOME/bitlets-backups"
units="${XDG_CONFIG_HOME:-$HOME/.config}/containers/systemd/bitlets"
# What one build needs, in kilobytes, with room for the game to go on saving.
room=2000000

# Here and not inside "main", because what runs at the end reads them too, and by then "main" may be gone.
stage='' work='' wanted='' now='' copy='' back='' before='' others='' without_copy='' good='' older='' failed='' tried='' answered=''

# The programs that these two may leave behind must not keep the lock.
podman() { command podman "$@" 9>&-; }
git() { command git "$@" 9>&-; }
# Nobody may be there to read it any more, and that must not stop anything.
say() { printf '%s\n' "$@" 2>/dev/null || true; }
stop() { printf '\nStopped. %s\n' "$*" >&2 2>/dev/null || true; exit 1; }
id_of() { podman image inspect --format '{{.Id}}' "$1" 2>/dev/null || true; }
# Deletes an image, unless it still has a name.
forget() { if [[ -n $1 && $(podman image inspect --format '{{len .RepoTags}}' "$1" 2>/dev/null) == 0 ]]; then podman rmi "$1" >/dev/null 2>&1 || true; fi; }

# What the game says about itself. It is asked inside its container, so neither the port nor a firewall matters.
# systemd asks, because a session that forbids memory dumps, as some careful systems do, cannot start anything in a container with a limit of one byte.
health() { systemd-run --user --quiet --wait --pipe --collect podman exec bitlets wget -q -T 5 -O - http://127.0.0.1:8080/healthz 2>/dev/null; }
running() { health | sed -n 's/.*"version":"\([^"]*\)".*/\1/p'; }
# Waits up to a minute for an answer: from that version, or from any if none is given.
answers() {
	local i said
	for ((i = 0; i < 60; i++)); do
		if said=$(health) && [[ -z $1 || $said == *"\"version\":\"$1\""* ]]; then return 0; fi
		sleep 1
	done
	return 1
}
# Tells whoever is playing, and waits until the matches have ended: as long as the game says, and nothing if nobody is there. A version that does not
# know how says nothing of it, and could take the signal as an order to end at once.
warn() {
	local i said failures=0
	said=$(health) || return 0
	[[ $said == *'"updatesIn":'* ]] || return 0
	podman kill --signal USR2 bitlets >/dev/null 2>&1 || return 0
	say "Telling whoever is playing. The matches end in a minute at most..."
	# Longer than it ever takes, in case something goes wrong.
	for ((i = 0; i < 90; i++)); do
		sleep 1
		# One answer that is late does not take the minute away from anybody. After a few, there is no game to wait for.
		if ! said=$(health); then
			((++failures < 3)) || return 0
			continue
		fi
		failures=0
		[[ $said != *'"updatesIn":0'* ]] || return 0
	done
}
# What builds have in the disk while they work.
unfinished() { podman ps --all --external --format '{{.ID}} {{.Status}}' | sed -n 's/ Storage$//p'; }
# Whether there are accounts to copy. A game that has never managed to start has none.
has_accounts() {
	local code=0
	podman volume exists bitlets-data || code=$?
	if ((code == 0)); then podman run --rm --network none -v bitlets-data:/data "$image:latest" test -f /data/bitlets.sqlite || code=$?; fi
	((code < 2)) || stop "Podman could not look at the accounts, so nothing has changed"
	return "$code"
}
# Copies the accounts and leaves the name of the copy in "copy". Without one it is empty, and that is only all right if they asked for it.
copy_accounts() {
	local last
	last=$(newest_copy)
	copy=''
	if ! systemctl --user start bitlets-backup 2>/dev/null; then
		say "" "The accounts could not be copied. This says why: journalctl --user -u bitlets-backup -n 20"
		return 1
	fi
	copy=$(newest_copy)
	[[ $copy != "$last" ]] || copy=''
	copy=${copy% *}
	if [[ -z $copy && -z $without_copy ]]; then
		say "" "This server keeps no copies, because BACKUP_DAYS is 0. If the update goes wrong there may be no way back. To go on anyway, add --without-copy"
		return 1
	fi
}
# Its name and the number of the file, because two copies made in the same second have the same name.
newest_copy() { [[ ! -d $copies ]] || find "$copies" -maxdepth 1 -name '*Z.sqlite' -printf '%f %i\n' | sort | tail -n 1; }
start() { systemctl --user daemon-reload && systemctl --user restart bitlets-pod bitlets 2>/dev/null; }

# Puts a file of the new version in its place, unless it is the one of no version, which means that whoever runs this server changed it.
place() {
	local from=$1 to=$units/${1##*/}
	[[ -f $from ]] || return 0
	if [[ -f $to ]]; then
		! cmp -s "$from" "$to" || return 0
		if [[ $(git rev-list --objects --all -- "$from") != *"$(git hash-object "$to") "* ]]; then
			say "  You changed ${to##*/}, so it stays as it is. The new one is in $PWD/$from"
			return 0
		fi
	elif git cat-file -e "$before:$from" 2>/dev/null; then
		# It was already there to be copied, and somebody chose not to.
		return 0
	fi
	put "$from" "$to"
}
# In one step: with the disk full, the file that was there must not end up cut.
put() { cp "$1" "$2.new" && mv "$2.new" "$2"; }

# Whatever ends this halfway comes through here.
# shellcheck disable=SC2329
finish() {
	local code=$?
	trap '' INT TERM
	trap - ERR
	set +eu
	case $stage in
	building)
		git checkout --quiet "$back"
		failed=$(id_of "$image:next")
		podman untag "$image:next" "$image:next" 2>/dev/null
		forget "$failed"
		half_built
		;;
	starting) go_back ;;
	esac
	[[ -z $work ]] || rm -rf "$work"
	exit "$code"
}
# Podman leaves something behind when it is interrupted. It cannot be told from what the same user may be building apart, so this only says it.
# shellcheck disable=SC2329
half_built() {
	local id left=''
	for id in $(unfinished); do [[ $others == *"$id"* ]] || left+=" $id"; done
	[[ -z $left ]] || say "What was half built is still in the disk. If you are not building anything else, this deletes it: podman rm --force$left"
}
# shellcheck disable=SC2329
go_back() {
	local since file
	if [[ -n $tried ]]; then
		say "" "Version $wanted does not work here. This is the end of what it said:"
		# Without the empty lines and what Podman notes down.
		say "$(journalctl --user -u bitlets -n 40 --no-pager -o cat 2>/dev/null | grep -vE '^ *$|^[0-9-]+ [0-9:.]+ \+' | tail -n 15 | sed 's/^/  | /')"
	else
		say "" "Version $wanted has not been put in its place."
	fi
	say "" "Putting back what there was before..."
	failed=$(id_of "$image:latest")
	[[ $failed != "$good" ]] || failed=$(id_of "$image:next")
	podman tag "$good" "$image:latest" || say "Podman could not give its name back to the image. When you have solved that, run: podman tag $good $image:latest"
	[[ -z $older ]] || podman tag "$older" "$image:previous"
	podman untag "$image:next" "$image:next" 2>/dev/null
	for file in "$work"/units/*; do
		cmp -s "$file" "$units/${file##*/}" || put "$file" "$units/${file##*/}" || say "This file could not be put back: $units/${file##*/}. The one it had is in $back, in deploy"
	done
	git checkout --quiet "$back"
	since=$(date +%s)
	start
	if answers "$now"; then
		forget "$failed"
		say "The version from before is running again. No progress has been lost." \
			"If it was the fault of the new one, please tell us: https://github.com/Pablomg02/bitlets/issues. Read what you send first: it must have nothing private."
		return
	fi
	forget "$failed"
	if [[ $(journalctl --user -u bitlets --since "@$since" --no-pager 2>/dev/null) == *'belongs to a newer version'* ]]; then
		say "The version from before does not start, because the new one had already changed the database."
	else
		say "The version from before does not start either. This says why: journalctl --user -u bitlets -n 50" \
			"If it talks about a database that belongs to a newer version, there is a way back."
	fi
	if [[ -n $copy ]]; then
		say "These three commands put back the accounts just as they were when the game stopped for this update:" "" \
			"  systemctl --user stop bitlets" \
			"  podman run --rm -i -v bitlets-data:/data $image node restore.ts < $copies/$copy" \
			"  systemctl --user start bitlets"
	else
		say "There is no copy of the accounts from before this update."
	fi
}

main() {
	local argument free log accounts=''
	# If whoever runs this goes away, writing fails instead of ending it.
	trap '' PIPE
	for argument in "$@"; do
		case $argument in
		-h | --help) sed -n '2,/^set /{/^#/s/^# \{0,1\}//p}' "$0"; exit 0 ;;
		--without-copy) without_copy=yes ;;
		-*) stop "There is no option $argument. The ones there are: --without-copy, --help" ;;
		*) wanted=${argument#v} ;;
		esac
	done
	[[ -z $wanted || $wanted =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || stop "A version has three numbers, such as 0.3.1"

	(($(id -u) != 0)) || stop "Do not run this as root or with sudo. Run it as the user of the game"
	export XDG_RUNTIME_DIR="${XDG_RUNTIME_DIR:-/run/user/$(id -u)}"
	[[ -w $XDG_RUNTIME_DIR ]] || stop "Your user has no session here. Sign in as that user directly, and run: sudo loginctl enable-linger $(id -un)"
	exec 9>"$XDG_RUNTIME_DIR/bitlets-update.lock"
	flock -n 9 || stop "Another update is running"

	cd "$(dirname "$(readlink -f "$0")")/.."
	[[ -z $(git status --porcelain --untracked-files=no) ]] || stop "You have changed files in $PWD, and this would mix them with the new version. See them with: git -C $PWD status"
	say "Looking for versions..."
	git fetch --quiet --tags origin || stop "The versions could not be downloaded. Nothing has changed"
	[[ -n $wanted ]] || wanted=$(git tag --list 'v*' | sed -nE 's/^v([0-9]+\.[0-9]+\.[0-9]+)$/\1/p' | sort -V | tail -n 1)
	[[ -n $wanted ]] || stop "There are no versions yet"
	git rev-parse --quiet --verify "refs/tags/v$wanted^{commit}" >/dev/null || stop "There is no version $wanted"
	# Where to return to: a branch, or a commit if it is on none.
	back=$(git symbolic-ref --quiet --short HEAD || git rev-parse HEAD)
	before=$(git rev-parse HEAD)

	local installed=''
	if [[ -d $units ]] && podman image exists "$image:latest"; then installed=yes; fi
	if [[ -n $installed ]]; then
		now=$(running || true)
		if health >/dev/null; then answered=yes; fi
		if [[ $now == "$wanted" ]]; then
			say "Version $wanted is already running"
			exit 0
		fi
		say "Now: ${now:-a version without a number, or none}. Next: $wanted"
	fi

	free=$(df --output=avail -k "$(podman info --format '{{.Store.GraphRoot}}')" | tail -n 1)
	((free > room)) || stop "There is not enough room in the disk: building takes 2 GB. This may free some: podman image prune"

	if [[ -n $installed ]]; then
		if has_accounts; then
			accounts=yes
			# The copy that counts is made later, with the game stopped. This one is to know soon, before building, whether it can be made.
			say "Copying the accounts..."
			copy_accounts || stop "Nothing has changed"
		elif [[ -n $answered ]]; then
			stop "The game is running, but its accounts are not where they should be, in the volume bitlets-data. Nothing has changed"
		else
			say "There are no accounts yet, so there is nothing to copy"
		fi
	fi

	work=$(mktemp -d)
	others=$(unfinished)
	stage=building
	trap finish EXIT
	trap 'exit 130' INT
	trap 'exit 143' TERM
	# If the connection of whoever runs this is lost while it builds, nothing changes. After that, it goes on to the end.
	trap '' HUP
	git checkout --quiet "v$wanted"
	log=$work/build.log
	say "Building version $wanted. It may take several minutes, and people can go on playing..."
	# Without layers, each build leaves nothing behind in the disk. "nice" lets the game go first.
	if ! nice -n 10 podman build --layers=false --build-arg "VERSION=$wanted" -t "$image:next" . >"$log" 2>&1 9>&-; then
		tail -n 20 "$log" | sed 's/^/  | /' >&2
		stop "Version $wanted could not be built, so nothing has changed"
	fi

	if [[ -z $installed ]]; then
		podman tag "$image:next" "$image:latest"
		podman untag "$image:next" "$image:next"
		stage=''
		say "Version $wanted is built"
		exit 0
	fi

	if [[ -f $units/bitlets-proxy.container ]]; then
		podman pull --quiet docker.io/library/caddy:2-alpine >/dev/null || say "  The proxy could not be updated. It goes on with the version it had"
	fi
	mkdir "$work/units"
	find "$units" -maxdepth 1 -type f ! -name bitlets.env -exec cp {} "$work/units/" \;
	good=$(id_of "$image:latest")
	[[ -n $good ]] || stop "Podman could not find the image that there is now, so nothing has changed"

	# From here on, whatever ends this halfway starts the game again. During the warning too: the game lets nobody in, and starting it is what takes that back.
	stage=starting
	warn
	say "Changing the version. The game is out for a few seconds..."
	# When it stops, everybody keeps what they carried. So nothing is lost between this copy and the start.
	systemctl --user stop bitlets
	if [[ -n $accounts ]]; then copy_accounts; fi
	# One that was not answering is not worth keeping in place of the one that did.
	if [[ -n $answered ]]; then
		older=$(id_of "$image:previous")
		podman tag "$good" "$image:previous"
	fi
	podman tag "$image:next" "$image:latest"
	podman untag "$image:next" "$image:next"
	place deploy/bitlets.container
	place deploy/bitlets-backup.container
	place deploy/bitlets-backup.timer
	if [[ -f $units/bitlets-proxy.container ]]; then
		place deploy/bitlets.pod
		place deploy/bitlets-proxy.container
		place deploy/Caddyfile
	else
		place deploy/tunnel/bitlets.pod
		if grep -qs '^Network=bitlets.network' "$units/bitlets.pod"; then place deploy/tunnel/bitlets.network; fi
	fi
	tried=yes
	if ! start || ! answers "$wanted"; then exit 1; fi
	stage=''

	# The one from two versions ago, and the one that was not answering.
	forget "$older"
	forget "$good"
	say "Version $wanted is running"
}

# All of it is read before it starts, because the new version may bring another one of these files.
main "$@"
exit
