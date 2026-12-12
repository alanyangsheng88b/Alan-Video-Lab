# Project state — 2026-12-12
Application version: 1.3.0-alpha.11 (package.json). Framework version: 1.0 bootstrap, not yet accepted.
Production ref: main at audit c88ca5f694834c4fbacbd00b68a3d5e9e130ea37.
Development ref: feature/video-lab-v2.0-rebuild; originally 2aac281b249bf433d27eec37ecfd9375711f0f8d, fast-forward synchronized to main before framework work. Read actual head on resume.
Baseline CI: https://github.com/alanyangsheng88b/Alan-Video-Lab/actions/runs/48954855040 — completed success; jobs report typecheck, unit tests, build, E2E and FFmpeg smoke steps successful. Individual skipped tests not established by job status alone.
Production configuration recorded in docs/production-deployment.md; production deployed SHA and actual browser parity not verified. Known owner preview: https://f78987e1.alan-video-lab.pages.dev/. Production: https://alan-video-lab.pages.dev/.
Asset audit: original Alan_textured.glb verified by GitHub tree metadata; original 65-joint asset has baseline test coverage. Facial V3.1 Lite binary absent from baseline public/models; do not claim it is deployed.
Active change: bootstrap-github-native-framework. Read tasks.md for outstanding acceptance. Framework CI and PR acceptance must be verified against actual head; this file intentionally does not predeclare them green.
Known gaps: no npm lockfile, production deployment access not verified, real iPhone and browser codec acceptance require evidence, live AI provider calls are distinct from mock tests. README contains historical version sections; use package.json for current version.
Next: validate framework, review PR, owner-authorized merge only; then inventory current regression coverage and address missing tests before V2.0 feature work.

## Preview recovery
Draft PR https://github.com/alanyangsheng88b/Alan-Video-Lab/pull/2 created. Owner observed missing preview alias; Cloudflare dashboard deployment details unavailable. Bootstrap commit a618ac4 run https://github.com/alanyangsheng88b/Alan-Video-Lab/actions/runs/48955712070: OpenSpec, typecheck, unit and build steps successful at audit; browser and renderer completion not yet established. Build provenance and recovery instructions added on the feature branch; verify the new head separately. No production merge.
