# Native Motion & Unified AI Studio
Base: `feature/native-motion-graphics`, `af5a5f2633ab265a598df95238cb2794feb43168`. This is the same Video Lab editor. Use `/?studio=editor`. No AI, ChatGPT, or Dot credential is required for the app itself.
1. Create a storyboard or a blank project.
2. Open 素材 to add media and use 原生动效 to choose one of five projects in each aspect. Select 加入 Alan × CAD 混合示例 for an editable combined timeline.
3. Select any timeline clip, open 属性, and edit it; use the existing undo, save/open and export controls.
4. AI is optional; use the existing workspace's review before committing proposals. The manual timeline, validation and undo are shared.

## Hosting and migration
Deploy `npm ci && npm run build` and serve `dist/` over HTTPS. Cloudflare Pages uses the existing project configuration (Node 22, root repository, output dist). Verify the exact GitHub SHA in `/build-info.json`. Never deploy the feature branch to the production slot. No DNS change is needed for a branch preview. The eventual alanalan.cn deployment can use the same files, with a separate same-origin gateway only if AI is explicitly authorized. Build and runtime need no plugin. A private acceptance host's access control is separate from the app's runtime.

Use the existing browser WebCodecs path for mixed projects. The standalone native Canvas/FFmpeg worker remains deliberately scoped to motion-only tracks; use `npm run render:local` for complete SceneIR production with the project's assets and authorized WAV. See [native motion renderer and licensing](native-motion.md). Device codec support is detected; Chromium and WebKit desktop emulation do not establish physical Mac/iPhone performance.

Only assets already authorized for publication and generated teaching materials are shipped. No private models, licensed voices, tokens or provider secrets belong in the static deployment.

## Verified boundaries
- The old CAD test compared a snapshot taken before an intentional lock with a project that now correctly serializes that lock. The new regression asserts the only change is `locked: [1]`, asserts complete equality after rejecting the stale proposal, then checks full equality after unlock and refused replay. CAD renderer logic is unchanged for that fix.
- The non-browser Sculta fixture worker installs only its locked CLI. SceneIR wardrobe values now use a dependency-free schema; only rendering needs Three.js. The isolated CLI/JS/MCP workflow and five output digests per fixture were rechecked.
- The featured sample has two editable GaN scenes, 3D presenter, native motion, two captions and one narration clip. It uses a real checked-in Sculta GaN teaching mesh, followed by a qualitative gate/channel diagram, not a circuit-grade simulation or a prerecorded sequence. The original presenter and public language sample are preserved. Lip motion combines the exact bundled clip's measured envelope and estimated pinyin windows. It is not phoneme-grade forced alignment.
- A real model response from Dot was copied into the editor, validated, reviewed and applied as an editable RC motion clip, then undone. The request contained the user's synthetic instruction, not private project data. The same-origin API path was tested with a controlled upstream substitute; production automated AI was not enabled. Without a configured provider, the workspace probes availability without uploading the prompt and returns to local editing.
- GPT-6.3 Astra Ultra: CAD regression and mixed scene/render; GPT-6.3 Astra Persistent: AI controls and gateway; separate GPT-6.3 Astra high review: WebKit and Chromium visual/interaction checks. No GPU rental, compute credits, or paid AI invocation.

To reproduce the editable source for the featured sample:
```sh
node scripts/generate-unified-mix.mjs ./unified-examples
ffmpeg -i src/assets/native-motion-gan.mp3 -af apad -t 6 -ar 48000 -acodec pcm_s16le ./unified-examples/narration.wav
npm run render:local -- ./unified-examples/unified-landscape.json ./unified-examples/demo.mp4 720 mp4 --narration ./unified-examples/narration.wav
```
See [AI handoff and authorized gateway setup](unified-ai.md) for the two AI entry points and offline behavior.

[Decoded video frame comparison](qa/unified-motion-frames.jpg): F045 and F135 in both aspects. The actual H.264/AAC export was 6 seconds per format, 1280×720 and 720×1280, each 180 frames at 30 fps. Independent FFmpeg audio decode matched the source with zero-sample lag and approximately 0.99996 correlation. This checks mux and speech timing, not phoneme accuracy. Cloud CPU/software-browser render times were 335.8 seconds and 326.9 seconds with both exports concurrent; not a physical-device speed test. Run `node scripts/check-unified-mp4.mjs <file.mp4>` to check the reproduction.

Independent review: all ten original templates passed edit/seek/undo/redo/save/reopen in WebKit. The featured sample passed the same shared-timeline flow in Chromium desktop and WebKit touch emulation. A new example has no artificial ten-second lead-in. When adding the featured sample to an existing project, it appends and fits the current 16:9 or 9:16 aspect; square and 4:3 projects receive an explicit format message instead of cropping the presenter or changing project settings.
