# 大A独立数字角色工作室 · V1.0
This release uses the exact private Alan V11.3 G4 source assets and V11.2 comparison from the Video Lab `535d8ce` baseline. The standalone branch adds opt-in rig solver and wardrobe hooks; the production editor UI and deployments are unchanged. The independent Studio and examples are not replacements for Video Lab, AirHarp or IoT Platform production.

## Package separation
| Path | Role |
|---|---|
| `packages/alan-character-core` | Pure data, compatible state, presets and catalogues. |
| `packages/alan-character-runtime` | Three.js actor lifecycle, facial/body playback, wardrobe, quality and state. |
| `packages/alan-character-assets` | V1 release manifest and held-asset verification. |
| `packages/alan-character-sdk` | Developer facade, shared scene operations and TypeScript declarations. |
| `packages/alan-character-export` | Complete actor and skeleton animation GLB release tools. |
| `apps/alan-character-studio` | Standalone character workbench, with browser-local projects. |
| `apps/alan-character-examples` | Independent browser host with Video Lab / AirHarp / IoT scenarios. |

## Asset governance
Asset identity is digest, not URL or marketing quality. The manifest is bound to the V11.3 source commit, version, coordinate convention, canonical skeleton and face controls. V11.2 is brought forward as an **explicit** rollback/comparison, never substituted during an error. Old source review stays deployable.

GitHub publishes code only. Acquire the verified GLBs from an authorized asset source; never serve them from a public CDN just because the page is behind sign-in. The independent deployment is an owner-only immutable distribution of the same canonical bytes, not a separately edited character catalogue. Before sharing any preview, test the manifest and each GLB with both an authenticated request and a signed-out request, including a direct range GET. The store does not accept arbitrary URI pointers from imported presets. Save a snapshot before switching asset versions; an unrelated rig is not auto-migrated.

The Low model has 91,858 triangles, Medium 158,320 and Close-up 248,722. The last is a **candidate**, not an approved Ultra. Low is the minimum current source tier, not yet a dedicated 10–30k mobile geometry. A/B retains V11.2 at 69,718 triangles. Official sources contain embedded textures and no baked motion clips; movement comes from the shared runtime. A release with an authored action must bake valid glTF animation channels, and a released GLB must be checked with a second GLTFLoader, not simply accepted by file extension.

## Local private preview
Use `npm ci`, then `npm run character:build` (bundles *no private model*). Copy the build to a protected work directory outside the public checkout. Stage your own authorized GLBs with `node packages/alan-character-assets/stage.mjs <that-dir> low.glb medium.glb closeup.glb v112.glb` and serve that directory via a local or authenticated host. A signed-out production response must never return the private bytes. A build with no asset manifest fails explicitly rather than silently loading a public stand-in.

The second page is `/examples/`. The Video Lab scenario is a transport/scene interchange demonstration, not a published migration of the production editor. AirHarp is a virtual performer scenario, not a change to microphone or camera use. IoT uses simulated device state, not a live connection. The three share the actor, manifest and SDK. See [SDK installation and API](alan-character-sdk.md).
