## 1. Command boundary
- [x] 1.1 Reproduce missing proposal and scope validation.
- [x] 1.2 Implement bounded commands, immutable review and versioned acceptance.
- [x] 1.3 Integrate native history, verify interval preservation, rollback and refusal paths.
- [ ] 1.4 Run exact-head CI and integrated application review before release.

## Verification
- First pass: the API module was unavailable on [8c128bc](https://github.com/alanyangsheng88b/Alan-Video-Lab/commit/8c128bc8ab431eca78f357779059b041f16e8e70). After implementation 5/5 focused tests passed. Full cloud Node run 122/122; typecheck, build and strict OpenSpec 26/26 passed.
- Local combined development checkout with review marks, UI and the real compositor: 2/2 Chromium checks. A forged cross-object patch was refused, preview produced distinct same-frame images with no revision change, reject left the project intact, approval created the correct four curve boundaries, immediate rollback and native redo restored the expected values. A bounded subtitle edit split one clip into three and reverted in one undo.
- Follow-up: first 6/8, then 8/8 after two rule fixes. Verify literal object prefixes and punctuation; fail closed if an outer fragment would orphan another valid same-clip mark. The partial edit retains the original clip ID on its central interval. No physical device or production verification is implied.
