## 1. RED
- [x] 1.1 Reproduce on main dfef645: 60 s refusal, muted footage, head outside view, inert shortcuts, no library.
- [ ] 1.2 Record failing unit and browser tests.
  - [x] 1.2a Playhead regression RED on dfef645: scrollLeft remained 0 after crossing viewport (Chromium).
  - [x] 1.2b Playhead GREEN: Mac Chromium and WebKit, edge crossing, manual scroll release, resume; four controller tests.
  - [x] 1.2c Long-form browser RED on d91098a: real Chromium loaded a 75-second synthetic image/caption project; the native `#oneExportRun` button remained disabled at the 60-second guard.
  - Remaining RED/GREEN for other proposal items not yet complete.
## 2. Implementation
- [ ] 2.1 Shared limit. 2.2 Sound and fades. 2.3 Timeline editing. 2.4 Electronics library. 2.5 Legacy entry link.
  - [x] 2.2a Browser-only new-video source sound, gain, legacy silence and original-sound switch. Agent browser proof: enabled VP9+Opus 2.040s, decoded PCM peak 1678, disabled VP9 only. Audio fades remain pending.
  - [x] 2.2b Independent review found silent overlapping clip false rejection and invalid historical gain on opt-in; RED/GREEN on silent-container test, opt-in normalization tested. No local/offline rendering expansion.
  - [x] 2.3a Playback follow only (EDIT-02, T03-EDIT-02); other keyboard features remain pending.
  - [x] 2.1a Controlled first implementation: one 120-second direct-browser-only policy, native UI/structured render/encoder checks. Preserve all generation, storyboard computation, automatic insertion, voice and independent local/offline 60-second limits. Full 600-second shared target remains open.
## 3. Verification
- [ ] 3.1 Units, types, build, OpenSpec, affected browser suites.
- [ ] 3.2 Produce a real film over 60 s and inspect it with ffprobe.
  - [x] 3.2a Controlled 75s direct browser slice: actual Mac Chromium export, independent ffprobe 75.000000s / 2250 decoded frames / VP9 1280×720 30fps; 121s blocked with no further encoding or project mutation. See [receipt](../../../docs/qa/creator-flow-longform-browser.md). Real mixed/audio, 120s stress, WebKit and 600s target not established.
- [ ] 3.3 Exact-head CI. - [ ] 3.4 Alan's visual review and release approval.
