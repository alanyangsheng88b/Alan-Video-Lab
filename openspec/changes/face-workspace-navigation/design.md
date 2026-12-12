## Context
The face studio already has a native disclosure, actor controls, local file inputs and recording pause analysis. The main transport is the only playback authority.

## Goals / Non-Goals
Keep these tools within one obvious action from the monitor. Do not simulate alignment, synthesize speech, import files on behalf of a user or introduce a second player.

## Decisions
Retain all real nodes and focus the requested section. Mirror play/pause state from the existing transport and route playback through it. Provide contextual notes and large touch targets.

## Risks / Trade-offs
Sticky controls must not cover the destination or crowd narrow viewports. Keep direct summary access and test keyboard return, mobile layout and actual timeline movement.
