#!/usr/bin/env bash
# Fixed public source, offline voice, standard Ubuntu host. Not a Docker execution.
set -euo pipefail
if [[ $# != 3 ]]; then echo 'Usage: render-sar-worker.sh SOURCE_ROOT sar-6s.json NEW_OUTPUT_ROOT' >&2; exit 2; fi
script_root="$(cd "$(dirname "$0")" && pwd -P)"
source_root="$(realpath "$1")"
project="$(realpath "$2")"
output="$(realpath -m "$3")"
[[ -d "$source_root" && -f "$project" && ! -L "$project" && ! -e "$output" ]]
case "$output/" in "$source_root/"*|"$script_root/"*) echo 'Output must be outside source and worker directory' >&2; exit 2;; esac
source_commit=dfef645643fe7906430a0e4e37127761b08245f0
[[ "$(git -C "$source_root" rev-parse HEAD)" == "$source_commit" ]]
git -C "$source_root" diff --quiet HEAD --
git -C "$source_root" diff --cached --quiet
check_sha(){ printf '%s  %s\n' "$1" "$2" | sha256sum --check --status; }
check_sha b3b1838681e5c3b04d245bb25ba388f69e5497df351b5b5dcceaf30fa3b47e02 "$project"
check_sha 98b7124229f4ea47699d0cd689e38d4cf25e9770b39778dd0a55f1b681a30860 "$source_root/tests/fixtures/render-smoke.json"
check_sha 98283a86ba79469902f83688ef5171f0e496078389ee7c79e0052fd739474beb "$source_root/server/render.mjs"
check_sha 1290f02f261cf1ea05b50900c6ad57fb1e2f63b55b8216da61e0c4d02eba95e3 "$source_root/server/produce-science-film.mjs"
# Exact Git blob also pins producer and dependency lock; verify both before executing.
[[ "$(git -C "$source_root" hash-object server/produce-science-film.mjs)" == 216004fda4817cd16c5aa6c6025d5a9d01f675ba ]]
[[ "$(git -C "$source_root" hash-object package-lock.json)" == e42c65e484750f076617ff4f8f0ec815ea5a7a6d ]]
[[ "$(git -C "$source_root" hash-object package.json)" == cd5839ae290e1a69592ec46b5d94f6af1643671f ]]
# Explicitly keep all online voice, private actor, user project, and inherited render overrides out.
unset ALAN_RENDER_ACTOR ALAN_RENDER_ACTOR_SHA256 ALAN_RENDER_CHROMIUM ALAN_RENDER_DEBUG ALAN_DURATION ALAN_RATIO ALAN_FPS MINIMAX_API_KEY MINIMAX_VOICE_ID ALAN_PROJECT_PATH ALAN_VOICE_PROVIDER PYTHONOPTIMIZE
export CI=true NO_COLOR=1 LC_ALL=C ALAN_VOICE_PROVIDER=offline
mkdir "$output"
mkdir "$output/metrics" "$output/production"
# Only remove directories created by this invocation; the result remains for atomic publisher.
cleanup(){ rm -rf -- "$output/production" "$output/metrics"; }
trap cleanup EXIT
[[ -x /usr/bin/time ]] || { echo 'GNU time unavailable' >&2; exit 2; }
cd "$source_root"
# Validate host identity rather than claiming a container image.
python3 - "$output/metrics/host.json" <<'PY'
import json,os,platform,sys,datetime
from pathlib import Path
os_release=dict(x.split('=',1) for x in Path('/etc/os-release').read_text().splitlines() if '=' in x)
if os_release.get('ID','').strip('"')!='ubuntu' or os_release.get('VERSION_ID','').strip('"')!='24.04':raise SystemExit('Ubuntu 24.04 host required')
if platform.machine() not in ('x86_64','aarch64'):raise SystemExit('unexpected host architecture')
assert os.environ.get('RUNNER_ENVIRONMENT')=='github-hosted', 'GitHub-hosted runner required'
x={'kind':'github-hosted-standard-host','docker_used':False,'os':os_release.get('PRETTY_NAME','').strip('"'),'arch':platform.machine(),'kernel':platform.release(),'runner_image_os':os.environ.get('ImageOS'),'runner_image_version':os.environ.get('ImageVersion'),'runner_arch':os.environ.get('RUNNER_ARCH'),'visible_cpu':os.cpu_count(),'run_id':os.environ.get('GITHUB_RUN_ID'),'run_attempt':os.environ.get('GITHUB_RUN_ATTEMPT'),'started_utc':datetime.datetime.now(datetime.timezone.utc).isoformat()}
Path(sys.argv[1]).write_text(json.dumps(x))
PY
deadline=$(( $(date +%s) + 900 ))
stage(){
  local name="$1" cap="$2"; shift 2
  local left=$((deadline - $(date +%s)))
  (( left > 0 )) || { echo "Production 900s budget exhausted" >&2; exit 124; }
  local requested=${cap%s}; (( left < requested )) && cap="${left}s"
  printf 'STAGE %s start UTC %s\n' "$name" "$(date -u +%FT%TZ)"
  /usr/bin/time -f '{"elapsed_seconds":%e,"user_seconds":%U,"system_seconds":%S,"max_rss_kib":%M,"exit_code":%x}' -o "$output/metrics/$name.json" timeout --signal=TERM --kill-after=15s "$cap" "$@"
  printf 'STAGE %s end UTC %s\n' "$name" "$(date -u +%FT%TZ)"
}
# Existing public CI install recipe; no remote model downloads or extra package registries.
stage apt_update 90s sudo apt-get -o Acquire::Retries=3 update
stage apt_install 150s sudo apt-get install -y --no-install-recommends ffmpeg espeak-ng fonts-noto-cjk
stage npm_ci 150s npm ci --no-audit --no-fund
stage build 150s npm run build
stage chromium_install 180s npx --no-install playwright install --with-deps chromium
# No actor/private project: built-in public scientific scene, offline eSpeak voice.
stage render 420s env ALAN_PROJECT_PATH="$project" ALAN_VOICE_PROVIDER=offline node server/produce-science-film.mjs "$output/production" --render=720
stage verify 60s python3 "$script_root/verify-sar-output.py" "$output/production" "$output/metrics" "$project" "$source_root" "$output/result.json"
cleanup
[[ ! -e "$output/production" && ! -e "$output/metrics" ]]
python3 - "$output/result.json" <<'PYRESULT'
import json,sys,pathlib
p=pathlib.Path(sys.argv[1]);r=json.loads(p.read_text());r["cleanup"]={"production_files_removed":True,"metrics_directory_removed":True,"runner_workspace_ephemeral":True,"result_retained":True}
temp=p.with_suffix(".tmp");temp.write_text(json.dumps(r,separators=(",",":"),ensure_ascii=False)+"\n");temp.replace(p)
PYRESULT
printf 'PRODUCTION_RESULT='
cat "$output/result.json"
printf '\n'
