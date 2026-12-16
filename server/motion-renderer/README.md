# Alan Motion CPU · 命令行与受保护的任务 API

用于 **纯原生动效**（中英文字、产品 UI、RC、HUD，包括多图层、复合关键帧与合成提示音）。直接读取 [SceneIR](../../src/scene-ir.mjs)、[同一个时钟](../../src/core.ts) 与 [同一个 Canvas/PCM 求值器](../../src/alan-motion.mjs)，无网页、AI、插件或 Agent Core 运行依赖。不是 Three.js 的替代品。含 Alan 模型、外部音视频、普通字幕轨等工程会拒绝，而不是丢弃这些内容；请改用 [浏览器或完整场景 CLI](../../docs/native-motion.md)。

## Linux CPU / Apple Silicon

- Node 24（最低 22.18，需原生 TypeScript 类型擦除，服务端支持 POSIX/Linux 或 macOS），FFmpeg + ffprobe，需启用 libx264、AAC。Debian 可安装 ffmpeg、fonts-noto-cjk、fonts-dejavu-core。
- 默认加载 Debian Noto Sans CJK TTC 文件。Mac M1 请使用 arm64 Node 和 arm64 FFmpeg，在当前 shell 指定 **绝对路径** ALAN_CJK_REGULAR、ALAN_CJK_BOLD，指向有授权的 Noto Sans SC Regular 和 Bold OTF。不要将带授权限制的字体提交到仓库。不保证不同字体库、浏览器与 Skia 的字形栅格化完全一致。
- 在仓库根目录执行下列命令；根目录依赖供共用场景验证器使用。完整 UI 开发请保留 devDependencies，即去掉第一条的 --omit=dev。安装阶段需要公开 npm 仓库或暖缓存；运行时不需要联网，也不要求登录。

```sh
npm ci --omit=dev --ignore-scripts --no-audit --no-fund
npm ci --prefix server/motion-renderer --ignore-scripts --no-audit --no-fund
npm test --prefix server/motion-renderer
node server/motion-renderer/batch.mjs out/motion-proof
node server/motion-renderer/cli.mjs out/motion-proof/science-landscape.json out/motion-proof/new.mp4
```

批处理在新目录生成 8 份可重开工程、8 支 6 秒 MP4 和对应 F090 PNG，解码检查全部帧数、五个画面时间点、48 kHz 单声道 PCM 与参考信号的零时差相关性及文件 SHA-256，结果写入 verification.json。它不是人工审美或机型兼容性测试。请使用新的输出文件名；CLI 使用临时目录和同卷硬链接发布，绝不覆盖已有成片。终端 stderr 报帧进度，stdout 输出 JSON 收据（耗时为编码器自身计时，包含校验，不含独立复检与 Node 启动）。

**复现隔离实测**：在新的源代码副本中，先分别使用 npm ci --offline 恢复已缓存的两份依赖。然后在该副本根目录、全新 HOME 下运行：

```sh
env -i PATH="$PATH" HOME="$(mktemp -d)" LANG=C.UTF-8 \
  NODE_OPTIONS="--require=$PWD/server/motion-renderer/test/no-network.cjs" \
  node server/motion-renderer/batch.mjs out/fresh
```

此预加载脚本阻止 Node TCP/UDP、常用 DNS 及 fetch；不是 OS 防火墙。FFmpeg 仅接收 RGBA 管道及本地构造的 WAV。若需强隔离，请在预装依赖与字体的容器中另行禁用网络。首次安装不等于冷机离线可用。

## 数据边界与可编辑交付

接受单个 SceneIR v2，或编辑器导出的 motionProjectVersion 1（兼容旧项目未带此字段）完整工程：1–16 个 track 2 / scene / generated 原生动效片段，工程 30/60 fps，16:9、9:16、1:1、4:3；对应 1920×1080、1080×1920、1080²、1440×1080。片段内的横竖布局与外层画幅独立，按编辑器规则等比居中。起止、分割、偏移、淡入淡出、静音校验沿用原工程语义。无声图层的服务器文件含静音 AAC。512 KiB JSON、总时间 ≤60 秒、28,800 图层帧、960 图层秒的源合成预算；拒绝缺少可用动效轨道、外部文件或场景脚本。服务适合批量二维内容，不执行任意 JSX、HTML、远程地址或用户脚本。

## 可选服务：只在可信部署边界内启用

默认不启动。手动为每位操作者生成独立高熵 bearer（32–128 个 base64url 字符）。仅将其 **SHA-256 小写十六进制摘要** 逐行写入受保护的 ALAN_MOTION_DIGESTS 指定文件，禁止把明文、摘要文件、Cookie 写进源码、公开 JS、URL 或日志。调用方从安全凭据库取值。更换名单后重启；不提供账号注册，也不是公网多租户平台。

```sh
# 变量指向站点已有的安全配置，不要把密钥写在命令行。
export ALAN_MOTION_DIGESTS=/secure/alan-motion.digests
# 同源 HTTPS 代理时再设置，不含路径和尾斜杠。
export ALAN_MOTION_ORIGIN=https://your-private-host.example
node server/motion-renderer/server.mjs
```

监听 127.0.0.1:8794（端口 ALAN_MOTION_PORT 可改）。所有请求携带 Authorization: Bearer；无 Cookie 认证、无跨源放行。Origin 存在时必须与配置完全一致，跨站 Sec-Fetch-Site 请求拒绝。只允许平台的已鉴权后端或本机受信客户端提交任务；不要向匿名浏览器分发共用令牌。一个客户端对应一个权限域。

| 方法 | 路径 | 语义 |
|---|---|---|
| POST | /v1/motion/jobs | application/json，正文即工程或 SceneIR，202 等待、200 命中已校验缓存。重复在途请求返回同一任务 ID。 |
| GET | /v1/motion/jobs/{id} | status 为 queued、running、completed、failed；rendered/frames 为真实帧进度，进度到顶仍需等封装和校验完成。 |
| GET | /v1/motion/jobs/{id}/file | 仅 completed 返回 video/mp4，按收据 sha256 校验。 |
| DELETE | /v1/motion/jobs/{id} | 204；取消排队、终止本任务进程组，或删除缓存；随后返回 404。 |

401/403 凭据或来源不符；404 不存在或跨用户；409 未就绪或校验失败（缓存损坏会删除，随后可重提）；413/415/422 为体积、编码或项目能力不符；429 达到上限。失败后可手动重提，不做无限自动重试。没有服务时编辑器仍走本地导出，无静默上传。

单进程 FIFO，一次只编码一件，每个账户同时最多 2 件在途，全局在途最多 5 件、含缓存最多 12 件；240 秒运行硬超时（不计排队），额外 CLI 自取消、FFmpeg 2 视频线程、节点 JS 堆 256 MiB、每个结果 ≤96 MiB。原稿只在执行期间保留；成片及失败状态在本进程最多可读 15 分钟，后台清理有最多 30 秒延迟。缓存键来自规范化画面和音频状态，按操作者隔离，每次命中和下载均复核文件摘要。状态与缓存不是永久存储；请在到期前下载。进程正常退出清除队列和工作目录；异常断电的残留依赖隔离临时卷回收。正式环境仍须 TLS、限流、容器总内存/磁盘限制、访问审计脱敏、密钥轮换、运行时出站策略与故障清理。

可选 [Compose](compose.yaml) + [Dockerfile](Dockerfile) 以仓库根目录为构建上下文，只将服务端口映射到宿主机回环。摘要文件需容器 node 用户可读。部署前检查镜像、固定受审摘要、验证 FFmpeg 构建与适用许可，参考 [第三方说明](../../THIRD_PARTY.md)。[Nginx 示例](nginx-location.conf) 仅供现有 HTTPS 服务内部接入；先在隔离环境实测，未经批准不要覆盖正式站或 DNS。Docker/代理配置本身不是部署或公网验收证据。
