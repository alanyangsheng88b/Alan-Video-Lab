# Hybrid CAD & Cinematic Animation Pro

Development is isolated on `feature/hybrid-cad-cinematic-pro`. The previous Alpha 17 collaborative editor, Sculta CAD and CAD Studio Pro previews are independent. This branch does not publish to production.

## Quality reference

- Current engineering baseline: Scientific CAD Studio Pro `582fe179cac48151e4e0134ec9f27913ce979835`.
- Earlier visual reference: Physics Cinema `a177abed0cec9a87ed929a6658766959c35a32e0` and its latest historical development head `2aac281b2`. These references share the open Three.js renderer and authored package/camera data. They are comparison candidates, not proof that every historical scene looks better.
- Observed content difference: the real CAD scene used measured mostly smooth surfaces, a single mostly wide teaching shot treatment and one procedural action per six-second segment. On an identical public mesh, avatar and camera, six Chromium frames in the historical and CAD Pro renderers were pixel-identical, including cut, explosion and reach. That controlled result rules out blanket renderer removal for those assets; it does not judge every shot. Restoration therefore works on authored content, material treatment and framing while keeping a separate measurement path.

## Editing and fidelity

Use the same device in three modes: CAD for source-truth geometry, Three.js for visual modeling, and Hybrid for real solids plus visual treatment. Scene IDs, playback, reviewed scoped requests and undo are shared. The original measured mesh, STEP export and Sculta parameters remain independent of the illustrative overlays. TO-220 MOSFET has a dedicated non-datasheet interior. Other families use their existing engineering geometry and eligible presentation surfaces, or their retained authored Three.js scenes; the default lesson does not assert proprietary internal structures for those parts.

The included 30-second Mandarin project has five separately editable camera, subtitle and performer clips, the same approved V8 character and audio media, and a tighter device cutaway. Close-up, explosion and return to the host are different camera setups rather than one orbit. Narration and music are not regenerated or retimed in this revision; the validated Kokoro timings remain aligned. The MOSFET lesson is a package-structure explanation and not a supplier drawing, electrical simulation or qualified manufacturing design. Its staging helper must read only separately authorized private local media; those assets must not be copied to the public repository or a guest preview.

## Verification boundaries

Code checks and public fixture captures can be reproduced on GitHub Actions. Record actual Chromium/WebKit, host and Mac/iPhone/iPad results separately. Editing, renderer and shipping gates are independent; no synthetic pose metrics, API status or screenshot alone establish releases on every device.

## Acceptance evidence

- [Matched historical frames and procedure](qa/hybrid-history.md): test same lens, project input, actor and package geometry before interpreting a visual regression.
- [Scoped interaction replay](qa/hybrid-scope.json): work on one annotated part over one time window, check edited frames and unaffected frames, then reject, accept, undo, redo and reopen the engineering project. The reviewed request is a real structured ChatGPT response; the site does not make an unattended LLM request.
- The five-cue V8 rig check (30 Hz, 900 intervals) held the original asset and voice data fixed. Peak joint advance dropped from 14.34% to 7.43% of body height per frame; peak palm-normal turn from 49.5° to 17.9°. These are motion discontinuity checks on the authored lesson, not a subjective quality rating or real-device performance benchmark.
- Desktop engineering/CAD, Three.js and hybrid are not interchangeable export geometries. All three views use stable part identities; pure visual replacements are opt-in, and free-form booleans that are not safely reproducible keep their original visible silhouette. TO-220 teaching features follow real part pivots through the cutaway and explosion.
- Real browser automation uses cloud Chromium and a Linux WebKit layout project; no physical Mac, iPhone or iPad is reported as tested.

The private preview route is [Hybrid CAD & Cinematic Animation Pro](https://alan-hybrid-cinematic-preview.alanyangsheng88b.chatgpt.site). It uses a separate owner-only Sculta service and does not change the three earlier preview origins.
