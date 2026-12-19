# Native Claude main workbench candidate
Source lineage: original design a01a5285, product base 2ab6c05, independent implementation branch. The design handoff remains unchanged.

## Scope
- The approved graphite layout is a presentation layer for the Alpha 3 editing route (use `editorStyle=legacy` for comparison). Dedicated workbench routes and underlying canvas, undo, timeline ID, project storage, renderer and export paths remain native.
- Desktop density is a browser preference, separate from the project. The working ratio always comes from the project (16:9, 9:16, 4:3 and 1:1). Project commands use existing handlers. The compact project menu, seven-step guide, native scene/voice routes and full workbench directory remain reachable.
- Imported local image cards decode the actual Blob URL; videos use decoded native frames only, and audio uses existing native peaks. Unready media are labeled, not replaced with pretend thumbnails. No private V11.3 model or project data is added to the build.
- The display order is subtitle → annotation → motion → Alan → 3D → footage → background proxy → narration → music. A background proxy is not a physical track. Alan shares scene depth; drag, trim, history and composition are not reordered in storage. Existing gestures and shortcuts are retained.

## Baseline CI and zero-waiver policy
PR #20 run 50429356766 had 9 browser failures: physical track/playhead discovery counted the background proxy; extra disabled mobile context action; RC lock history contract; guide/annotation tests read lazy APIs without a readiness condition. Keep positive assertions for edits, lock guards, annotation, equal playhead positions, mobile actionability and guide data. Desktop/phone browser emulation is not Mac/Windows/iPhone device validation.

## Outstanding release gates
- Exact-head full GitHub Actions, and actual authorized V11.3 loading/appearance in the candidate.
- Confirm physical Mac/Windows keyboard behavior and iPhone portrait/landscape. No new conflicting shortcuts were introduced.
- 30-second authored seven-category media composition, including observed A/V parity across supported renderers, is a separate acceptance gate; the background remains the original scene proxy.
- Candidate is private review only. No main merge, old preview update or production promotion.
