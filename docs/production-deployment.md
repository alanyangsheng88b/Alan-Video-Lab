# Production deployment

Cloudflare Pages project: `alan-video-lab`.

- Production branch: `main`
- Automatic production deployments: enabled
- Build command: `npm run build`
- Output directory: `dist`
- Root directory: repository root
- Node version: 22

Baseline: V1.3.0 Alpha 11, commit `2aac281b249bf433d27eec37ecfd9375711f0f8d`.
The successful preview `f78987e1.alan-video-lab.pages.dev` was built from this baseline. This documentation-only commit requests a new build after the production branch was changed to main; it does not modify application code or assets.

Acceptance: verify a successful Production deployment in Cloudflare and check https://alan-video-lab.pages.dev/ against the desired preview before declaring the release complete.
