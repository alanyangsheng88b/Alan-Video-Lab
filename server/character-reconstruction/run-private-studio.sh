#!/bin/sh
# Bind to the host's loopback only. For remote use, route through your existing TLS
# gateway with rate limits, exact host/origin and network egress blocked.
set -eu
: "${ALAN_PROVIDER_DIR:?Use absolute path to vetted read-only provider tree}"
: "${ALAN_WEIGHTS_DIR:?Use absolute path to vetted read-only weight tree}"
: "${ALAN_STUDIO_BUILD_DIR:?Use absolute path to built neural/ folder}"
: "${ALAN_SECRETS_DIR:?Use absolute path containing worker-token and owner-digest}"
for d in "$ALAN_PROVIDER_DIR" "$ALAN_WEIGHTS_DIR" "$ALAN_STUDIO_BUILD_DIR" "$ALAN_SECRETS_DIR"; do
  case "$d" in /*) [ -d "$d" ] || exit 2;; *) echo "Mount paths must be absolute" >&2; exit 2;; esac
done
for secret in worker-token owner-digest; do
  [ -f "$ALAN_SECRETS_DIR/$secret" ] || { echo "Required owner-only secret file missing" >&2; exit 2; }
done
: "${ALAN_STUDIO_PORT:=8080}"
case "$ALAN_STUDIO_PORT" in ''|*[!0-9]*) exit 2;; esac
[ "$ALAN_STUDIO_PORT" -ge 1024 ] && [ "$ALAN_STUDIO_PORT" -le 65535 ] || exit 2
: "${ALAN_STUDIO_ORIGIN:=http://127.0.0.1:$ALAN_STUDIO_PORT}"
exec docker run --rm --name alan-studio --read-only --cap-drop ALL \
  --security-opt no-new-privileges --cpus 4 --memory 9g --memory-swap 9g --pids-limit 192 \
  --tmpfs /tmp:rw,nosuid,nodev,noexec,size=1g \
  --publish "127.0.0.1:$ALAN_STUDIO_PORT:8080" \
  --mount "type=bind,src=$ALAN_PROVIDER_DIR,dst=/provider,readonly" \
  --mount "type=bind,src=$ALAN_WEIGHTS_DIR,dst=/weights,readonly" \
  --mount "type=bind,src=$ALAN_STUDIO_BUILD_DIR,dst=/opt/alan/ui,readonly" \
  --mount "type=bind,src=$ALAN_SECRETS_DIR/worker-token,dst=/run/secrets/worker-token,readonly" \
  --mount "type=bind,src=$ALAN_SECRETS_DIR/owner-digest,dst=/run/secrets/owner-digest,readonly" \
  --env ALAN_TOKEN_FILE=/run/secrets/worker-token --env ALAN_STUDIO_OWNER_DIGEST_FILE=/run/secrets/owner-digest \
  --env ALAN_STUDIO_UI=/opt/alan/ui --env "ALAN_STUDIO_ORIGIN=$ALAN_STUDIO_ORIGIN" \
  --env "ALAN_V31_SOURCE_PREVIEW=${ALAN_V31_SOURCE_PREVIEW:-0}" --env "ALAN_V32_PAIRED_VIEWS=${ALAN_V32_PAIRED_VIEWS:-0}" \
  "${ALAN_STUDIO_IMAGE:-alan-reconstruction:v3.2}" python -m uvicorn studio:application \
  --factory --workers 1 --no-access-log --no-proxy-headers --limit-concurrency 12 --host 0.0.0.0 --port 8080
