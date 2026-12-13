# 电影级渲染：把引擎变化与新布景分开验收

只在授权的本地目录运行。禁止提交、上传或公开检查目录、私有素材、带人物的截帧、整个示例工程、Playwright trace 或带有本机路径的日志。新脚本只发起被 Playwright 拦截的本地静态读取，不使用预览站登录、外部接口或部署密钥；**本地包通过并不代表线上可访问**。

## 1. 历史兼容

用同一公开角色、相机、网格、剖切与关键帧比较 Physics Cinema `2aac281b249bf433d27eec37ecfd9375711f0f8d`、Hybrid `5f9a0e86e31353a3751cbeae6196276d6f89953e` 和本次构建。三个受信源码目录均先安装依赖、构建；可用 `GITHUB_SHA=$(git rev-parse HEAD) npm run build` 记录各自的干净检出版本。Alpha 11 无构建元数据，另行记录其 Git 版本。

```sh
npx playwright install chromium
node tests/hybrid-visual.probe.mjs --history "$ALPHA11" --reference "$HYBRID" --candidate . --out "$PRIVATE/history"
```

脚本中的 `cad` 表示传入的参考目录，本轮是 Hybrid 的未指定视图，并非 [上次的 CAD Pro](hybrid-history.md)。`historic` 只去掉旧版不能解释的 Sculta 元数据。另验工程、Three.js、融合三种候选画面。Alpha 11 原始眼部驱动无法读取新版 V8 的眼部节点；本轮没有禁用凝视去凑成绩，而是用当年公开的 65 骨骼资产比较各历史版本，V8 另测。

## 2. 私有 MOSFET 讲解片：控制变量

用授权素材及相应版本的 `server/stage-private-sample.mjs --owner-only` 分别准备旧、新独立暂存目录。旧片是 Hybrid 的五镜头、30 秒、30 fps 可编辑工程；新片用新版本 `server/build-cinema-pro-lesson.mjs` 以旧片为输入。两者使用同一 V8、普通话旁白和配乐。测试拒绝不匹配的散列、不完整的资产、变动的 CAD 网格或语音时间线。不要拿静态公共构建或旧 GaN 工程代替。

```sh
node tests/cinematic-comparison.probe.mjs --before "$HYBRID_STAGED" --after "$PRO_STAGED" --out "$PRIVATE/compare"
```

- 只测下述逐帧渲染时加 `--renderOnly`；只测新包前端时去掉 `--before` 及其值并加 `--uiOnly`。每次使用不在代码库中的全新输出目录。可用 `SAMPLE_CHROMIUM` 指定可信的 Chromium 路径。
- `hybrid` 与 `sameInput` 两组使用**完全相同的旧工程**。通过正式逐帧入口 `__alanRender`，将逐帧模式的默认模型请求定向到已校验 V8。第三组 `authored` 使用新工程，评估实验室、镜头和材质等编排的额外影响。不要将第三组的差异全部归功于引擎。
- 同一浏览器顺序测 F0、54、232、451、592、772，1280×720。检查首帧姿态、第二镜的裸片露出、拆解、引脚指向和回装。用原场景的相邻 RGB 亮度梯度和高光比例排查空帧或异常，不把边缘数量当作艺术评分。时间含序列化、PNG 回读和首次 shader 编译，不能换算为交互帧率或硬件 GPU 性能。
- 前端从正常入口启动，**不替换模型请求**。独立 Chromium 上下文：1672×941 桌面、390×844 触屏模拟。检查 17 个片段、V8 模型实际识别的 25 个 ARKit 通道与 6 个口型、F446 第五口型权重、画质和实际渲染统计。四档均读取真实画布，校验不同结果、阴影贴图及景深采样数；恢复自动模式后工程版本不得变化。桌面切换实验室到摄影棚，再撤销，核对完整 Scene IR。WebGPU 仅验证探测状态，实际后端必须为 WebGL2。
- 另运行 `tests/private-sample.integration.mjs "$PRIVATE_GAN_STAGED" V8 25`，使用新版构建重新装配**原来的 GaN 五镜头工程及其原声**，沿用原测试中七条被驱动曲线、F451 时的第六口型、两轨音频峰值、存档隔离、改字幕与损坏恢复的全部断言。不要用 MOSFET 的不同片段 ID 和语音时序冒充 GaN 测试。

这些检查不是实体 Mac、iPhone 或 iPad 验收，也不声称 52/52 表情、音画同步逐采样无误、实时 GPU 帧率或生产环境已发布。
