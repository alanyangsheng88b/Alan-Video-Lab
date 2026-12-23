## 1. RED
- [x] 1.1 Reproduce on main dfef645: 60 s refusal, muted footage, head outside view, inert shortcuts, no library.
- [ ] 1.2 Record failing unit and browser tests.
  - [x] 1.2a Playhead regression RED on dfef645: scrollLeft remained 0 after crossing viewport (Chromium).
  - [x] 1.2b Playhead GREEN: Mac Chromium and WebKit, edge crossing, manual scroll release, resume; four controller tests.
  - Remaining RED/GREEN for other proposal items not yet complete.
## 2. Implementation
- [ ] 2.1 Shared limit. 2.2 Sound and fades. 2.3 Timeline editing. 2.4 Electronics library. 2.5 Legacy entry link.
  - [x] 2.2a Browser-only new-video source sound, gain, legacy silence and original-sound switch. Agent browser proof: enabled VP9+Opus 2.040s, decoded PCM peak 1678, disabled VP9 only. Audio fades remain pending.
  - [x] 2.2b Independent review found silent overlapping clip false rejection and invalid historical gain on opt-in; RED/GREEN on silent-container test, opt-in normalization tested. No local/offline rendering expansion.
  - [x] 2.3a Playback follow only (EDIT-02, T03-EDIT-02); other keyboard features remain pending.
## 3. Verification
- [ ] 3.1 Units, types, build, OpenSpec, affected browser suites.
- [ ] 3.2 Produce a real film over 60 s and inspect it with ffprobe.
- [ ] 3.3 Exact-head CI. - [ ] 3.4 Alan's visual review and release approval.
