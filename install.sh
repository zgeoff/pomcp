#!/bin/sh
(
	set -eu

	fail() {
		printf 'pomcp: %s\n' "$*" >&2
		exit 1
	}

	target="$(uname -s) $(uname -m)"
	case "$target" in
	"Linux x86_64" | "Linux amd64") ;;
	*) fail "unsupported target $target. Use Linux x64." ;;
	esac

	dir=${HOME:?Set HOME to your home directory}/.local/pomcp
	previous=$dir.previous
	set -- pomcp pomcp-worker LICENSE THIRD-PARTY.txt

	check_previous() {
		[ ! -L "$previous" ] && [ -f "$previous/.pomcp-install" ] ||
			fail "check $previous and move it aside before updating"
		extra=$(find "$previous" -mindepth 1 ! \( -type f \( \
			-name pomcp -o -name pomcp-worker -o -name LICENSE -o \
			-name THIRD-PARTY.txt -o -name .pomcp-install \) \) -print -quit)
		[ -z "$extra" ] || fail "unexpected file ${extra##*/}. Check $dir and $previous before updating."
		(cd "$previous" && sha256sum "$@") >"$tmp/current"
		cmp -s "$tmp/current" "$previous/.pomcp-install" || fail "files changed. Check $dir and $previous before updating."
	}

	mkdir -p "$HOME/.local"
	tmp=$(mktemp -d "$HOME/.local/.pomcp.XXXXXXXX")
	updating=false
	trap '
		if "$updating" && [ -d "$previous" ] && [ ! -e "$dir" ]; then
			mv -T "$previous" "$dir" || fail "restore your previous install from $previous"
		fi
		rm -rf "$tmp"
	' EXIT
	trap 'exit 1' HUP INT TERM

	if [ -e "$previous" ] || [ -L "$previous" ]; then
		check_previous "$@"
		if [ -f "$dir/.pomcp-install" ] && [ ! -L "$dir" ]; then
			rm -rf "$previous"
		else
			[ ! -e "$dir" ] && [ ! -L "$dir" ] || fail "move $dir aside before installing"
			mv -T "$previous" "$dir"
		fi
	fi

	releases=https://github.com/zgeoff/pomcp/releases
	latest=$(curl -fsSLI -o /dev/null -w '%{url_effective}' "$releases/latest") ||
		fail "cannot read the latest release at $releases"
	tag=$(printf '%s' "${latest##*/tag/}" | sed 's/%40/@/g;s/%2[Ff]/\//g')
	printf '%s\n' "$tag" | grep -Eq '^@zgeoff/pomcp@[0-9]+\.[0-9]+\.[0-9]+$' ||
		fail "expected a stable @zgeoff/pomcp release at $releases"

	version=${tag##*@}
	archive=pomcp-v$version-linux-x64.tar.gz
	url=$releases/download/%40zgeoff/pomcp%40$version
	printf 'Downloading %s\n' "$archive"
	curl -fsSL "$url/SHA256SUMS" -o "$tmp/SHA256SUMS" || fail "cannot download $url/SHA256SUMS"
	want=$(awk -v name="$archive" '
		substr($0, 65) == "  " name { count++; hash = substr($0, 1, 64) }
		END {
			if (count != 1 || hash !~ /^[0-9a-f]+$/) exit 1
			print hash
		}' "$tmp/SHA256SUMS") || fail "expected one entry for $archive in SHA256SUMS"
	curl -fsSL "$url/$archive" -o "$tmp/$archive" || fail "cannot download $url/$archive"
	got=$(sha256sum <"$tmp/$archive")
	[ "${got%% *}" = "$want" ] || fail "$archive does not match SHA256SUMS. Retry the download."

	tar -tzvf "$tmp/$archive" >"$tmp/contents" || fail "cannot read $archive"
	awk 'substr($0,1,1) != "-" { exit 1 } END { if (NR != 4) exit 1 }' "$tmp/contents" ||
		fail "expected four regular files in $archive"
	mkdir "$tmp/bin"
	tar --no-same-owner -xzf "$tmp/$archive" -C "$tmp/bin" "$@" ||
		fail "cannot extract $archive. Check free space and retry."
	(cd "$tmp/bin" && sha256sum "$@") >"$tmp/bin/.pomcp-install"
	if [ "$version" = 0.1.0 ]; then
		"$tmp/bin/pomcp" version --human </dev/null || fail "cannot run pomcp"
		printf '%s\n' 'pomcp 0.1.0 cannot use installed PoB2. On a fresh install, calculations will not work.' \
			'For 0.1.0 only, run pomcp doctor --setup yourself if you want to download PoB sources.' \
			'Rerun this installer when a newer release is available, then run pomcp doctor.' >&2
	else
		"$tmp/bin/pomcp" doctor --human </dev/null || fail "doctor failed. Fix the error above and rerun the installer."
	fi

	if [ -e "$dir" ] || [ -L "$dir" ]; then
		[ ! -L "$dir" ] && [ -f "$dir/.pomcp-install" ] || fail "move $dir aside before installing"
		updating=true
		mv -T "$dir" "$previous"
		check_previous "$@"
	fi
	mv -T "$tmp/bin" "$dir" || fail "cannot install to $dir"

	if "$updating"; then rm -rf "$previous"; fi

	printf 'Installed %s to %s/pomcp\nFor this shell, run:\n' "$tag" "$dir"
	printf 'export PATH="%s"\n' "\$HOME/.local/pomcp:\$PATH"
)
