## 1. Tests and contracts
- [x] 1.1 Reproduce the missing ordered-speed contract in tests/mandarin-stock.test.mjs.
- [x] 1.2 Exercise paired durations and real PCM in the opt-in tests/kokoro-voice.integration.mjs.

## 2. Implementation and checks
- [x] 2.1 Validate requests in server/mandarin-voice.mjs and server/kokoro-durations.py and audit each selected speed.
- [x] 2.2 Document usage, validate strict OpenSpec and verify a local multi-cue take without shipping any media.

## Local evidence
- Before implementation: the ordered speeds were absent and the native helper rejected the new request field. Both new tests failed locally.
- After: 4/4 no-weight contracts and 2/2 opt-in real Kokoro tests passed. The original single-speed test remained unchanged. The same phrase at 0.86 and 1.20 generated 91,200 and 65,400 samples at 24 kHz; each matched its own token count in 600-sample hops.
- A local 30 s, five-cue CLI repeat preserved all five cue boundaries, native durations and 267 viseme keys. The delivery curves reproduced, not the stochastic waveform bytes. The 48 kHz master contained 1,440,000 samples. No weights, scripts containing private content or audio are included.
- Linux CPU only. CI runs the no-weight contracts; real neural inference is a separate opt-in check. Browser, physical device and publication status are independent.
