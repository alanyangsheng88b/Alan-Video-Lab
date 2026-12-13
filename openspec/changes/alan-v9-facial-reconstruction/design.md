## Context

The V8 studio already supports close-up editing, actual Alan morphs, fixed-timeline Chinese articulation, local structured review and undo. Preserve the V8 source as a read-only original and compare matched camera poses.

## Goals / Non-Goals

- Add actual localized mesh changes, reliable closed/open extremes and reference-aligned emotion readability.
- Keep six mouth timing fields, existing editorial state and the original skeleton. Do not require 52 channels or claim certification.
- Maintain a functional browser preview, with camera angle review distinct from camera authoring.
- Preserve source code in the editor's GitHub branch and keep owner model bytes out of any public repository.

## Decisions

- Compose localized ocular, oral and head contour operations, transferring existing UV, bind and displacements through any topology changes.
- Distinguish optional real shape correctives from ARKit count. During speech or manual oral capture, independent silent extremes yield to narration.
- Store opt-in bounded head, chest, blink and gaze timing seeds in Scene IR. Pose sampling stays deterministic and does not replace any Mandarin timing data.
- Provide one independent private frontend and geometry service; keep any GitHub model backup encrypted separately from its recovery key.

## Risks / Trade-offs

- Matching the submitted image is a subjective visual review, separate from measured geometry clearances.
- Sampled extreme and overlay tests are not a proof for every possible weighted combination.
- Physical Apple-device and camera tracking tests are not implied by a cloud browser pass.
