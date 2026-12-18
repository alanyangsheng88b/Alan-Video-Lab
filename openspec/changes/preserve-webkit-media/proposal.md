## Why
Cloud WebKit rejects a real WAV File in the local projects store, preventing a narrated project from being saved. The existing guided-film test reproduced this on the unmodified afca538 baseline.

## What Changes
- Keep native IndexedDB media writes first. On the specific Blob/File preparation failure, try one bounded binary save.
- Reconstruct File instances with original bytes and metadata before opening a project.

## Capabilities
### New Capabilities
- `local-media-recovery`: lossless fallback when native file persistence is unavailable.

## Impact
Local project storage and browser regression only. No media uploads or JSON export changes.
