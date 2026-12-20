# CHECKPOINT · 从 GitHub 恢复

- 保护基准：PR #23 head `b3e008d9ca65d5a4a51dc87cd14e02c0dad9f90b`，tree `93309085645b8c33a2bc7e9b4ac20c071305d7e8`。设计原稿 `a01a52859d53e11ee6aefdf2f6dd03627c9eda96`。
- 不可变检查点 1：[冻结提交 66acb0f](https://github.com/alanyangsheng88b/Alan-Video-Lab/commit/66acb0fb81547d4adccc2dab0171e8aa0117d02d)，[草稿 PR #24](https://github.com/alanyangsheng88b/Alan-Video-Lab/pull/24)。
- 隔离分支：`feature/video-lab-spec-integrity`，本检查点的精确工作提交以 GitHub 分支 ref 与提交 URL 为准（不能把包含自身 SHA 的文件当作固定不可变对象）；新的证据写入被测提交 SHA。
- 阶段：第一版控制文件冻结，覆盖/历史/视觉与真实人物发布门禁均未通过。不得宣布完成。
- 已复现：与 #23 被部署树等同的归档，主剪辑→Alan→表情仅中性/微笑；请求的是公开预览 GLB，未搭载 owner 样例清单/三档私有文件；12 个源预设未删除。尚未证明所有合法高档绑定及保存运行。
- 下一项：T02-CHAR-FALLBACK / T02-CHAR-12 / T02-CHAR-65。追溯授权资产并分别核验每档；若无可用 V11.3，仅修正错误提示/可解释性，仍保持未完成。不得把其他旧模型/合成夹具作为验收。
- 恢复顺序：校对远端 base/head → AGENTS.md → 本目录 PRODUCT_SPEC、FEATURE_REGISTRY、UI_CONTRACT、ACCEPTANCE_MATRIX、MASTER_TASKS → PROJECT_STATE → OpenSpec proposal/design/tasks → 最近真实证据。按任务 ID 声明工作边界，分离代理工作树，保存复现/测试/差异/剩余风险。杜绝发布旧站或 main。

## 阶段二检查点
不可变前序门禁提交 [5d3f653](https://github.com/alanyangsheng88b/Alan-Video-Lab/commit/5d3f6537faf57fc17dc8e114d205a789f45b72f7)。现行候选的 PR #24 head 为恢复锚点；[人物专项证据与复验](CHARACTER_EVIDENCE.md)。中档原件本机导入与 12 项逐一应用、撤销重做、存档重开已经由实体 Mac Chrome 验证。T02-CHAR-12、T02-CHAR-65 尚不能关闭，先补齐各档、WebKit 与独立艺术审核。再继续完整功能核查，然后按 10 区视觉契约修订主剪辑台。父版本、正式站无变更。

- 候选应用代码与预览基线 [18960f7](https://github.com/alanyangsheng88b/Alan-Video-Lab/commit/18960f7b0513c2b9960f72852188ac9d3573c40c)，后续验收和规格提交若不改应用，仍须分别标明实际被测版本。
- 22 组规格拆成 66 条独立检查条款；子条款沿用原组功能及设计、任务、验收映射，不折叠历史总清单。

- 93 条历史 ref 都已确定相对 PR #23 的祖先/同一/分叉关系：[补充远端比较](HISTORY_REMOTE_COMPARE.json)。11 个分叉仍需逐能力审计；不是功能全量验收。

## 资产治理接续
- 受保护基线 [316a2bc](https://github.com/alanyangsheng88b/Alan-Video-Lab/commit/316a2bc7ed1f77e1b0159ee110de1da19eb6051f)，原故障 [CI 50442820168](https://github.com/alanyangsheng88b/Alan-Video-Lab/actions/runs/50442820168)。新提交查实际 GitHub #24 head；按 REQ-23 与 T07 各任务记录真实证明，不覆盖之前锁定契约。
- 先完成归档读回及浏览器权限测试，再做完整人物 + 人声 + 动效 + 场景实渲染；同时原断言复验两项 CI。11 分叉索引、各专属工作台、历史真实功能和独立 Claude 验收均继续留在任务表。

- V1.2 本人私有归档已回读。三档 V11.3 与 V11.2 对照 4 份均精确过 SHA、65/52；清单和四个源文件匿名均 401。中档与 Mac 原件同 SHA；原版 Blender 源工程未找到。授权私有预览的模型目录只发 V11.3 三档，旧对照继续留在归档。
- 新增原生同源资产入口与错误提示。网页读回、浏览器当地项目恢复、跨设备工程持久版本、真机和真实带声导出分别验收；不可互代。R2 无读取权限，并未开通服务。
- GaN：用原技术例实导出 30 秒 / 900 帧 H.264；改隔离 CI 运行次序，不降低测试标准。动作：主预览暂停定位优先，首帧直接按最终画质；宽屏和手机模拟 Chromium/WebKit 都有真实回归记录。
- Claude：主剪辑 1366×768 比较已收档，画布接近原稿、九行仍完整。设计未覆盖的移动端不能假设相同蓝图；其它视觉区域、独立工作台及全部历史真实功能仍为开放任务。GitHub 最新全量与 Alan 验收未通过前不得正式发布。

## 自主迭代 03 检查点

- 基线是 PR #27 的 `5846233a1f8d54c1ea20789b6df583400ebcb493`，单独联动分支 `candidate/video-lab-manual-first-line`。不覆盖旧 PR、main 和正式站。
- 范围为 `PROJ-01 / T05-PROJ-01 / AT-PROJ-01-GUIDE-MANUAL`，不是完整 `AT-PROJ-01` 的通过声明。真实验收查看候选 PR 的精确 SHA、浏览器结果与 [OpenSpec 任务](../../openspec/changes/provide-manual-science-guide-recovery/tasks.md)。
- 后续优先建立原创文案与真实场景／导出之间的缺失环节；此轮只验证本地字幕工作流，不把没有测过的配音、场景生成、跨设备恢复或成片导出作为完成项。

## 手机旋转回归检查点

- 从 [Draft #30](https://github.com/alanyangsheng88b/Alan-Video-Lab/pull/30) `c1abde59b2721207ac060f3f7c42c290419588d3` 新建 `candidate/video-lab-rotate-timeline`。不要修改历史 PR 或发布站。
- `T03-VIS-01 / AT-VIS-01-C09 / UI-ED-09` 的 [本轮 OpenSpec](../../openspec/changes/keep-rotated-timeline-in-viewport/proposal.md)：两引擎原完整 CI 相同 80.2% 裁切；变更仅供折叠横屏的本地轨道滚动。继续核对候选精确 SHA 的完整 CI 和实机浏览器，保持整个 UI 契约未关闭。

## 2026-12-20 · 主线完整性与云端恢复
- main 查验基准 2af298bfd828a5a7ee3f55d35ef77d7d4d96bded；#37 原集成头 b07839afd9f5e4ad4c6d72b453e20000451d444f。旧基线授权记录由 Alan 2026-12-20 15:00/15:17 的产品级常设发布授权取代：通过完整且真实的门禁才由 PR 合并，不再单独等待审批。当前不满足门禁。
- [历史审计冻结表](HISTORY_MAIN_2AF298B.md) 和 [机器可读证据](HISTORY_MAIN_2AF298B.json) 已核查 109 Branch refs、36 可见 PR、11 历史分叉和 56 登记项。源码存在、分叉能力、相关 CI、真实产品证据分别标记；并非全功能运行通过。
- 当前优先故障：已核实统一 v8 的独立人物工作台没有同源原版清单与 SHA 模型，与剪辑台不同；v8 也未装 ESP32。#37 原包只补了后者。恢复入口见 [主线发布契约](../assets/MAIN_RELEASE_WORKFLOW.md)；先从已授权历史归档核实清单和四个原件，随后在隔离包与正常登录后验双入口。
- 未验收：本人授权会话端到端、Mac 断开下所有云端工程能力、上传原声与合成盲听、全量历史功能语义恢复、独立视觉与手机验收。现有成片只能证明标准普通话音轨，不是 Alan 克隆。

## 电子资产 V1 · 原位升级接续
- 基线 main ed4030d88ba711355bb9d5a2dd7dd11bfde508ee；[原位集成契约](../../openspec/changes/standardize-electronics-library/in-place.md) 优先于 #38 的独立工作台草案。
- 正在验证旧资产固定版本/哈希与原 TO-220 属性区原位接入。此批不声称已新建正式模型、全量改造或运行云端发布。下一步：对两份旧工程实测像素、验证 TO-220 六部件选择/尺寸/编辑及有声导出，再制作 ESP32 统一模型和教学放大层。

## V11 electronics candidate checkpoint
- Source baseline `d63bbfdf5c9174d9bf6da4e2c4f9f5c270d9ce2a`; already-deployed private v10 is not modified by this candidate. Keep original owner-only audience and archive pins.
- Resume from [V11 delivery/evidence matrix](../assets/electronics-v1/V11-DELIVERY.md) and [in-place OpenSpec](../../openspec/changes/standardize-electronics-library/in-place.md). Canonical metadata and historic resolution use different manifest routes; exclusive discovery does not imply old project rewrites.
- The ESP32 asset is an in-place derivation of an accepted historical exhibit, not a newly surveyed manufacturing model; source materials and released immutable archives remain separate. Standard fixture is not a release receipt.
- Before release, check native-browser project journeys, high-quality visuals, same-frame independent animations, decoded audible high-definition output and hash-bound cold playback. No private file bytes or storage identifiers in public Git.

## V12 checkpoint
- User-merged V11 main: `abd476d14574cd0f059a6a953974b884dbbf623e`. The original private Site is the only release channel. Candidate private asset uses pinned ESP32 SHA `2c253c24ac8e31b17ebf7e4c67a971dbb4e70339801a1c3c85df9bce4cd9431e`; two legacy fingerprints are unchanged.
- Release checkpoint: verify the original private Site access and saved version, exact application SHA, user operation and previous rollback. Do not mark release status from a draft, file, or CI alone. Latest instructions take precedence over historical preapproval wording.
- Next tranche: integrate precise per-view animation capabilities for TO-220AB, MLCC and MRS25; optional lateral NMOS carrier animation from `5b8ed94` preserves the older narrated flow. Complete all native workflow, compatibility and one-click 1080p voiced MOSFET gates before claiming the next tranche.
