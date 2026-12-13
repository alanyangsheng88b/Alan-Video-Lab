# Alan Video Lab · Unified professional editor

This independent preview starts at `/?studio=editor`. The packaged root and the old production query also go straight into the same editor. There is one live canvas, one timeline, one undo history and one set of save slots. `?studio=legacy-production` is an explicit regression address, not an onboarding step or an editor button.

## Working in the same view
- Select a clip in the timeline to see timing and the relevant native controls. Select the object on the actual 3D canvas when the change is an object edit; the inspector identifies the shot, clip, or object path without guessing from the playhead.
- Play the preset example directly. For a new topic, open the inline drafting panel, preview its text and shot scope, then explicitly append or replace. A discarded or stale draft does not change the timeline. Blank/reset and accepted replacement are native undoable edits.
- Use a frame-accurate position, split at the playhead, or trim a clip with its actual handle. Ordinary trim/drag/split do not ripple unrelated clips. Undo and redo restore the native edited state and active time.
- Editing a caption does not silently rewrite the wave file. Keep or explicitly replace the recording over the cue. Stock narration uses matching Kokoro template lines; arbitrary text uses local authorized audio with estimated lip timing. Local cue repair is a single undoable transaction and guards unrelated spans.
- Preview and export in place. The export panel respects current project timing, actual audio support, and an explicit choice before retaining outdated voice. Completion is shown only for a generated file.
- Compact portrait uses the same native preview and tracklist with the original properties panel; short landscape repositions those views rather than cloning them. No new project, selection or playhead is introduced during rotation.

Source baseline: Production Pro `efcbe9b5db2ba38457b3dc69f23187b5cb96864f`. The release uses the same verified V10 actor (65 joints), original 17-clip science example and fingerprinted narration library; the actual assets and art remain owner-only. Earlier previews, Cloudflare production and main are not edited. Cloud browser and touch simulation tests do not imply Apple device or audio codec support on every browser.
