## 1. Verify
- [x] 1.1 Reproduce the unchanged guided WAV save test in Linux WebKit on afca538.
- [x] 1.2 Assert stored byte count and restored File metadata and content in real browsers.
- [x] 1.3 Implement the bounded single retry and verify abort, save/reload and strict validation.
- [ ] 1.4 Verify physical hardware and exact-head CI before release.

## Evidence
- Base [afca538](https://github.com/alanyangsheng88b/Alan-Video-Lab/commit/afca538c3ec2f8a33c68d4b7666ee680e96d2b2a): unmodified guided-film WAV test failed in Linux WebKit with `Error preparing Blob/File data to be stored in object store`. Both new persistence cases also failed before the patch.
- Cloud Chromium and WebKit after the patch: 10/10 cases across media-save, project-save (including real transaction abort/retry) and the original guided-film WAV test. Two additional touch/mobile WebKit emulation cases passed. The test stores exactly 16,044 bytes and checks SHA-256, File instance, name, size, MIME type and lastModified after reload. Injected Blob error and native-first runs are separate. Synthetic WAV, not a physical iPhone test.
- Build, TypeScript and OpenSpec 2.4.0 strict validation passed. Check [exact-head CI](https://github.com/alanyangsheng88b/Alan-Video-Lab/actions?query=branch%3Afeature%2Falpha14-webkit-media-save) separately.
