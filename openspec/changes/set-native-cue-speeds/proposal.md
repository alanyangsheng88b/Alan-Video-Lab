## Why
Short conversational lines and denser technical explanations benefit from different delivery speeds. One global speed cannot reproduce that choice; stretching a mastered recording would invalidate native timings.

## What Changes
- Accept explicit per-cue speeds only for native stock Kokoro. Keep existing single-speed behavior and defaults.
- Validate the ordered list before inference. Record each speed alongside its paired audio and timing evidence.

## Capabilities
### New Capabilities
- `native-cue-speeds`: Set a bounded speed for each narration cue at synthesis time.

## Impact
Local CLI, existing Kokoro adapter and tests only. No new runtime dependency, browser changes, hosted voice, user data, model or generated media.
