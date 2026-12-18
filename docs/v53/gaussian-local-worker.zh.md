# V5.3 单图高斯：同源本机网关（候选，默认关闭）

这段代码连接网页与**已安装、已核验的真实推理进程**，不包含模型、权重或替代生成算法。本轮的回归小程序仅验证 HTTP、进程、签名和清理，**不证明 TripoSplat 或 TRELLIS-v1 可用，也不验证人像、360°、动画、生成速度、画质或授权**。未安装并实际验证的模型不给上传按钮返回可用状态。没有内置模板、样本 PLY、SHARP、网格采样或付费外部 API 作为生成回退。

## 本机安装与运行

仅限 Python 3.9+，支持 macOS/Linux。将最新独立的 V5.3 **构建产物**放在专用目录，它应包含 `index.html` 及其静态依赖；不允许把 Git 仓库、用户目录、资产私库或源码目录放到这个路径。没有 provider 配置也能启动，用于验证前端准确报告不可用。

```sh
python3 tools/character-studio/gaussian_local_worker.py \
  --port 8768 --static-dir /absolute/path/to/isolated-v53-dist
```

同一浏览器打开 `http://127.0.0.1:8768/`。不要用 `file://` 或把公开网页指向此本机端口来绕过同源规则。可选 `--temp-root /absolute/path` 要求本机专用 0700 目录，优先使用内存盘；不开新端口、SSH、外部代理或上传服务。

### 安装真实后端后的启用步骤

1. 核对**精确提交**、模型代码、权重、各依赖的许可与使用范围。不要只看软件代码仓库里的 License。核对实际调用路径无 SHARP、模板、采样、第三方上传及意外联网。
2. 操作员在同一环境用两张**获授权且不同**的输入运行本地适配器，检查输出可读、资产和输入明确关联、不同内容不会返回同一预制结果。记录设备、模型版本和结果；不通过就保持关闭。设置许可/运行证明字段是操作员的核验声明，不是网关自动测出来的许可证或画质。
3. 写本机专用清单，保持在构建目录和 Git 之外；下方占位全部要替换，**不要照抄启用**。用 `sha256sum`（Linux）或 `shasum -a 256`（macOS）取得每个确切文件的 SHA-256。固定 venv 的绝对 Python 启动器路径，适配器入口、权重、必要的辅助代码/仓库验证清单可加入 `dependencies` 文件列表。请将环境与依赖固定为只读部署包；网关不对整个 Python 环境统一做源码证明。

```json
{
  "schema": 1,
  "engine": "triposplat",
  "backend": "mac",
  "sourceAxis": "y+",
  "upstreamRevision": "<verified immutable revision>",
  "licenseEvidence": "https://<official exact license or operator approval record>",
  "operatorVerifiedRealInference": false,
  "operatorApprovedUse": false,
  "python": {"path": "/absolute/venv/bin/python", "sha256": "<exact sha256>"},
  "runner": {"path": "/absolute/run_real_engine.py", "sha256": "<exact sha256>"},
  "weights": [{"path": "/absolute/known.checkpoint", "sha256": "<exact sha256>"}],
  "dependencies": []
}
```

`engine` 只接受 `triposplat` 或 `trellis-v1`，`backend` 只接受 `mac` 或 `cloud`；`sourceAxis` 必须根据实际输出核实（`y+`、`y-`、`z+`、`z-`）。两个布尔声明均真、清单哈希及文件哈希全部通过才启用。清单路径和哈希分别设置到 `ALAN_GAUSSIAN_PROVIDER_MANIFEST` 和 `ALAN_GAUSSIAN_PROVIDER_SHA256`；弱权限启动，用本机密钥管理；配置变化后重启并复核。初始化完整验证 SHA-256，随后每次查询/运行检查文件是否替换；文件变化即关闭，防止静默改用另一引擎。

真实适配器必须支持：

```text
/absolute/venv/bin/python /absolute/run_real_engine.py \
    --input /private/temp/input.png --output /private/temp/output.ply \
    --weight /absolute/model.weights [--weight /absolute/other.weights ...]
```

输入是用户原始文件的私有临时副本，适配器必须使用完整的标准解码、检查输入像素和异常文件，不得只凭容器头推理，也不得伪造输出。输出为 3DGS 标准二进制 little-endian PLY，单顶点元素、float32 序列，具 `x/y/z`、RGB DC SH、opacity、log scale、scalar-first quaternion，以及可选完整 SH 阶。未退出成功、空数据、不完整、非有限、非法协方差及文件伪装不会作为模型返回。

## 网页协议

- `GET /api/gaussian/v1/capability`：`{engine,available,reason,backend,limits:{bytes,resultBytes,timeoutSeconds,pixels}}`。不可用返回 HTTP 200 + `available:false`、`backend:"none"`，与协议端点不存在的情况区分。
- `POST /api/gaussian/v1/generate`：`Content-Type:image/png` 或 `image/jpeg`；浏览器产生精确同源 `Origin`；请求有唯一 `Content-Length`，不接受 chunked、压缩、ZIP 或 multipart。
- 成功返回 200、`application/octet-stream`、`Content-Length`、`X-Alan-Gaussian-Engine`、`X-Alan-Input-SHA256`、`X-Alan-Asset-SHA256`、`X-Alan-Source-Axis`。摘要让客户端核对数据传输与当前输入关联，**不是独立模型签名或人物质量证明**。API 响应 `Cache-Control:no-store`，无开放 CORS。
- 主 API 拒绝不匹配的 `Host`、`Origin` 或跨站 Fetch Metadata。403 同源/授权不符；413 文件或像素超限；429 一次只处理一张，同时间不排队；502 模型/输出错误；503 未配置、文件变更或正在关闭；504 超时。响应错误只含稳定错误代码和简短中文说明，不回传路径、堆栈或模型日志。
- 默认输入 12 MiB、20,000,000 像素且任一边不超过 8192；输出 64 MiB。模型进程默认超时 180 秒，可通过 `ALAN_GAUSSIAN_TIMEOUT_SECONDS` 改为 1–600 秒。限制单文件尺寸、关 core dump、超时杀进程组；模型的实际内存、CPU/GPU 配额仍由真实部署的 OS 或容器负责。客户端点击取消只停止等待，不保证断开即停进程；进程有独立硬超时。
- 输入/输出仅在请求完成、失败或正常停止前存在专用临时目录；服务不留请求/模型日志，子进程 stdout/stderr 丢弃。断电、SIGKILL 不保证清理，建议 tmpfs 或专用启动清理策略。离线环境变量不是网络沙箱，只有环境确实禁止公网出站并审核了适配器，才可声称不上传。操作员需保证只有已授权用户的照片进入本机路径，且只部署已核验模型。

## 私有 HTTPS（默认不启用，尚未部署验收）

网关仍**只绑定 127.0.0.1**。若用户明确批准，且主机已有独立私有 HTTPS 认证，设置 `ALAN_GAUSSIAN_ORIGIN=https://exact-private-host`、`ALAN_GAUSSIAN_PROXY_SECRET`（独立随机 64 个十六进制数字），加 `--private-auth-proxy` 启动。在代理中每条路由都先认证，再删除/覆盖客户端自带的 `X-Alan-Private-Proxy`，由代理注入只在服务器保存的相同值；同时保留原始精确 Host 和 Origin，不信任 X-Forwarded-Host。不得把秘密注入 HTML、浏览器、日志或 GitHub。代理强制请求和连接大小/超时上限；反代不缓存、不重试 POST、不保存请求/响应到持久盘，保持公网出站与本机管理隔离。上线前分别测试未认证拒绝、已认证通过、伪造同源/代理头拒绝、断线后的临时文件与费用。高强度多用户访问不是这个 stdlib 网关的部署目标。

## 回归

```sh
python3 -m unittest discover -s tools/character-studio -p 'test_gaussian_local_worker.py' -v
```

以真实 loopback HTTP 请求和独立子进程、测试专用假权重和单顶点载荷验证协议、正误回执、跨站、限额、超时、单任务、文件替换、输出拒绝、专用代理身份门和静态路径。不得把这些测试贴成“模型已生成”。

### TRELLIS v1 / Apple Silicon 候选

`tools/character-studio/gaussian-provider/` 包含素材分割、固定模型权重来源与哈希、直接二进制 PLY 导出和禁用状态清单生成。根据该目录说明准备，并独立审查真正执行的运行环境。浏览器合同模拟与真实浏览器推理用不同命令：
```sh
node tools/character-studio/v53-native/qa-single-gaussian.mjs --contract
node tools/character-studio/v53-native/qa-single-gaussian.mjs --real \
  http://127.0.0.1:8768 /private/portrait.png /private/body.jpg /private/original-character.jpg
```
对真实运行，保留每个新图片原始 SHA、返回 PLY 的 SHA、生成与绘制用时、点数、真实视口帧和人像观察。不同入图返回完全相同资产会使自动验收失败。只有已核验输入的数据才成为证据。
