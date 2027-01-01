#!/usr/bin/env bash
# Moves the game to the last version, or to the one you ask for:
#
#   deploy/update.sh            the last one
#   deploy/update.sh 0.3.1      that one
#
# It copies the accounts, builds the version and starts it. If it does not answer, it puts the one from before back. Before the first start
# there is nothing to copy or to start, so it only builds. docs/self-hosting.md explains it.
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

# The programs that these two may leave behind must not keep the lock.
podman() { command podman "$@" 9>&-; }
git() { command git "$@" 9>&-; }
say() { printf '%s\n' "$@"; }
stop() { printf '\nStopped. %s\n' "$*" >&2; exit 1; }

# What the game says about itself. It is asked inside its container, so neither the port nor a firewall matters.
health() { podman exec bitlets wget -q -T 5 -O - http://127.0.0.1:8080/healthz 2>/dev/null; }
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
# What builds have in the disk while they work.
unfinished() { podman ps --all --external --format '{{.ID}} {{.Status}}' | sed -n 's/ Storage$//p'; }
newest_copy() { [[ ! -d $copies ]] || find "$copies" -maxdepth 1 -name '*Z.sqlite' -printf '%f\n' | sort | tail -n 1; }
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
	cp "$from" "$to"
}

# Whatever ends this halfway comes through here.
# shellcheck disable=SC2329
finish() {
	local code=$? id
	trap '' INT TERM
	trap - ERR
	set +e
	case $stage in
	building)
		git checkout --quiet "$back"
		for id in $(unfinished); do [[ $others == *"$id"* ]] || podman rm --force "$id" >/dev/null 2>&1; done
		;;
	starting) go_back ;;
	esac
	[[ -z $work ]] || rm -rf "$work"
	exit "$code"
}
# shellcheck disable=SC2329
go_back() {
	say "" "Version $wanted does not work here. This is the end of what it said:"
	# Without the empty lines and what Podman notes down.
	journalctl --user -u bitlets -n 40 --no-pager -o cat 2>/dev/null | grep -vE '^ *$|^[0-9-]+ [0-9:.]+ \+' | tail -n 15 | sed 's/^/  | /'
	local since
	say "" "Putting back the version from before..."
	podman tag "$image:previous" "$image:latest"
	cp "$work"/units/* "$units/"
	git checkout --quiet "$back"
	since=$(date +%s)
	start
	if answers ""; then
		say "The version from before is running again. No progress has been lost." \
			"Please tell us what went wrong: https://github.com/Pablomg02/bitlets/issues. Read what you send first: it must have nothing private."
		return
	fi
	if [[ $(journalctl --user -u bitlets --since "@$since" --no-pager 2>/dev/null) == *'belongs to a newer version'* ]]; then
		say "The version from before does not start, because the new one had already changed the database."
	else
		say "The version from before does not start either. This says why: journalctl --user -u bitlets -n 50" \
			"If it talks about a database that belongs to a newer version, there is a way back."
	fi
	if [[ -n $copy ]]; then
		say "These three commands put back the accounts as they were before this update. What happened after is lost:" "" \
			"  systemctl --user stop bitlets" \
			"  podman run --rm -i -v bitlets-data:/data $image node restore.ts < $copies/$copy" \
			"  systemctl --user start bitlets"
	else
		say "There is no copy of the accounts to go back to, because this server keeps none. Only the new version can read them now."
	fi
}

main() {
	local wanted='' without_copy='' argument now old free log
	# Also read by what runs at the end.
	stage='' work='' copy='' back='' before='' others=''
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
		if [[ $now == "$wanted" ]]; then
			say "Version $wanted is already running"
			exit 0
		fi
		say "Now: ${now:-a version without a number, or none}. Next: $wanted"
	fi

	free=$(df --output=avail -k "$(podman info --format '{{.Store.GraphRoot}}')" | tail -n 1)
	((free > room)) || stop "There is not enough room in the disk: building takes 2 GB. This may free some: podman image prune"

	if [[ -n $installed ]]; then
		say "Copying the accounts..."
		old=$(newest_copy)
		systemctl --user start bitlets-backup 2>/dev/null || stop "The accounts could not be copied, so nothing has changed. This says why: journalctl --user -u bitlets-backup -n 20"
		copy=$(newest_copy)
		if [[ -z $copy || $copy == "$old" ]]; then
			copy=''
			[[ -n $without_copy ]] || stop "This server keeps no copies, because BACKUP_DAYS is 0. If the update goes wrong there may be no way back. To go on anyway, add --without-copy"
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
	old=$(podman image inspect --format '{{.Id}}' "$image:previous" 2>/dev/null || true)
	podman tag "$image:latest" "$image:previous"

	say "Starting it. Whoever is playing is out for a few seconds..."
	stage=starting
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
	if ! start || ! answers "$wanted"; then exit 1; fi
	stage=''

	# The one from two versions ago, unless it is one of these two.
	if [[ -n $old && $(podman image inspect --format '{{len .RepoTags}}' "$old") == 0 ]]; then podman rmi "$old" >/dev/null 2>&1 || true; fi
	say "Version $wanted is running"
}

# All of it is read before it starts, because the new version may bring another one of these files.
main "$@"
exit
