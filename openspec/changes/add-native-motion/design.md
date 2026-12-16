## Context

Project clips, including their offsets and frame-rate, are the source of time. Motion sublayers carry scene-local start/end and animation keys. No plugin or external service owns another timeline.

## Goals / Non-Goals

Goals: native template editing, deterministic seek, independent layout, local muxing, protected loopback CPU service and offline verification. Non-goals: running arbitrary HTML/JavaScript, full interactive simulation, third-party plugin embedding, or deploying a service to a public production domain.

## Decisions

- Motion is strict bounded data; scripts and external paths cannot be supplied as layer attributes.
- The same Canvas algorithm and procedural PCM render 2D in browser and Node. Font backends may differ; provide local browser fonts and retain font notices.
- Mix native motion on track 2 after Three.js and before captions. The template inspector is a view over the selected clip, using the existing history and persistence.
- Preserve the existing supported codec checks: unsupported MP4 offers but does not start WebM. FFmpeg is the portable server H.264/AAC path.
- Token-scoped single-host job submission is opt-in; use TLS and distinct tokens per consumer before hosting. Keep cloud cost at zero for the lab.
