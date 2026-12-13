# 隔离的 Sculta 建模服务

给本机脚本、受控的云端作业和授权代理使用。浏览器不需要运行本地服务，托管版也不需要用户的 Mac 开机。这里使用 npm 发行版的独立 CLI（Node + WASM），不是原生 Rust 二进制，也不是自动接管 Mac 的 MCP 连接。依赖和锁文件只在此目录，禁止把引擎复制到 Vite 的 public 或 dist。版本、许可证、上游 MCP 接口和 GitHub 作业见[发行审计](../../docs/sculta-release-audit.md)。

## 一次生成（macOS / Linux）

从包含模型编译器和服务端代码的**仓库根目录**执行。建议 Node 24。安装时从 npm 获取锁定包，运行时不调用 npx、不下载资源。

```sh
npm ci --prefix server/sculta --ignore-scripts --no-audit --no-fund
node server/sculta/node_modules/sculta-3d/bin/sculta.mjs --version
printf '%s\n' '{"template":"flange","parameters":{}}' \
  | node server/sculta/cli.mjs generate --out ./flange-build
printf '%s\n' '{"template":"mosfet","parameters":{"leadLength":15}}' \
  | node server/sculta/cli.mjs generate --out ./mosfet-build
```

输出目录必须不存在，父目录须已存在；重复运行请换目录。只将可信操作员指定的目录放在命令行。一次命令从 stdin 读取一个 JSON 对象，成功后 stdout 输出每种格式的 SHA-256，失败则以非零状态退出。模板和单位均固定；参数必须为 [catalog](../../src/sculta-model.mjs) 中规定范围的有限毫米数，最多三位小数。空参数对象采用默认值。请求中不接受路径、网址、脚本、命令、环境变量或额外字段。

| 文件 | 用途 |
| --- | --- |
| model.sculta | 由受控参数重新生成的可复现源代码 |
| model.glb | Y 向上，米制，有名称的原生场景，按节点而非网格识别零件 |
| model.step | AP214，毫米，Z 向上；单零件经 OCCT 回读时产品名可能为 sculta_part |
| model.stl | 二进制三角网格，Z 向上，数值按毫米解释，STL 不记录单位或零件 ID |
| preview.png / blueprint.svg | 384 像素四视图和正投影图；SVG 只作文件下载，不插入网页 DOM |
| result.json | 与 HTTP 成功响应相同，含版本、模型、源代码及五种格式的名称、MIME、字节数、SHA-256 和原始字节的 Base64 |

默认法兰为 40 × 20 × 4 mm，五个通孔；其 GLB 包围盒按 X/Y/Z 为 0.040 / 0.004 / 0.020 m。六零件 TO-220 风格模型为教学示意，不是厂家机械图，不能据此确定引脚定义、制造公差、器件性能或安全间距。

## 自由实体和电子元件

同一生成命令也可从仓库内置的参数函数生成自由实体。下面是两孔拉伸板与旋转轴套（含中心孔）的真实建模示例：

```sh
node --input-type=module -e "import {exampleRecipe} from './src/sculta-recipe.mjs'; console.log(JSON.stringify({template:'recipe',parameters:exampleRecipe()}))" \
  | node server/sculta/cli.mjs generate --out ./recipe-build
```

只接受结构化尺寸，不执行传入的脚本。通用配方为 `{template:"recipe",parameters:{version:1,unit:"mm",solids:[…]}}`，具体尺寸、草图与操作由 [配方编译器](../../src/sculta-recipe.mjs) 检查。单次最多 12 个实体，每个最多 6 步，总共最多 24 步。输入及编译结果各 16 KiB，复杂旋转轮廓等需满足额外计算预算。成品按实例计不超过 6000 个顶点及 6000 个三角形。五种输出须整批通过验证，不会把丢失的格式伪装为空文件。目录模板另含 gan、igbt、diode、resistor、capacitor、inductor、ic、pcb、connector，仍为教学示意。

## 仅供本机授权代理的服务

```sh
export ALAN_SCULTA_TOKEN="$(node -p "require('node:crypto').randomBytes(32).toString('base64url')")"
node server/sculta/service.mjs
```

仅监听 127.0.0.1:8787，可通过 ALAN_SCULTA_PORT 指定其他非特权端口。Ctrl+C 停止，随后执行 `unset ALAN_SCULTA_TOKEN`。令牌须为 32–128 位随机 base64url 字符。不要将真实令牌保存到仓库、客户端、请求 URL 或日志。

- 仅接受 `POST /api/sculta/generate`；请求头为 `Authorization: Bearer <server-secret>` 和 `Content-Type: application/json`，请求体与 CLI 一致，最多 16 KiB。无跨站 CORS。失败返回 `{error:{code,message}}`，不返回命令或私有路径。
- 在云端使用时，将代理和本服务放在相同的私有网络命名空间内。代理须先验证所有者身份、权限、请求来源及 CSRF，再去掉客户端的 Authorization 并注入服务端凭据。设置 ALAN_SCULTA_ORIGIN 为前端的精确 HTTPS 来源（不带路径或末尾斜杠）。不要直接暴露内网端口；这不是浏览器端密钥配置或公开 API。
- 每进程至多一个活动建模任务，繁忙返回 429。断连或总时限 20 秒触发终止，失败不返回部分模型。每次子进程固定参数、空继承环境、独立临时目录；Node 权限限制文件读写，禁用额外子进程。WASM 线性内存上限 128 MiB、JS 老生代 96 MiB；单个输出 ≤1 MiB，五项总计 ≤2 MiB（Base64 前）。
- 这些限制不是系统级沙箱或总 RSS 上限。生产部署还需非特权身份、只读应用与依赖、私有可写临时目录、禁止网络出站、CPU/内存/进程/磁盘配额及入口限速。锁定的运行路径不需要网络。服务端无法读取远端浏览器未提交的项目。

## 验证

```sh
node --test tests/sculta-adapter.test.mjs tests/sculta-pro-provider.test.mjs
# 同时安装过编辑器根依赖时，可运行独立 OCCT 回读测试：
node --test tests/sculta-step.integration.mjs
```

前者使用真实锁定引擎与临时端口，验证导出、拒绝非法输入、取消、超时和 HTTP/CLI 字节一致性。后者使用现有 occt-import-js 与 stepScene 重新读取三个原生 STEP。上述验证在云端 Linux 运行，不代表已在用户 Mac 上执行或已公开部署。
