## Context

The existing producer uses directory-first arguments and emits a scene/text project, SRT and a 48 kHz mono WAV. The renderer at `afca538` supports one explicit WAV and does not load recordings from JSON. Reuse both rather than adding a second video encoder or modifying editor tracks.

## Decisions

- Require an explicit `--render` option. For new films, reuse `guideSeconds` and `planGuidedFilm`; an authored scene/text JSON instead keeps its own timing. Keep asset-only defaults and filenames.
- Reject paid providers, invalid quality, remote locations, overlong prompts and ambiguous project/prompt input before synthesis. Send captions via eSpeak standard input, never as options or shell text. Run the renderer with an argument array and an explicit locally generated WAV.
- Write editable outputs exclusively in render mode. Render into a temporary directory, copy the finished MP4 with exclusive creation, and preserve the sidecars when encoding fails. Existing Chromium and loopback-only Vite rendering requirements apply.
- Check the audio after decoding, not just the stream list. Compare the PCM waveform inside each caption at zero lag; inspect cue endings for silence. This verifies the file handoff and boundaries, not phoneme accuracy or natural voice quality.

## Compatibility and rollback

No new project fields or runtime dependencies. Removing `--render` uses the existing asset workflow; revert the change to remove the bridge. This is a local template-based workflow, not a hosted service, AI script-writing claim, custom Alan voice or new facial rig. No device or production acceptance is implied.
