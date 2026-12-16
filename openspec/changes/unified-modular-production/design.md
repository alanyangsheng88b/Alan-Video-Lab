## Context
PR #5 draft at a55538d, based on Native Motion. One native editor orchestrates SceneIR v1/v2, eight existing track identifiers, sample-specific IndexedDB slots, approved actor staging, CAD/OCCT, dedicated Character tools, local AI handoff, and browser/Node rendering. The default public build must not contain private media.

## Goals / Non-Goals
One composition and editor state, not a fourth studio. Reuse validated behavior before expanding facilities. Preserve current project data and behavior. A preview is not full V2 release approval. Do not promise WebCodecs, paid compute, direct remote Dot control or scientific model accuracy absent real validation.

## Decisions
- Add a backward-compatible version marker to the existing timeline object; keep authoring time in seconds and frame arithmetic controlled by project fps. Preserve SceneIR versions and real clip IDs. Do not pull 3DGS or neural work into the main viewer.
- Serialize missing media as local descriptors (id / MIME / bytes / SHA-256 where available), never external URLs or device paths. Linking requires selecting a file and matching binary digest before updating the document. A low-cost offline browser never silently uploads.
- UI uses existing monitor, inspector and project controller. Independent physical tools operate on supported interchange; any gaps remain listed, not fake clickable capabilities.
- AI planning, project execution and Compute Workers are separate. Editor contract is bounded/reviewable and does not grant CORS or arbitrary evaluation. Worker runs only allowlisted tasks; even an enabled AI provider cannot approve compute/upload.
- Continue branch topology from PR #5 head. Test independent of Dot on one commit and preview. Mark Local, browser, Cloud, incompatible hardware and real visual findings distinctly.

## Risks / Trade-offs
Unlabeled stale render diagnostics can let a preceding frame masquerade as the current edit. A staged capture view is not live simulation. Approved G4 deep flexion needs accurate body joined geometry; never hide the defect or replace the approved character silently. The privacy gate may block private model reuse on a different runtime. Reject newer unknown interchange instead of guessing; preserve existing local assets and exported projects.
