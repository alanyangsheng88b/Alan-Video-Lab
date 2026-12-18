# Include existing character workflows in Video Lab builds
## Why
The root Vite build from 7079957 ships only the editor. Character projects exist in Git but their paths on a static host resolve to an error or a misleading editor fallback.
## What Changes
Publish the original role editor, browser-side reconstruction and private worker client from the same commit. Keep the separate character build and the actual worker gateway contract intact.
