# Alan Video Lab 可选本机算力

默认偏好可选 Mac，但编辑器本身不需要 AI、这里的 Worker 或 Dot。没有运行 Worker 时，浏览器仍可手动改工程、预览和按原路径导出。本机服务 **不监听公网、局域网或回环 TCP**，网页不能直连，不能把一个导入的状态文件当作已连接。没有自动安装、常驻后台、远程命令、收费服务、联网任务或云端降级。不开放 arbitrary CLI、过滤器、文件路径、第三方账户或 URL。

## Mac / Linux 自己运行

需要 Node 22.18+（建议 Node 24），PATH 上的 FFmpeg/ffprobe（支持 libx264、AAC、testsrc2、sine）。Blender 版本只读探测，**不是** 已开放 Blender 调度。Worker 仅读取获授权 CLI 请求。终端窗关闭时服务停止；用 Control-C 正常退出，不安装 LaunchAgent 或系统服务。默认凭据和 socket 目录为本机私有 `~/.alan-compute`，可在两个终端显式设置同一 `ALAN_COMPUTE_HOME`（目录不能是软链接，必须由本人持有且权限为 0700，socket 完整路径不超过 100 字节）。令牌由程序生成并保存在 0600 文件；**不复制给网页、Dot、GitHub、URL 或日志**。每个目录一个操作者。

```sh
# 终端 A（前台）
node server/compute-local/cli.mjs serve

# 终端 B（在同一个源码目录运行）
node server/compute-local/cli.mjs capabilities
node server/compute-local/cli.mjs submit media-smoke landscape
node server/compute-local/cli.mjs status <上条返回的ID>
node server/compute-local/cli.mjs download <已完成ID> new-proof.mp4
node server/compute-local/cli.mjs forget <已等待或完成ID>
# 或取消尚未完成的任务
node server/compute-local/cli.mjs cancel <任务ID>
```

状态可由本人显式导出到本机 JSON（例如把 `capabilities` 的标准输出写到新文件），只记录平台/架构、有限软件版本和时间，不含路径、机器名、账号或授权。它最多代表五分钟内的一次探测；不是真机视觉验收、密码学签名、常在线证明或网页/云端操作授权。读取状态仅确认依赖能力；真正成片需提交并查看结果。依赖变更最多等待约一分钟重新探测。动效必须在与实际任务相同的隔离 ESM 子进程中加载 Canvas 和字体；仅父进程能看见的全局 NODE_PATH 模块不会标记为可用。

- **media-smoke**：精确一秒 640×360 或 360×640，30 帧，CPU FFmpeg 合成画面和 48 kHz 合成音，ffprobe 真解码检验 H.264/AAC 和实际帧数。不会打开项目、图像、麦克风或摄像头。
- **motion-render**（可选）：复用 [原生二维动效 Renderer](../motion-renderer/README.md)。仅接受已校验的 SceneIR v2 纯动效，最多 8 个纯动效片段、每片 6 层、总计 12 秒/360 帧、30 fps。需要其已安装 Canvas 和 CJK 字体；Mac 可按照其 README 配置字库。多人/3D/CAD/外置音频等工程不会被删轨导出，请留在浏览器或已有 [完整场景 CLI](../render.mjs)。`node server/compute-local/cli.mjs submit motion-render project.json` 仅通过本机 socket，不会上传。
- 完整场景、CAD、语音、照片转 3D 和云端执行不会由本 Worker 自动接管。若要把应用部署到自有域名，请将授权的云端 API 与本机适配分别设计；不要把这个 Unix socket 代理到公网。

## 边界与恢复

Socket 0600，Bearer + Unix 文件访问；禁止浏览器 Origin / Sec-Fetch-Site 请求，无 CORS。一次运行一个 CPU 作业，最多三个在途、六条含缓存状态；请求上限 520 KiB；运行 180 秒硬超时，进程组终止；输入和成片同保存在使用者专有目录，输入在作业结束时删除。结果不超过 96 MiB，十分钟过期，取消/失败不留输出，下载 SHA-256 再校验，不覆盖指定文件。缓存仅为这一次 Worker 会话，并按已验证的规范化作业复用，不自动重试。应用内工程不因任务失败而改变。程序无法承诺 OS 级 CPU、内存、磁盘配额；长期或多用户服务需独立排队隔离设计。

正常关闭会清理临时作业内容和 socket；意外断电或强制终止可能留下专有目录内的 socket/数据。无法确认原进程已停止时不要覆盖旧 socket，可选择新的 0700 私有目录启动独立会话并保留旧目录供本人检查。用完主动 `forget` 或正常关闭。

测试：`node --test tests/one-compute*.test.mjs`。Router、真实 FFmpeg、权限控制、缓存篡改和队列取消都独立检测。若需强制验证可选 Canvas/CJK 动效路径，先安装相关依赖，再设 `ALAN_REQUIRE_LOCAL_MOTION=1`。Unix socket 往返只在宿主允许监听时实测；需强制验证时设 `ALAN_REQUIRE_UNIX_TRANSPORT=1`，不允许用 controller 测试冒充 Mac socket 或在线验收。
