## Context
The editor exports a JSON reference, not media bytes. The local renderer uses a private loopback preview to render visual frames. Its browser bridge accepts only scene and text clips.

## Decisions
Use only an explicit CLI file, never a path from project JSON. Validate local file type, size and PCM metadata before launching the browser. Pass separate argument arrays and restrict the WAV demuxer to the file protocol. Remove only a validated track-5 reference from the visual copy. Derive start, source in-point, span and gain from that single clip, or start the supplied recording at zero for a visual-only project. Pad with silence to the exact video frame count; reject unintended truncation. Strip source metadata. Keep existing no-overwrite behavior and cancellation.

## Limits and rollback
No audio generation, speech recognition, voice matching, music mixing or browser AAC fallback is claimed. The scope is a local MP4 with one expressly supplied recording. Removing the option restores the original silent path without project migration.
