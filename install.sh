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

	releases=https://github.com/zgeoff/pomcp/releases
	latest=$(curl -fsSLI -o /dev/null -w '%{url_effective}' "$releases/latest") ||
		fail "cannot read the latest release at $releases"
	tag=$(printf '%s' "${latest##*/tag/}" | sed 's/%40/@/g;s/%2[Ff]/\//g')
	printf '%s\n' "$tag" | grep -Eq '^@zgeoff/pomcp@[0-9]+\.[0-9]+\.[0-9]+$' ||
		fail "expected a stable @zgeoff/pomcp release at $releases"

	version=${tag##*@}
	archive=pomcp-v$version-linux-x64.tar.gz
	url=$releases/download/%40zgeoff/pomcp%40$version
	dir=${HOME:?Set HOME to your home directory}/.local/pomcp
	mkdir -p "$HOME/.local"
	tmp=$(mktemp -d "$HOME/.local/.pomcp.XXXXXXXX")
	trap '
		if [ -d "$tmp/previous" ] && [ -d "$tmp/bin" ]; then
			mv -T "$tmp/previous" "$dir" || fail "restore your previous install from $tmp/previous"
		fi
		rm -rf "$tmp"
	' EXIT
	trap 'exit 1' HUP INT TERM

	printf 'Downloading %s\n' "$archive"
	curl -fsSL "$url/SHA256SUMS" -o "$tmp/SHA256SUMS" || fail "cannot download $url/SHA256SUMS"
	want=$(awk -v name="$archive" '
		$2 == name { count++; hash = $1; fields = NF }
		END {
			if (count != 1 || fields != 2 || length(hash) != 64) exit 1
			print hash
		}' "$tmp/SHA256SUMS") || fail "expected one entry for $archive in SHA256SUMS"
	curl -fsSL "$url/$archive" -o "$tmp/$archive" || fail "cannot download $url/$archive"
	got=$(sha256sum <"$tmp/$archive")
	[ "${got%% *}" = "$want" ] || fail "$archive does not match SHA256SUMS. Retry the download."

	mkdir "$tmp/bin"
	tar --no-same-owner -xzf "$tmp/$archive" -C "$tmp/bin" pomcp pomcp-worker LICENSE THIRD-PARTY.txt ||
		fail "cannot extract $archive. Check free space and retry."
	printf '%s\n' "$tag" >"$tmp/bin/.pomcp-install"
	"$tmp/bin/pomcp" doctor --setup --human </dev/null || fail "setup failed. Fix the error above and rerun the installer."

	if [ -e "$dir" ] || [ -L "$dir" ]; then
		[ ! -L "$dir" ] && [ -f "$dir/.pomcp-install" ] || fail "move $dir aside before installing"
		extra=$(find "$dir" -mindepth 1 ! \( -type f \( \
			-name pomcp -o -name pomcp-worker -o -name LICENSE -o \
			-name THIRD-PARTY.txt -o -name .pomcp-install \) \) -print -quit)
		[ -z "$extra" ] || fail "move $extra out of $dir before updating"
		mv -T "$dir" "$tmp/previous"
	fi
	mv -T "$tmp/bin" "$dir" || fail "cannot install to $dir"

	printf 'Installed %s to %s/pomcp\nFor this shell, run:\n' "$tag" "$dir"
	printf 'export PATH="%s"\n' "\$HOME/.local/pomcp:\$PATH"
)
