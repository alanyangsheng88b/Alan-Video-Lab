# 可选 Linux/Mac 纯本地 portable MP4（候选）

原有 scene/text、单轨 WAV 以及 PNG 命令保持不变。新命令必须显式给出 manifest；不自动接管正常编辑器导出、远程算力或系统任务。

    npm run render:local -- input.json new.mp4 720 mp4 --portable-manifest pins.json

manifest 须由操作者显式制作：
- schema = alan.local-portable-render.v1
- projectSha256 = 原便携工程 JSON 实际字节 SHA-256，非文件名/序列化后的哈希。
- videoAudioPolicy = explicit-match-browser-visual-video-silence-v1，**必须明确同意现有浏览器的视频原声排除语义；不支持包含视频原声的渲染**。保留工程中的原 gain，仅对本次绘制描述生成有回执的归一化副本。原工程始终不覆盖。
- exporterSourceSha256 = 0525ab5e9e606362bf46337319c4d3277982d369caccab0ae26fc3def13d0d84（本次已核对的 src/export.js）。源逻辑变化即拒绝，需要重新验证。
- media = [{ "key": "...", "file": "/absolute/canonical/source" }]，严格对应所有未静音且实际使用的媒体。工程自身必须已包含实际媒体 SHA-256、长度和类型。路径由操作者明确选择，不从工程和名称推断，不支持 URL 或链接。
- buildRoot = 操作者明确选择的本地 Vite 构建目录，完整绝对规范路径。
- buildFiles = [{ "path": "index.html", "bytes": 345, "sha256": "..." }, ...]，以实际文件长度和 SHA-256 固定所需 HTML/JS/CSS、可选字体和允许的静态元数据。仅允许到该目录的批准文件；目录 traversal、未 pin 模型、外部资源均拒绝。此机制校对实际内容，不替代 Git 源码、构建环境的权威链或数字签名。

当前局部限制：720p、最长 12 秒/360 帧、项目原有的 30 或 60 fps；场景自包含网格/几何、普通文本、仅作为画面的 WebM（显式排除原视频声音）、独立 WAV/MP3 音轨。没有原视频声轨、主人物或电子器件外部模型、动效音轨、远程 URL、图片、额外播放器或任意 Shell 执行。声音的本地混合若削波会拒绝而非不可见地限幅。若当前需要这些功能，继续使用原工作台，不能称为本地渲染能力。

实际阶段：先校验工程、manifest、静态构建和媒体；媒体用受限解码器与明确的 SHA；本地 loopback-only 浏览器只通过已存在的 native frame API 和不含路径且一次性的媒体 ticket 读取已验证的 WebM。FFmpeg 编码生成经过流、帧计数、完整解码和 SHA 验证的 H.264/AAC MP4（无音轨时无 AAC）。临时结果只在目标目录内独立的私有临时目录产生，完成后以同文件系统硬链接原子发布且拒绝覆盖。失败或取消不发布目标文件；检查临时目录清理。CLI stdout 的 PORTABLE_RENDER_RECEIPT 是本次实际执行证据，包括源/描述/构建/媒体/各帧和输出 SHA，非生产身份、签名或跨主机保证。浏览器与不同编码器的容器时长和样本 padding 允许有不同，但需要验证用户内容和帧时序一致性。

本地运行需已有 Node、Chromium/Playwright、FFmpeg/ffprobe（libx264/AAC）；没有自动安装。默认执行时间上限 240s；可选 ALAN_RENDER_CHROMIUM 指向已授权本地 Chromium。独立候选，不修改系统已有服务。
