# Project state — 2026-12-13

## Creator flow direct-browser delivery candidate (2026-12-24)

[Controlled 75-second receipt](qa/creator-flow-longform-browser.md). Independent branch/worktree from `d91098a`: first conservative 120-second cap for direct browser delivery only; 600-second shared project requirement and all formal publication gates remain open.

## Creator flow continuation (2026-12-24)

Use the independent `fix/creator-flow-playhead-v31` candidate from exact main `dfef645`. The existing [creator-flow-long-form proposal](../openspec/changes/creator-flow-long-form/proposal.md) is the recovered design, not evidence that all requirements are implemented. First bounded fix is EDIT-02 playhead visibility: baseline Chromium failed; Mac Chromium and WebKit passed after implementation. Existing project state and undo history are unchanged. Independent source-video audio work adds a persisted original-sound switch, shared source gain and browser-only media decode/mix. Legacy absent flags stay silent. Actual Mac Chromium independent export gave 2.040s VP9+Opus, decoded PCM peak 1678, disabled export VP9 only; integrated final-head regression remains pending. Mac WebKit existing motion fade pixel test failed identically on main and initial follow candidate at t=3; same SHA of canvas, existing assertion retained. Other long-form/editor work, exact formal CI and preview remain pending.

## V2 完整性治理（2026-12-19）

独立分支 feature/video-lab-spec-integrity 基于 PR #23。先读 [CHECKPOINT](governance/CHECKPOINT.md)、[产品规格](governance/PRODUCT_SPEC.md)、[总任务](governance/MASTER_TASKS.md)。全部发布门禁关闭；私有高精度模型和 12 表情端到端尚未验收。

## Claude main workbench candidate (2026-12-19)

Independent feature/video-lab-v2-claude-editor from the approved design handoff. [Scope, regression and release boundaries](qa/claude-main-editor.md). Existing main, prior PRs and live previews are preserved.

## Voice Director V6 follow-up (2026-12-17)

The [Mac-off production guide](alan-video-mac-unavailable.md) distinguishes editing, authorized assets, Linux rendering and Mac-only Alan synthesis. The follow-up branch preserves the V6 preview and tests offline recording/relink and overloaded motion thumbnail painting without relaxing the original browser pixel assertion. Promotion requires exact-head CI; no hosted private actor or cloud Alan voice is enabled.

## V2.0 Alpha 3 · Dedicated workspaces

Continue from verified Alpha 2 PR #7 on the independent Alpha 3 branch; reviewed scope and acceptance in [Alpha 3 workspace notes](alpha3-dedicated-workspaces.md).

## V2.0 modular production (2026-12-16)

Use the isolated feature/video-lab-v2-modular-production branch from PR #5 draft head a55538d. See the [module matrix and deployment notes](modular-production-v2.md). Reuse the existing timeline. Freeze neural research and distinguish built-in editing, Local Worker and Cloud permission. Do not promote the private candidate to production without visual/model, device, full render and exact CI gates.

## Unified Studio deployment regression (2026-12-16)

Branch `feature/unified-studio-regression` addresses the gap between Git ancestry and deployed routes/private actor staging. See the [regression matrix](unified-studio-regression.md). Keep main, production and all older character sites unchanged.

## Native Motion & Unified AI Studio (2026-12-16)

Branch `feature/native-motion-unified-ai` continues `af5a5f2`. The same editor exposes the ten editable templates across both aspects and a combined Alan/GaN production. CAD remesh tests compare the complete authored state before and after user lock, rejection, unlock and attempted replay. See [operation and deployment](unified-motion-studio.md), [OpenSpec](../openspec/changes/add-unified-motion-studio/tasks.md) and [draft PR #4](https://github.com/alanyangsheng88b/Alan-Video-Lab/pull/4). No main, live deployment or DNS writes.


## V4.0 Gate A — CPU production / guarded GPU research (2026-12-16)

Independent branch `feature/alan-v4-gpu-hybrid-avatar` from `e20df24`. See [public provider research and validation boundaries](neural-v4/research.md) and the [OpenSpec change](../openspec/changes/alan-v4-gpu-hybrid-avatar/tasks.md). Preserve main and all old previews. No unrestricted GPU job or production promotion.

## Alan Character Studio V2.1 CPU alpha (2026-12-15)

Independent branch `feature/alan-v2.1-identity-reconstruction` from `59ba2dfbcf7009b6195452db1a99745ac7d3bdb3`. See [V2.1 identity reconstruction and validation boundaries](alan-v21-independent-identity.md).


## Alan Character Studio V2 · Image-to-character CPU alpha (2026-12-15)

Independent route `/?studio=image`, branch `feature/alan-image-to-3d-character-pro` from `c8ef8937f3a40fb5088686500199d121690e15e6`. This increment adds browser-local image analysis, G4 fitting, animated GLB and native Blender inspection. The G4 original, main, and existing live previews remain unchanged. See [implementation, benchmarks and scope](alan-image-to-3d.md).


## Alan Character Studio 1.3 — Video Capture

Independent branch `feature/alan-character-studio-v1.3-motion-capture`, based on V1.2 `c754ebc`. Start at [capture operation and verified scope](qa/alan-character-studio-v13.md), [OpenSpec](../openspec/changes/alan-character-studio-v1.3/tasks.md), and GitHub exact SHA CI. V1.2 and earlier Sites, main and production are not part of the rollout. Keep all recognizable source imagery, private G4 GLBs, project media and credentials out of source control.


**Alan V11 development:** `feature/alan-v11-character-studio`, based on the native editor. See [development checkpoint](alan-v11-character-studio.md) and [character evidence protocol](character-v11-review.md). This is not an accepted private preview or a production update.

## Current track: Alan V9 Facial Reconstruction Pro

Independent branch `feature/alan-v9-facial-reconstruction` from `fd22fb746d83e9ab2f4a73d617edbadc1546a328`; current version `1.3.0-alpha.17.v9.1`. See [OpenSpec](../openspec/changes/alan-v9-facial-reconstruction/tasks.md) and [reconstruction acceptance](qa/alan-v9-reconstruction.md). The build must keep earlier previews, main and production unchanged; do not publish raw private model or comparison imagery to the editor repository.

## Current track: Facial Expression Studio Pro

Independent branch `feature/facial-expression-studio-pro` from `c27418c`, version `1.3.0-alpha.17.face.1`. Read [workbench/API](facial-expression-studio-pro.md) and [OpenSpec](../openspec/changes/facial-expression-studio-pro/tasks.md). Keep owner-only media out of GitHub and never mutate previous previews, main or Cloudflare production.

## Current track: Scene & Motion Library UI Pro

Independent development branch `feature/scene-motion-library-pro` from released Cinema Pro `f4b06260`, version `1.3.0-alpha.17.motion.1`. See [三步工作台与结构化接口](scene-motion-library-pro.md) and [OpenSpec](../openspec/changes/scene-motion-library-pro/tasks.md). Preserve all previous previews, main and Cloudflare production. A branch’s exact Actions and authenticated private Site build info are independent checks; private binaries and owner project content do not enter public GitHub.



## Current track: Cinematic Rendering & UI Pro

- **Editor development:** `feature/cinematic-rendering-ui-pro`, based on the verified public Hybrid source `5f9a0e86e31353a3751cbeae6196276d6f89953e`. Resolve this branch and its exact Actions head when resuming; never resume this brief on the framework rebuild branch.
- **Previous accepted Hybrid evidence:** regular [49075037407](https://github.com/alanyangsheng88b/Alan-Video-Lab/actions/runs/49075037407) and specialized [49075037427](https://github.com/alanyangsheng88b/Alan-Video-Lab/actions/runs/49075037427) both green. The owner-only Hybrid Site v2 served that exact public commit in its authenticated `build-info.json`; private packaging is a separate revision, not a public Git commit. Both its renderer and true non-default cloud geometry were exercised. Browser checks are not physical Apple device or owner creative acceptance.
- **Production:** main was `c88ca5f694834c4fbacbd00b68a3d5e9e130ea37`, with no promotion requested. All earlier private preview URLs and the public production site are preserved.
- **Framework track:** `feature/video-lab-v2.0-rebuild` remains independent; the historical notes below are not this editor's active release pointer.
- **Next gate:** see [Cinema Pro guide](cinematic-rendering-pro.md), exact source and private built-in lesson; no automatic main merge.

## Historical records

Application version on the integrated preview branch: 1.3.0-alpha.17 (package.json). Framework version: 1.0 bootstrap. Production retains Alpha 11.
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

## Presenter motion continuity (2026-12-12)
[Isolated branch](https://github.com/alanyangsheng88b/Alan-Video-Lab/tree/feature/alan-motion-continuity) from [development baseline](https://github.com/alanyangsheng88b/Alan-Video-Lab/commit/5bf86405c518e7c36d28618de262852c45a0839c). OpenSpec: [smooth-alan-motion](../openspec/changes/smooth-alan-motion/tasks.md). No main edit, merge or production release.
Three new regressions failed before the fix (6 s gait seam, 6.43 s palm reversal, cyclic action clock). After: 80/80 cloud-sandbox tests via `node --import tsx --test tests/core.test.ts tests/scene-ir.test.mjs tests/alan-asset.test.mjs` (the tsx CLI could not create its IPC pipe); typecheck and build passed. Four focused Playwright cases passed with a local Chromium/SwiftShader executable, including the editor quick-start path, grasp and the 21 s pinch transition. Compare the same frames using the 30 s performance at 6.43, 10.85 and 21 s. Review exact-SHA [Actions](https://github.com/alanyangsheng88b/Alan-Video-Lab/actions?query=branch%3Afeature%2Falan-motion-continuity), real device and owner acceptance separately.

## Phase 1 experience preview
Integration: `feature/video-lab-experience-phase1`; resolve its current head and GitHub Actions before quoting test status. Scope includes studio responsiveness, timeline editing, terminal-frame preview parity, Alan body-motion continuity and Chinese science-film template generation. Keep models and project files backward compatible. The existing default model is not an ARKit facetracking asset; do not infer private face imports, physical iOS behavior, online AI provider runs or deployment status from a passing CI run. Maintain the prior Alpha 11 production reference until release gates are evidenced.

## Presenter face compatibility (2026-12-12)
[Independent branch](https://github.com/alanyangsheng88b/Alan-Video-Lab/tree/feature/alan-face-compatibility) from [4c98fdb](https://github.com/alanyangsheng88b/Alan-Video-Lab/commit/4c98fdb7fd03b2442109413158a3761a13091fbf). Five new unit regressions failed before implementation. After: 85/85 Node tests, typecheck, build and five focused Chromium tests passed in an isolated sandbox. Two separately supplied, local-only GLBs were also imported and checked there: matching 65-joint names and inverse binds, two usable ARKit eyelid channels plus eye meshes and runtime or embedded mouth shapes. No private GLB is in this patch. The default model has 0/52 ARKit shapes and six surface visemes at runtime. [OpenSpec](../openspec/changes/alan-face-compatibility/tasks.md). Acceptance requires exact-SHA CI and target-device review.

The independent panel uses the rendered editor frame (no extra WebGL context). Desktop Chromium passed key creation, shared undo with reselection, pulse, key navigation and deletion, existing importer and two production-template checks. A separate 390×844 Chromium emulation using a local-only eye rig confirmed left/right controls and blink toggle; not a physical iPhone. Side-by-side V4 checks showed the corrected legacy lid material no longer blows out to white under the editor's default lights. This does not resolve all artwork or anatomical limitations.

## Phase 2: Facial animation and experience preview
Integration: `feature/video-lab-alpha13` on Alpha 12 (161efd0). Alpha 12 CI 48994105868 caught one camera save/restore regression after otherwise successful browser cases; keep the full dragged-track equality assertion. Alpha 13 makes the real transaction state visible and adds failure/retry coverage. The facial preview honors authored channels, does not bundle private GLBs, and does not imply ARKit 52 mesh coverage or measured Chinese audio alignment. Physical iOS performance, a remodeled head, and production rollout remain separate acceptance gates.

## Phase 3: Digital human and video studio preview
Integration: `feature/video-lab-alpha14` starts at verified local-narration commit afca538 (Alpha 13 34ef300). This preview adds a responsive monitor, real PCM waveform reuse and live trimmed windows, clip-local Mandarin cue import with an optional narration-pause gate, explicit browser WebM/Opus compatibility and a real offline Mandarin CLI voice-to-MP4 route. No public assets replaced. A private V5 model can be loaded locally for review; do not equate it with the default model, full ARKit 52, or audio-to-phoneme alignment. Full mobile-actor and encoder capabilities require actual device evidence, even after the Linux WebKit audio-file persistence regression has a targeted fix. Never use cloud emulation metrics as device FPS or production acceptance.

### Media persistence follow-up
On the exact Linux WebKit native Blob/File preparation failure, save retries once with a 32 MiB aggregate binary-media cap, preserving the original bytes and metadata. Normal native saves, explicit aborts, quota errors and production behavior are not silently changed. Tested in Chromium and Linux WebKit, including a simulated mobile viewport, not physical iOS.

## Phase 4: Natural voice and character performance preview
Integration: `feature/video-lab-alpha15`; base c425567 (Alpha 14.1). Use [offline voice documentation](alpha15-offline-voices.md) and [Kokoro token timing](kokoro-token-timing.md). Engineering acceptance is exact-head CI plus actual offline voices with local model files. CI need not download weights; do not mistake contract or mocked tests for real speech. The private V6 rig retains 65 bones and has 6 of 52 verified ARKit channels, not a full new default. Model token events refer only to the originating waveform; no synthesis of an authorized personal voice, arbitrary-audio forced alignment, physical iOS performance or production release is implied.

## Phase 5: Facial expression studio preview
Integration: `feature/video-lab-alpha16` from 927b3ae. Read [the local audit instructions](face-rig-audit.md) before counting model controls. Preset availability is bound to genuine measured geometry per model; missing and reduced poses are intentional. V7 Orbital is private with 65 joints, 16 of 52 canonical ARKit channels and six visemes; its visual turnarounds and 30-second narration are separate Library deliverables. The clear geometry preview is not a full 52-channel rig, independently measured human phonemes or physical-device QA. No public model or production change.


## Phase 6: Collaborative editing preview
Development: `feature/video-lab-alpha17`, starting from Alpha 16 `8c128bc8ab431eca78f357779059b041f16e8e70`. Public GitHub keeps code, OpenSpec, reproducible synthetic acceptance evidence and CI. The owner-only Site is the only environment packaged with the editable narrated GaN example and private character. Use [the Alpha 17 guide](alpha17-collaboration.md) for the structured command API and limitations. Check exact-head Actions and the private Site's build provenance before treating a build as current. No merge into main and no update of the public production deployment.


## Scientific CAD Studio (2026-12-13)
Feature branch `feature/sculta-scientific-cad` starts at the verified Alpha 17 `6de73d1`; version `1.3.0-alpha.17.sculta.1`. [Issue #3](https://github.com/alanyangsheng88b/Alan-Video-Lab/issues/3), [operating guide](sculta-studio.md) and [teaching geometry evidence](sculta-teaching-examples.md) describe accepted scope. Keep private frontend and separate private modeling service isolated from Alpha 17, main and Cloudflare production. New preview retains the previous V8/GaN assets only under the same owner audience. No private media, credentials or Sculta WASM included in the public editor tree. Treat public synthetic models, exact branch CI, tested cloud outputs and physical devices as separate provenance.

## Scientific CAD Studio Pro (2026-12-13)
Independent `feature/cad-studio-pro`, version `1.3.0-alpha.17.sculta.pro.1`, starts at Sculta preview `fd02fdea`. The [Pro guide](cad-studio-pro.md) and [lesson provenance](cad-pro-lesson.md) track the general recipe subset, educational catalog, review boundaries and embedded science workflow. Keep both older private preview targets unchanged; do not merge to main or deploy production from this work. Keep the GPL kernel only in the independent backend, and private V8/audio only in the owner deployment. Check exact GitHub source/test runs separately from the private build and physical devices.

## Hybrid CAD & Cinematic Animation Pro (2026-12-13)

Isolated branch `feature/hybrid-cad-cinematic-pro` from Scientific CAD Studio Pro `582fe179`. Visual references `a177abed` and `2aac281`; see [Hybrid quality decisions and scope](hybrid-cinematic.md). Do not replace any prior preview, merge to main or publish to production without separate acceptance.

## V4.1 CPU private production candidate

Opt-in recovery of completed private results is separate from ephemeral input processing. Default providers and fixture visual-quality gates remain unchanged. No GPU billing authorization. See [V4.1 acceptance boundaries](neural-v4/v41-production.md).

## Character Studio V4.2

See [three-case TLS CPU results](neural-v42/README.md). A permanent authorized inference endpoint and high-fidelity rig validation remain open.

### 2026-12-19 · 契约扩展、资产身份与 CI 回归（PR #24）
- 新授权基线：`316a2bc7ed1f77e1b0159ee110de1da19eb6051f`，PR #23/base、main、正式站与旧预览不动。
- REQ-23 所有子项已纳入同一主管验收矩阵。发布门禁仍闭合。新增 ASSET_MANAGEMENT、ALAN_ASSET_REGISTRY 与精确 11 历史分叉证据。
- CI #50442820168：导出 98% 时仍在编码；宽屏失败时滑块已跳转但画面未重绘；问题与真实修复分开记录。
- 原版中档本机身份全证实；低/特写/历史 Blender 须继续私有查找与实测。R2 账户权限尚不可读，不因阶段性登记而视作云端完成。
- 后续本轮已从原私有云独立回读四份原件并证实同端点匿名 401，未新增付费存储。正式存储迁移及独立美术审批继续保留。
- 本轮工程：GaN 独占运行器，真正 30 秒 900 帧技术片已解码；1672px 真动作暂停定位修复通过浏览器专项；1366 剪辑画布尺寸改善、时间轴九行。待最新远程完整构建与史料实际交叉功能验收。

## 自主迭代 03：原创科普题材的手写入口

在 PR #27 的精确 head `5846233a1f8d54c1ea20789b6df583400ebcb493` 上复现：本地六类模板拒绝新题材，但只给出模板清单；经过独立步骤可以添加、编辑、保存真实字幕。候选改进仅连接现有工作流，保留分镜确认、素材、人物与导出机制。查看 [本轮 OpenSpec](../openspec/changes/provide-manual-science-guide-recovery/proposal.md) 和 `tests/one-ux-refine.spec.ts`。完整产品发布门禁和 Alan 验收仍开放。非任意题材 AI、音轨或自动场景生成。

## 自主迭代：分镜旋转后时间轴可达

以 Draft #30 `c1abde59b2721207ac060f3f7c42c290419588d3` 与 [失败的完整 CI](https://github.com/alanyangsheng88b/Alan-Video-Lab/actions/runs/50523116202/job/155892665544) 为基准。两个引擎在真实分镜→横屏→剪辑→撤销后，轨道视口约 80.2% 可见。修复只在折叠的短横屏中限制左右面板高度，不改工程、工具栏、轨序、渲染或安全区。保留 `tests/alpha2-flow.spec.ts` 既有 95% 和命中测试，叠加九轨顺序、本地滚动与最后一轨验证。专项是 UI-ED-09 / AT-VIS-01-C09 的子证据；公开环境无实体 iPhone 结论。
