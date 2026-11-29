# 大A科普视频工作室 · ALAN Video Lab

V1.1 alpha.1（开发预览）：真实可编辑的科学动画工作台。Apache-2.0。尚非完整 V1.0 验收版本。

## 本地启动
Node 22；运行 npm install、npm run dev。npm run typecheck / test / build；npx playwright install chromium；npm run e2e。
Cloudflare Pages：连接本仓库，构建 npm run build，输出 dist，预览分支 feature/video-lab-v1.0，Node 22。

## 功能与限制
- 四种 Three.js 原创示意（MOSFET、RC、电感、Buck），主时间轴确定性 seek，中文标注，场景参数。
- 本地视频/图片/音频导入，七轨、同轨拖移、数字裁剪与偏移、分割、复制、删除、静音、锁定、撤销重做（片段/画幅）。
- IndexedDB 保存素材 Blob 与工程；JSON 不携带媒体，尚无自动重新链接。
- MP4 路径：Mediabunny / WebCodecs H.264 30fps，最高 1080p，60秒上限；独立音轨 AAC 混合；不含实拍视频内嵌原声；需要兼容浏览器。实际编码及播放尚需验收。
- 模板模式不是 AI。可选本机 OpenAI-compatible provider，生成受限 JSON 参数而非任意 JS，暂不支持自由场景代码生成。Three.js 源码只读。没有执行不可信脚本。
- HyperFrames、GSAP 完整导入导出、独立本地逐帧渲染服务、复杂关键帧、波形、转场、真实电路求解尚未实现。轨道占位不等同功能。
- 科学示意并非器件仿真：MOSFET 阈值及电荷是简化，RC 默认 R=1kΩ、C=2mF；电感和 Buck 是定性示意，不提供定量物理结果。
- 未包含用户界面设计图附件，使用原创深色三栏工作台。

## 本机 AI
在 Mac 终端配置环境变量 AI_API_KEY、AI_MODEL（可选）、AI_ENDPOINT（可选兼容 chat completions endpoint），运行 npm run ai:local。服务仅监听 127.0.0.1:8787，默认允许本地开发和正式 Pages 域；分支预览可通过 ALLOWED_ORIGINS 指定准确 origin。浏览器若阻止公开 HTTPS 访问本地 HTTP，则使用本地 Vite 页面。不要把密钥写入仓库、前端或日志。真实 Provider 尚待用户密钥及验证。原生 Claude/Gemini 适配待实现。

## 参考项目
见 THIRD_PARTY.md。没有直接拷贝参考项目源码或品牌素材。许可证保留原仓库 Apache-2.0。

## Mac 高质量渲染（待集成）
HyperFrames CLI 需要 Node、Chromium、FFmpeg；后续适配统一工程数据。官方文档 https://hyperframes.heygen.com/ 。现阶段不得将本工程 JSON 当作 HyperFrames 工程直接渲染。

## Alpha 2
- RC 充放电可调 R/C，MOSFET 阈值/VDS 与理想平方律电流示意，电感电流与储能计算，Buck PWM 独立占空比和理想 CCM 输出。非器件级仿真；Buck 仍不求解纹波、电感电流，磁场为示意。
- 字幕独立轨、拖动边缘裁剪、帧级吸附、视觉淡入淡出、三种场景风格、镜头缩放、空闲预览减少 GPU 渲染；导出 720P/1080P 可选。
- CI 新增 MP4 容器测试；如果无 H.264 编码器则明确跳过，不能计为导出成功。需在真实浏览器播放验证。音频及视频原声限制仍存在。

## V1.1 Alpha 1 — 自由科学场景（开发中）
本机 Provider 生成自由 Scene IR，而不局限于四模板；浏览器使用固定 Three.js 编译运行时，支持独立对象、几何体、材质、相机、关键帧、科学字幕和采样波形。AI 不执行任意 JS、网络或文件访问。对象属性和完整 IR 可编辑，生成模块可复制；不是任意 JavaScript 编辑器。科学审查仅为模型自报假设，须人工核查；曲线插值不是物理仿真。

本机启动：Node 22，npm install，npm run dev。另开终端配置 AI_PROVIDER（openai / compatible / claude / gemini / ollama）、AI_MODEL、AI_API_KEY（Ollama 除外）及可选 AI_ENDPOINT，再运行 npm run ai:local。模型名以账户实际可用模型为准。优先使用本地 Vite 页面；Pages 预览需要 ALLOWED_ORIGINS 精确指定 origin，浏览器可能限制本地访问。配置状态检查不等于模型调用成功。真实模型测试需用户本机密钥；Mock Playwright 测试不计为真实模型验证。

尚未完成：官方 HyperFrames 运行时、GSAP、完整对象层级/操控器、真实 AI 多阶段分镜与自动修复、完整专业时间轴、Mac 逐帧服务和移动实机验收。旧版说明中的四模板限制仅适用于 V1.0。保留原始模板和 MP4 路径。

## V1.1 Alpha 2
对象位置/旋转/缩放/透明度、相机位置/目标可通过关键帧面板写入和删除。Provider 对无效 JSON/IR 最多重试一次，不重试 HTTP、权限或网络错误。MP4 浏览器回归增加视频实际解码和播放验证。未配置真实模型时仍需本机密钥与真实场景验收。自动修复仅限结构错误，不保证科学正确性。

## V1.1 Alpha 3
新增内置原创 4 位 SAR ADC 示例，非实时 AI 生成。支持对象动态引导线（可编辑 labels），理想输入 0.700 Vref 转换为 1011。每条波形独立归一化；非晶体管级仿真。

### Mac 本地逐帧渲染 CLI（有限功能）
安装 Node 22、Chromium 及 FFmpeg：
```sh
npm install
npx playwright install chromium
brew install ffmpeg
npm run build
npm run render:local -- project.json output.mp4 1080 mp4
npm run render:local -- project.json png-frames 2160 png
```
JSON 从工作台导出。仅支持场景与文字，不支持外部视频、图片、音频（显式拒绝），最长 60 秒、30 FPS、720P / 1080P / 4K（根据画幅调整）。临时 PNG 目录自动清理，Ctrl+C 取消；MP4 不覆盖已有输出文件。Vite 预览仅监听 127.0.0.1:4175，Chromium 阻止外部请求。不是完整渲染队列服务或 HyperFrames 适配。Linux CI smoke 与 Mac 实机验收区分。
