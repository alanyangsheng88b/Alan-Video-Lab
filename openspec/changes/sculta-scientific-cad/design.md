## Context

The baseline is public Git revision 6de73d154cc401122d475274221ec78b542e5d3f. Alpha 17 already has local serialized projects, Three.js rendering, CAD library and OCCT import, Scene IR animation and explicit AI proposal review. Sculta 0.4.6 can be invoked separately as a headless engine; main-branch documentation is not a release contract.

## Goals / Non-Goals

- Goals: editable non-manufacturing MOSFET demonstrator, bounded recipes with metric dimensions, named parts, reversible edits, and tested real engine outputs.
- Non-goals: physical process simulation, arbitrary command execution, sharing private media, claiming millable or mechanically qualified geometry, unattended production changes, or assuming a direct ChatGPT/Mac tool connection.

## Decisions

1. Pin the runtime and isolate the engine process/service from the existing web bundle. Evaluate trusted compiled predicates and recipe inputs, not untrusted filesystem/network commands or shell fragments. Bound numeric dimensions, sizes and duration.
2. Preserve stable IDs for parts and sources across matching parameter drafts. Distinguish confirmed engine-derived asset bytes from generated teaching transforms and avoid overwriting other project tracks.
3. Treat editor revisions and proposal review as shared by human and assistant. Default hosted preview opens independently of a Mac; when a provider is unavailable explain the unavailable operation and retain the editable example.
4. Keep Sculta program redistribution and original generated geometry separate. Check the pinned npm contents and upstream source, and document actual modes, notices and constraints before any distribution decision.
5. Persist public regression/fixture evidence in GitHub and compare real browser layouts. Use exact build metadata and preview deployment status separately from release validation on physical devices.

## Risks / Trade-offs

Unsupported historical features or engine results must fail without committing the proposal. Detailed dimension edits need actual regeneration; transformations are labeled and never treated as native exports. Public GitHub Actions accept only approved synthetic fixtures or bounded parameters; no private engineering project data or credentials are written into CI.
