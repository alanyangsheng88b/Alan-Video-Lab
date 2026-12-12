# Architecture
## Development plane
ChatGPT → GitHub connected API → isolated feature ref / OpenSpec change / PR → GitHub Actions evidence → owner approval → main → Cloudflare Pages. The AI framework is repository documentation plus cloud CI, not an agent daemon. No autonomous persistent process or model-specific plugin is required. ChatGPT must explicitly fetch the entrypoint; automatic discovery in arbitrary chats is not guaranteed.

## Application baseline (main c88ca5f, 1.3.0-alpha.11)
- Vite / ESM / TypeScript, Three.js 0.170.0. index.html and src/editor.js coordinate the editor; src/core.ts, src/scene-ir.mjs represent data/scene contracts.
- src/scenes.js, generated-runtime.js, procedural.mjs, dynamics.mjs, presenter.js and facial-rig.mjs implement scene and actor paths; component-grasp.mjs and hand-proxy-fit.mjs cover grasp-related code.
- src/cad-import.js, step-import.mjs, cad-library.mjs, assembly-pro.mjs, section-pro.js and material-library.mjs cover CAD, assembly, sections and materials. occt-import-js is the STEP dependency.
- src/storage.js persists projects; src/export.js handles browser export; server/render.mjs is the optional deterministic rendering CLI. Browser codec support differs.
- src/mobile-studio.js and mobile-studio.css support mobile UX; tests/mobile.spec.ts runs Chromium and WebKit layout projects. WebKit emulation is not iPhone hardware validation.
- Original authorized GLB: public/models/Alan_textured.glb, 65 joints, blob 92e39ec7df35bb588fc6a4087f9e97078ad4aeef. Preview textures are generated before test/build/dev. Facial V3.1 Lite is not present in baseline public/models (see docs/alan-character-assets.md).
- Existing local AI and rendering options remain supported where previously implemented; the development plane itself does not require them.
## Delivery
Node 22; npm install (no checked-in lockfile at baseline), npm run typecheck, npm test, npm run build, npm run e2e. CI also uses FFmpeg/ffprobe. Cloudflare Pages: dist; production main, as documented in docs/production-deployment.md; exact deployed SHA must be confirmed separately.
