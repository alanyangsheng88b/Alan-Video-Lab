#!/bin/sh
# Portable official x64 release, independent of system packages. No root or MCP.
set -eu
umask 077
test "$(uname -sm)" = 'Linux x86_64' || { echo 'This pinned archive is Linux x86_64 only.' >&2; exit 1; }
base=${1:?"Usage: sh bootstrap.sh /absolute/private/path/outside/checkout"}
case "$base" in /*) ;; *) echo 'Choose an absolute path' >&2; exit 1;; esac
mkdir -p "$base"
base=$(cd "$base" && pwd -P)
repo=$(cd "$(dirname "$0")/../.." && pwd -P)
case "$base/" in "$repo/"*) echo 'Do not install into source control' >&2; exit 1;; esac
pkg=blender-4.3.2-linux-x64
test ! -e "$base/$pkg" || { echo 'Install target exists. Refusing to replace it.' >&2; exit 1; }
work=$(mktemp -d "$base/.install-XXXXXXXX")
cd "$work"
curl -fsSL --proto '=https' --proto-redir '=https' --max-time 600 --retry 2 \
  -o release.tar.xz "https://download.blender.org/release/Blender4.3/$pkg.tar.xz"
# https://download.blender.org/release/Blender4.3/blender-4.3.2.sha256
echo '4da1c956673c0485e63054e563ee69198cc8f80d8157dd7592dffc8a6a5592e6  release.tar.xz' | sha256sum -c -
tar xf release.tar.xz --no-same-owner --no-same-permissions
"./$pkg/blender" --version | grep '^Blender 4\.3\.2$'
mv -T "$pkg" "$base/$pkg"
unlink release.tar.xz
cd "$base"
rmdir "$work"
echo "$base/$pkg/blender"
