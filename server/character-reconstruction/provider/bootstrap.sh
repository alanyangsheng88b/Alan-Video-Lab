#!/bin/sh
# Materialize the offline runtime; no image arguments or external inference calls.
set -eu
umask 077
cd "$(dirname "$0")"
case "$(uname -m)" in x86_64) ;; *) echo "Only CPU x86_64 Linux has been evaluated" >&2; exit 1;; esac
WEIGHTS="$(realpath -m "${ALAN_TRIPOSR_WEIGHTS:-$PWD/model.ckpt}")"
python="${PYTHON:-python3}"
tmp="$(mktemp -d ./bootstrap.XXXXXXXX)"
trap 'rm -rf -- "$tmp"' EXIT HUP INT TERM
fetch() {
    url="$1"; target="$2"; expected="$3"
    if test -e "$target"; then
        echo "$expected  $target" | sha256sum --check -
        return
    fi
    mkdir -p "$(dirname "$target")"
    curl --proto '=https' --proto-redir '=https' --fail --show-error --location --retry 2 --connect-timeout 25 --max-time 1200 --output "$target.part" "$url"
    echo "$expected  $target.part" | sha256sum --check -
    mv -- "$target.part" "$target"
}
# Original code: MIT and upstream notices from VAST AI; keep runtime/LICENSE.
fetch https://codeload.github.com/VAST-AI-Research/TripoSR/tar.gz/107cefdc244c39106fa830359024f6a2f1c78871 "$tmp/src.tgz" bcb414550dcfcb9f5ea6a7b9c12f2bbff889f5b4a564a493178393360d9034ec
mkdir "$tmp/upstream"
tar -xzf "$tmp/src.tgz" --strip-components=1 -C "$tmp/upstream" --no-same-owner --no-same-permissions
"$python" bin/prepare_source.py "$tmp/upstream" runtime
fetch https://huggingface.co/stabilityai/TripoSR/raw/5b521936b01fbe1890f6f9baed0254ab6351c04a/config.yaml config.yaml 74ca708ce086bf68e97709ea6b3d91f14717921c04691e84043f0eb8fcc68e62
fetch https://huggingface.co/facebook/dino-vitb16/resolve/f205d5d8e640a89a2b8ef0369670dfc37cc07fc2/config.json dino.json b87c0270b97db085fd82cf114a761fd0f62ae7914fbd407c752a2260646b689c
fetch https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx u2netp.onnx 309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8
fetch https://huggingface.co/stabilityai/TripoSR/resolve/5b521936b01fbe1890f6f9baed0254ab6351c04a/model.ckpt "$WEIGHTS" 429e2c6b22a0923967459de24d67f05962b235f79cde6b032aa7ed2ffcd970ee
echo "Runtime verified. Run --probe inside the isolated Python environment before serving."

