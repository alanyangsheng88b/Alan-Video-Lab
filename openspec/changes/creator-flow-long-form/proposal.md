## Why
The editor can arrange an hour of material but refuses to export, storyboard or insert past 60 seconds. Imported footage is silently muted in both preview and export. Audio cannot fade. During playback the playhead leaves the visible timeline. Copy/paste, ripple delete, edit-point navigation and Cmd/Ctrl+S do nothing. The Electronics workspace has no browsable parts library, although reviewed component packages already ship with the app.

Requirements: M02 (EDIT-02, EDIT-03), M04, M08, M10. Tasks T03-EDIT-02, T03-EDIT-03. This change does not mark those registry entries accepted.

## What Changes
- One shared browser delivery limit of 10 minutes, replacing scattered 60-second project caps.
- Newly added footage keeps its own sound; preview and export use the same gain and fade envelope.
- Fades for audio clips. Splitting no longer duplicates a fade at the cut.
- Playback keeps the playhead visible without fighting a manual scroll.
- Copy, paste, same-track ripple delete, edit-point navigation, save and zoom shortcuts, with an in-app reference.
- A searchable electronics library with real thumbnails, inserted into the existing timeline.
- A visible way into the current studio from the legacy root address.

## Capabilities
### New Capabilities
- `creator-flow`: long-form delivery, source sound, timeline navigation and electronics browsing.

## Non-goals
No runtime rewrite, new track, new service, new default route, or change to actor assets. The offline local renderer and per-shot/recording limits stay at 60 seconds.

## Impact
Editor timeline, browser export, electronics workspace. Optional `sourceAudio` clip field; older projects without it stay silent exactly as before.
