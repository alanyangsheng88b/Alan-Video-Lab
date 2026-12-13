## Context
Start at public V9 application f254726 and the owner-only named V9 model whose identity is verified before use.
## Goals / Non-Goals
Improve canonical pose and extreme geometry at design reference framing; retain actual models, voice and editable timeline. Do not claim a synthetic channel or perfect anatomical fit. Prediction from new audio, motion capture, or an Apple hardware test are not part of the release audit.
## Decisions
- The body revision has explicit metadata in addition to the V9 compatible rig marker. Compatible uploads without it keep the original behavior.
- Keep design art opt-in and separately accessible from both live model renders. Comparison uses an independent V9 asset with common camera and pose inputs. Enable it only for the approved scoped example instead of importing it as the global actor.
- Keep old six viseme timings intact. Drive small motions from the existing aligned envelope, on the clip's seekable clock. Explicit capture or selected pose controls keep precedence.
- Preserve the source code in the application feature branch; keep authorized models and artwork out of the public tree.
## Risks / Trade-offs
High-density geometry can be slower on software GPUs; allocate a second rendering view only on demand. Audit mesh positions and matched frames, not only UI labels. Finite sampled pose tests do not prove absence of all possible intersections.
