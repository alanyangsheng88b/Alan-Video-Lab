#!/usr/bin/env bash
set -euo pipefail
ROOT=$(pwd)
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
npm run character:sdk
npm pack --cache "$TMP/npm-cache" --pack-destination "$TMP" ./dist/character-sdk >/dev/null
mkdir -p "$TMP/node_modules/alan-character-sdk"
tar -xf "$TMP"/alan-character-sdk-*.tgz --strip-components=1 -C "$TMP/node_modules/alan-character-sdk"
ln -s "$ROOT/node_modules/three" "$TMP/node_modules/three"
ln -s "$ROOT/node_modules/@types" "$TMP/node_modules/@types"
test -z "$(tar -tzf "$TMP"/alan-character-sdk-*.tgz | grep -Ei '\.(glb|gltf|bin|ktx2|blend|fbx|usdz)$' || true)"
cat > "$TMP/consumer.mts" <<'TS'
import { Scene } from 'three';
import { loadCharacter } from 'alan-character-sdk';
import { createState } from 'alan-character-sdk/core';
import type { Manifest } from 'alan-character-sdk/assets';
const scene = new Scene();
const state = createState();
async function switchActor(manifest?: Manifest) {
  const actor = await loadCharacter({scene, manifest, manifestUrl:'/private/manifest.json', state});
  actor.setWardrobe({cap:false});
  await actor.restoreState(actor.getState());
  await actor.setQuality('low');
  actor.setExpression('smile', 0.7);
  actor.dispose();
}
void switchActor;
TS
"$ROOT/node_modules/.bin/tsc" --module nodenext --target es2022 --strict --noEmit --skipLibCheck "$TMP/consumer.mts"
(cd "$TMP" && node --input-type=module -e "import {loadCharacter} from 'alan-character-sdk'; import {createState} from 'alan-character-sdk/core'; if(typeof loadCharacter!=='function'||createState().characterId!=='alan') throw new Error('public import failed')")
echo 'Independent SDK package: Three.js peer, TypeScript and JavaScript imports verified (no model binaries in tar).'
