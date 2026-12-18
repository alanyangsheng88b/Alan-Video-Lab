## 1. Compatibility
- [ ] Reproduce the V5 production readiness failure without changing narration or weakening capture.
- [ ] Revise tests around explicitly acknowledged retention, including invalidation and undo.
## 2. Real audio editing
- [ ] Candidate WAV is previewed and written into T5 through the existing transaction; reject overflow without truncation.
- [ ] Local-only Qwen job and WAV import work without server upload.
## 3. Verification
- [ ] Cross-route handoff, Chromium and responsive UI evidence.
- [ ] Verify Mac samples independently from hosted workflows; distinguish Word/character evidence from phonemes.
- [ ] Track hosted browser and full GitHub CI reports without inferring success from samples.

## Follow-up: Mac-off continuity and Chromium audition
- [x] Preserve local recording and export handoff without adding an automatic provider.
- [x] Add a browser scenario that rejects all non-local requests and exercises recording import/application, plus the existing SHA-256 relink scenario.
- [x] Capture failed wide Chromium trace: live hero progressed, but cached cards repeatedly sampled their featured pose while their frame counters advanced.
- [x] Add an overload paint opportunity, preserving first-frame order, GPU fences, preview quality and manual interaction.
- [ ] Verify the original wide pixel assertions in both branch and PR CI at the exact follow-up head before declaring the intermittent fault resolved.
