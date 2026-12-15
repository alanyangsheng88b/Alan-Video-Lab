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
