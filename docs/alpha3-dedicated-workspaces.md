# Alpha 3 · dedicated workspace cutover

Branch `feature/video-lab-v2-alpha3-dedicated-workspaces`, rooted at Alpha 2 PR #7 head `8e837dcbe4fefeb41e32d44918971dbe24f86771`.
Confirmed user workflow: edit → character → inspect and apply a real change → return to original frame → undo. Motion is a separate composition workspace; the existing timeline remains the editor. The dock/navigation use a single SceneIR/project commit path. The “all workspaces” route is a directory, not a menu covering the video.

## Access and reversibility
Use `/?studio=editor&layout=alpha3&workspace=example` in the packaged owner preview. Explicit old editor URLs without the layout parameter still use the older shell. No production, old preview, main or DNS changes. No V11.3 private asset may be checked into GitHub. Package only verified assets into a separate single-owner release.

## Verification scope
Browser automation does not validate actual iPhone, Mac Worker or Dot Cloud connections. Design mocks are not production evidence. Independent first-time usability testing (5 users) is a separate acceptance gate. See PR evidence for actual tests and unresolved items.

| Workspace | Native operation | Boundary |
| --- | --- | --- |
| Editing | Existing video monitor, clip edit, timeline, locks and undo/redo | No new underlying editor |
| Character | Existing audition and bound 3D actor, expression strength, pose, action and wardrobe | 12 expressions and three private tiers require the owner asset; not an anatomy or cloth-quality claim |
| Motion | Native Canvas composition, editable templates, keyframes, curve, live project A/B | Application commits one clip; placement preserves other track contents |
| Writing | Native text clip, subtitle rewrite and local storyboard | Not a model-generated script |
| Scene | Native set, camera field of view and cinematic grade | Selected compatible SceneIR shots |
| Electronics | Teaching circuit controls and entry to Scientific CAD | Teaching models are not SPICE |
| Three.js | Scene objects, transforms, material and validated advanced SceneIR | Not a separate general-purpose CAD suite |
| Voice | Bring your own track or match the included Mandarin stock cues | No general cloud TTS |
| Music | Bring your own track, inspect waveform and adjust native mix | No AirHarp integration or DAW |
| Assets | Media library, import and relink | References remain browser-local |
| Render | Existing browser render and export settings | Existing format and length limits apply |
| Project | Save, reopen a JSON copy, backup and original media relink | Cross-device cloud sync not claimed |
