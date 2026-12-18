## Context
The existing editor updates native button labels and ARIA state. The responsive shell reuses those controls instead of making a second playback or editing command path.

## Goals / Non-Goals
Keep a usable monitor with technical inspection open, make controls easier to target, and make the first edit obvious. Do not change render scale, gestures, clips or waveform drawing.

## Decisions
Use the existing monitor controls, reparent only viewport options when resizing, retain labels for assistive technology and synchronize timeline buttons with native disclosure and pressed state.

## Risks / Trade-offs
Compact screens trade title text for six labeled controls. Preserve the accessible timeline name, extended controls, full timeline and scrolling. Verify real edits, not just painted icons.
