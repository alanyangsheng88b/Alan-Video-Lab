# Alan Video Lab · Git 历史能力对照（只读）
基线：[`2af298bfd828a5a7ee3f55d35ef77d7d4d96bded`](https://github.com/alanyangsheng88b/Alan-Video-Lab/commit/2af298bfd828a5a7ee3f55d35ef77d7d4d96bded)，为本次查询的 main，不替代未来快照。历史来源：109 refs（REST 100+9+0），36 个可见 PR（#3 单独查询 404，不能推断原因），0 Releases，0 tags；全部 11 个历史分叉精确递归树完整，无截断。更晚 #35–#37 候选不能自动算作 main 已具备。
## 关键发现
1. **Main 正在红灯，不能以已合并代替发布门禁。** [Actions 50592578691](https://github.com/alanyangsheng88b/Alan-Video-Lab/actions/runs/50592578691) 450 unit pass / 4 skips，剩余浏览器组 319 pass / 4 skipped / 3 fail；单独电影用例 1 pass。Sculta 公共夹具 50592578686、Offline Mandarin science film、OpenSpec 任务成功。合法失败均不能改旧断言后直接结案。
2. **ACT-01 / CI-WIDE 确认测试范围内退化。** [`tests/motion-library.spec.ts:74,125`](https://github.com/alanyangsheng88b/Alan-Video-Lab/blob/2af298bfd828a5a7ee3f55d35ef77d7d4d96bded/tests/motion-library.spec.ts#L74) 1672px Chromium 挥手卡片实像素 30s 内 0 变化，门槛 >12；同一 CI 中 WebKit 1672px（17.3s）及 Chromium/WebKit 390px 通过。先在完全匹配的宽屏 Chromium 渲染路径重现，分清主预览资源竞争与动图任务调度；不得泛化为 Mac/iPhone 也失败。
3. **CHAR-FALLBACK / ASSET-14 对应两引擎断言与现行为不一致。** [`tests/character-local-review.spec.ts:92`](https://github.com/alanyangsheng88b/Alan-Video-Lab/blob/2af298bfd828a5a7ee3f55d35ef77d7d4d96bded/tests/character-local-review.spec.ts#L92) 角色锁定成功进入 blocked，字符串期望“它不是原版”但实际“未用其他模型替代”；测试在主动替换前停止。这里不认定偷偷替换或真实权限失效。核对独立 [#35](https://github.com/alanyangsheng88b/Alan-Video-Lab/pull/35) 的语义修复与成功 CI，仍须真实本人账户、三档原件、保存重开按主 SHA 测试。
4. **历史分支功能未纳入 ≠ main 回归。** [V5.1 unified-v51](https://github.com/alanyangsheng88b/Alan-Video-Lab/blob/b2cbc965109ac4e48c0293225ec89a1b95494a0c/apps/alan-character-studio/unified-v51.mjs#L12) 独立角色工作台更统一流程与本地 PLY 入口、[V5.3 native dock](https://github.com/alanyangsheng88b/Alan-Video-Lab/blob/1faa7b3bf3458cf30ba65f16c206ecc6363ef10c/apps/alan-character-studio/native-gaussian-v53.mjs#L16) 内嵌原生 3DGS dock、文件实际渲染回执和专门测试均在历史分叉，main 无对应文件；main 有自身 Gaussian 引擎/渲染/绑定，故不应说无高斯。V5.2 研究、单图 CPU 试验及 V11.3 重建实验不能直接算成熟生产承诺。
5. **旧 Alpha15 CLI 独立能力未纳入。** [a26b852 本地 private-film](https://github.com/alanyangsheng88b/Alan-Video-Lab/blob/a26b852b8d2d2684309297343e9c45ce861fca83/server/private-film.mjs) 支持 16:9@30 且仅 scene/text 角色工程，持久逐帧校验/断点重跑，独立 Python 合成剧场音床；这些文件与测试 main 无。main 有 `scripts/compose-unified-private-film.mjs`、private sample 包装、浏览器导出和本地逐帧接口，不是无导出，但不能凭文件推定保留旧 CLI 的断点恢复能力；先核实作者实际使用路径和本地产物。
6. **数字资产存储与真实部署另审。** 代表性代码文件存在或历史 fixture passes 不等于 owner-only 产物当前可加载；不要上传私有原件。ESP32 新 main 基线候选 #37 与旧 #36 区分，二者不算 main。
## 历史分叉 11 组：结构相似不是产品验收
下表代码范围 src/server/tests/apps/packages/examples/docs/openspec；历史路径差异用于筛选，不当作修复数量。
|分支|SHA|历史独有路径|同 blob|同路径不同 blob|判断|
|---|---|---:|---:|---:|---|
|feature/alan-v5.1-unified-human|[`b2cbc965`](https://github.com/alanyangsheng88b/Alan-Video-Lab/tree/b2cbc965109ac4e48c0293225ec89a1b95494a0c)|11|1013|69|V5.1 独立入口/流程源码只有分叉；main 基础角色工作台另存|
|feature/alan-v5.2-reconstruction-research|[`cbdddd90`](https://github.com/alanyangsheng88b/Alan-Video-Lab/tree/cbdddd9081329629f91c7c3e12abb9816f8dc329)|11|1013|69|V5.1 入口延续 + 重建研究记录，不能当生产能力|
|feature/alan-v5-dynamic-gaussian-human|[`e077f57d`](https://github.com/alanyangsheng88b/Alan-Video-Lab/tree/e077f57daab3cd47aa9052b1a1b429d0f1a75355)|0|1014|68|底层高斯源码路径仍在，无新增独有候选路径；模型真实动态绑定质量另验|
|feature/alan-v5.3-single-image-cpu-proof|[`09219dd7`](https://github.com/alanyangsheng88b/Alan-Video-Lab/tree/09219dd7efa0e0482c37879cc9acbf49de18d0e0)|1|48|35|CPU 单图实验；与产品回退分开|
|feature/alpha15-film-render|[`a26b852b`](https://github.com/alanyangsheng88b/Alan-Video-Lab/tree/a26b852b8d2d2684309297343e9c45ce861fca83)|10|163|38|旧 CLI 局部成熟且代码专属，workflows/等价性待复验|
|feature/alan-v5.3-native-gaussian|[`1faa7b3b`](https://github.com/alanyangsheng88b/Alan-Video-Lab/tree/1faa7b3bf3458cf30ba65f16c206ecc6363ef10c)|35|1013|69|原生 3DGS 视口、生成与对应关系分叉专属；LAB-01|
|feature/alpha17-edit-commands|[`f18af4c3`](https://github.com/alanyangsheng88b/Alan-Video-Lab/tree/f18af4c317aad094ab0feafa38666b87a1b8d686)|0|224|42|无独有候选路径；同文件变更须结合 timeline/editor 撤销|
|feature/alpha17-private-sample|[`27b10150`](https://github.com/alanyangsheng88b/Alan-Video-Lab/tree/27b101501a58c33e0ae2b63ca02648dbdae64331)|0|226|42|无独有候选路径；main 有 package/stage 的实现与测试|
|feature/alpha17-collaboration-ui|[`e5e3d2c4`](https://github.com/alanyangsheng88b/Alan-Video-Lab/tree/e5e3d2c4bcdf085a8cdbb384812f33e54dc7c0ee)|0|226|39|无独有候选路径；同文件变更须结合 review-marks 与实际交互|
|feature/video-lab-v2-alpha4-v113-geometry-lab|[`7ab97a37`](https://github.com/alanyangsheng88b/Alan-Video-Lab/tree/7ab97a37861affc1644dd7206c79b1d0603f3e98)|1|1172|63|私有原型、签名轮廓等实验与真实原件三档分开|
|feature/alpha17-review-acceptance|[`09c29fa4`](https://github.com/alanyangsheng88b/Alan-Video-Lab/tree/09c29fa4b717d81ce1be9140c878fd18f48609d0)|0|223|39|无独有候选路径；当前通过用例与原场景不能互代|

## 56 项注册表映射
未做产物完成推断。按历史登记的 spec 文件名关联上述精确 CI；统计是相关用例（含重复被多需求引用），不是该功能端到端通过。历史注册状态不能覆盖今天的事实。0 表示没有按原登记文件名联到本次 Playwright 输出，不等于能力缺失。

|ID|模块|能力|相关 CI 通过/失败/跳过|
|---|---|---|---|
|EDIT-01|M02|主剪辑台九行多轨、背景入口、整体两档密度|19/0/1|
|EDIT-02|M02|片段拖动、裁剪、分割、删除、吸附、播放头和撤销|16/0/0|
|EDIT-03|M02|右键区分片段、轨头和空白；手机片段更多|7/0/1|
|EDIT-04|M02|批注、审阅与 AI 提案|16/0/0|
|CHAR-01|M03|主剪辑台一步放大到人物工作台并编辑选中第二位|8/0/0|
|CHAR-02|M03|V11.3 低、中、高；表达、服装、骨骼、姿态、嘴型|6/0/0|
|CHAR-03|M03|独立人物模型导入与视频联动|1/0/0|
|SCRIPT-01|M01|文案、片尾本机分镜模板、逐句字幕|5/0/0|
|SCRIPT-02|M01|标题、公式和科学标注内容|12/0/0|
|MOT-01|M06|可编辑 MG、动态字体、UI Motion、科技 HUD 和关键帧|11/0/0|
|MOT-02|M06|旧历史动效 / 科学短片同工程落轨|2/0/0|
|SCENE-01|M07|背景图库及场景代理、布景与镜头|3/0/0|
|SCENE-02|M07|灯光、环境、3D 对象、材质|5/0/0|
|CAD-01|M08|科学 CAD、电子器件、RC 电路参数和科学标注|7/0/0|
|CAD-02|M08|STEP / GLB 以及口径与制造警示|0/0/0|
|VOICE-01|M04|逐句录音/导入、真实 PCM 波形、A/B、应用、回到对应片段|5/0/0|
|VOICE-02|M04|语速、停顿、音高、音量；保留旧音的显式同意|5/0/0|
|VOICE-03|M04|Alan 声音克隆、TTS、口型／身体／手势协同|0/0/0|
|RENDER-01|M02|四画幅、帧率、分辨率、浏览器 MP4 / WebM|83/0/0|
|RENDER-02|M02|网页无 AI、Mac Local、Dot Cloud 可选择；任务结果来源|2/0/0|
|TPL-01|M09|横竖科学模板与原生编辑样例|4/0/0|
|TPL-02|M09|30s 旧科学工程原生占位、授权样例|0/0/0|
|ASSET-01|M10|本机图像、视频、音频的导入和真实预览|15/0/0|
|ASSET-02|M10|左侧八类分类、双列、搜索过滤与真实卡片拖入|0/0/0|
|ASSET-03|M10|保存 JSON 后按内容指纹重新链接素材|2/0/0|
|ACT-01|M05|动作卡真首帧、试听试看、应用角色和场景组合|7/1/0|
|ACT-02|M05|步态四机位、角色动作、迁移与服装|0/0/0|
|ACT-03|M05|上传参考视频、具体时间看片；捕捉准备度|0/0/0|
|PROJ-01|M12|首页 → 工程概览 → Studio；七步新手、回退和保存|20/0/0|
|PROJ-02|M12|独立工作台共享同一工程，保存重开与历史|11/0/0|
|PROJ-03|M12|版本溯源、系统偏好和工程设置分开|18/0/0|
|LAB-01|LAB|真实高斯文件、本机研究台（非主线功能）|0/0/0|
|CHAR-12|M03|高精度 Alan 的 12 种原生表情|0/0/0|
|CHAR-65|M03|三个档位、65 骨骼与独立能力检测|0/0/0|
|CHAR-FALLBACK|M03|公开代理低能力及诚实标识|0/0/0|
|CHAR-ACTION|M03|姿势、动作、衣服、手势、真缩略图和实时预览|0/0/0|
|CAPTURE-13|M05|不是只上传回放：视频捕捉并复刻姿势|0/0/0|
|HELP-01|M11|新手引导及从专业工作台回到教程|0/0/0|
|LEGACY-01|M12|历史工程、独立三维／音乐／导出以及真实剪辑入口|0/0/0|
|GOV-01|GOV|唯一规格、功能注册和需求追踪|0/0/0|
|GOV-02|GOV|执行循环、可恢复检查点、持续检查|0/0/0|
|GOV-03|GOV|不可替代的发布门禁与 Alan 最终验收|0/0/0|
|VIS-01|M02|Claude 主剪辑台按区域及组件验收|0/0/0|
|VIS-02|GOV|未设计专台先补 SVG/HTML 再实现|0/0/0|
|AUDIT-01|GOV|冻结并核查所有分支、PR、预览、模型和文档|0/0/0|
|DEVICE-01|GOV|实体 Mac、Windows、iPhone 验收（非模拟）|0/0/0|
|CI-GAN|M02|30 秒真实 GaN H.264 导出|0/0/0|
|CI-WIDE|M05|1672px 宽屏动作库渲染进度|0/0/0|
|ASSET-11|M10|资产身份与授权登记|0/0/0|
|ASSET-12|M10|获授权云归档与回读|0/0/0|
|ASSET-13|M10|生成成果持久化流程|0/0/0|
|ASSET-14|M03|人物工作台私有资产入口|0/0/0|
|ASSET-15|M03|完全不依赖 Mac 的原版交付|0/0/0|
|AUDIT-02|GOV|11 个历史并行分支逐能力核验|0/0/0|
|VIS-03|M02|Claude 剪辑工作台视觉交付|0/0/0|
|GOV-11|GOV|契约持续执行与不可缩减恢复|0/0/0|

下一步：冻结当前 main，按上述两类 CI 故障进行复现与基线对照；另补物理测试、真实 owner-only 私有预览、独立视觉和 11 历史分叉无专属文件的语义级追踪。本审计没有改代码、远端或生产。

## ACT-01 / CI-WIDE 独立复核
- CI 回放中卡片实际渲染：时间标记变化，同一区域两帧有 507 个明显不同像素，旧跨进程轮询恰好采到同一相位。没有证据说明挥手功能在该回放静止，也没有证明产品 FPS 提升。
- 修复只修改测试：在浏览器每次发布真实绘制帧后采同一 72×72 区域，保留 RGB 差 >32、变化 >12 像素及绝对 30 秒上限。精确 2af298b 构建在本地 Chromium 158 和 Playwright WebKit，1672px 与 390px 共 4/4 通过。
- 隔离反证：只冻结挥手卡片真实拷贝像素而保留帧计数，109 次绘制被拦截且计数到 110，断言仍以像素变化 0 正确失败。本地浏览器不代替候选的 GitHub 全量 CI 或真机。
