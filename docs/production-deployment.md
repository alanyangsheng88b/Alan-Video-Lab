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

## Preview recovery and provenance (2026-12-12)
The V2.0 rebuild branch alias displayed Cloudflare's default "Nothing is here yet" page in the owner's browser. GitHub commit a618ac45d1ded41f7ad703f94807f88b17552b40 had no combined deployment status at audit; absence is not proof of the root cause. Draft PR #2 was opened to expose preview integration. Do not merge main to repair preview.
Dashboard: Workers & Pages → alan-video-lab → Settings → Build → Branch control. Enable preview deployments for the exact branch feature/video-lab-v2.0-rebuild (or feature/* if desired); inspect exclusions and build watch paths. Keep main as production branch. Build: npm run build; output: dist; root: repository root; Node 22. If no deployment appears, inspect Git integration and retry/create the branch deployment in the dashboard. Copy the actual successful deployment URL from Deployments.
Build now emits /build-info.json (name, version, commit from CF_PAGES_COMMIT_SHA or GITHUB_SHA, null if unavailable). Verify exact SHA against GitHub and open the editor before accepting. Never infer a successful deployment from a guessed alias or green CI. Dashboard access is not established in this chat.
