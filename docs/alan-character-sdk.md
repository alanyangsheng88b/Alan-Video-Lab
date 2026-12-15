# Alan Character Studio SDK 1.0
The standalone workbench and web examples use the same Three.js runtime. The SDK package does not contain any Alan model or token. Code and asset licenses are separate; access to the private actor does not grant redistribution rights.

## Quick start
Use Node 22. From the development repository:
```sh
npm ci
npm run character:build
npm run character:sdk
npm pack ./dist/character-sdk
```
Install the resulting package in an independent application along with `three@0.170.0`; TypeScript users should also install `@types/three@0.170.0`. Supply the protected Alan Character Asset Specification V1 manifest on that application's authorized origin, or stage a legitimately downloaded release through your local web server. Do not ship secrets in page code, allow arbitrary origins, or put private models under public static assets.

```js
import { Scene } from 'three';
import { loadCharacter } from 'alan-character-sdk';
const scene = new Scene();
const alan = await loadCharacter({ scene, manifestUrl: '/private/manifest.json', quality: 'medium' });
alan.setExpression('smile', 0.7);
alan.playMotion('greet', { loop: true });
alan.setPosition(0, 0, 0);
// From the host application's own render loop:
alan.update(1 / 60);
// Save a versioned editable snapshot; restore it explicitly on next launch.
const snapshot = alan.getState();
await alan.restoreState(snapshot);
// On navigation or removal:
alan.dispose();
```

`setQuality` and `restoreState` can load a new GLB. Await them, handle access or hash errors, and leave the last usable actor visible until loading succeeds. Drive `update` with elapsed time in seconds, not frame numbers; call `seek` when scrubbing a timeline. The Three.js host owns lights, camera, controls and render scheduling. The SDK has no dependency on Video Lab's editor DOM.

The character faces +Z, is Y-up, and its neutral floor is y=0. The workbench identifies V11.2 as an explicit comparison revision, not a transparent upgrade. The highest V11.3 quality is a close-up candidate, not official Ultra. Default browser use requires WebGL and Web Crypto in a secure context (localhost or HTTPS).

## V1.1 additive authoring and portability
Existing V1.0 actor calls keep their signatures. The packaged SDK is now `1.1.0`. Subpaths `/rig`, `/timeline`, `/viseme` and `/export` expose their own JavaScript and declarations; Three.js is still the peer. The SDK archive includes the bundled `pinyin-pro` MIT notice and no private character files.

```js
import { loadCharacterPackage } from 'alan-character-sdk';
const release = await loadCharacterPackage(await file.arrayBuffer(), { scene });
release.seek(1.2);
release.actor.setTarget('LeftHand', [0.22, 0.62, 0.19]);
release.actor.setPole('LeftHand', [0.44, 0.53, 0.08]);
const { constraints } = release.actor.getRig();
console.log(constraints.LeftHand.reachable);
release.dispose();
```

A V1.1 portable package is owner-local and **not encrypted**. Its receipt pins exact original asset bytes, payload lengths and SHA-256 digests. The offline loader reconstructs and independently verifies the selected authorized source asset before decoding it. Keep the package private; an integrity digest is not a signature. A package contains the selected LOD for offline use, not an unprotected entitlement to other tiers. V1.0 project imports retain old keys, and old V1 releases that depend on the authorized original are reported explicitly.

Use `actor.setTimeline(...)` for six authored lanes and `actor.getFrame()` for the evaluated playhead. `viseme.generateMandarin(...)` estimates Mandarin mouth-shape timing from text; an audio reference and hand retiming do not make it acoustic forced alignment. In the independent AirHarp example, MIDI can be supplied by a local SMF or optional Web MIDI input. The IoT example accepts validated, ordered `alan.device.event/1` JSON; it does not connect to hardware. The native Video Lab branch has an opt-in `?sdk=studio` local ZIP source import; its video timeline is kept native and is not replaced by the imported character's editing project.
