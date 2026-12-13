# Sculta 0.4.6：版本、许可与公开样例验收

本记录针对 [Scientific CAD Studio](sculta-studio.md) 的独立建模程序。核验日期：2026-12-13。Sculta 由 wrong-nebula 发布，标识为 **GPL-3.0-or-later**。这不是 Apache-2.0 组件，也不是原有 STEP 导入器的替代品。

## 用什么版本作为依据

| 项目 | 实际核验值 |
| --- | --- |
| [npm 元数据](https://registry.npmjs.org/sculta-3d/0.4.6) | `sculta-3d@0.4.6`，2026-12-07，Node ≥18，无运行时 npm 依赖。Video Lab 适配器另要求 Node ≥22.20.0。 |
| [发布包](https://registry.npmjs.org/sculta-3d/-/sculta-3d-0.4.6.tgz) | SHA-256 `b9b839d7802572881ad0e5f0371e60c4f2e6b358c25f07c55e58190100a53420`，完整 SHA-512 SRI 在[服务锁文件](../server/sculta/package-lock.json)。 |
| `wasm/sculta.wasm` | SHA-256 `ecc2059dc9b40a2a5a0be4de0147a12227dbd45405714ecfccac6bb23f4513d3`。 |
| [npm gitHead](https://github.com/wrong-nebula/sculta/tree/c2d1aa94b5be42c4445678d0114efd30eaaed51a) | `c2d1aa94b5be42c4445678d0114efd30eaaed51a`。抽查包内 package.json、LICENSE、CLI、MCP 与 JS 接入文档，Git blob 均吻合。未声称从 Rust 源码重新编译出相同 WASM。 |

不能仅按版本号拿上游代码。[v0.4.6 标签的清单](https://github.com/wrong-nebula/sculta/blob/48d3a9879a6b3662c47b7647edee0e91d1ef3d6c/package.json) 仍是 `forma-3d`，而 [npm 对应清单](https://github.com/wrong-nebula/sculta/blob/c2d1aa94b5be42c4445678d0114efd30eaaed51a/package.json) 已是 `sculta-3d`。列表布尔运算问题实际对应[上游 #372](https://github.com/wrong-nebula/sculta/issues/372)，[#354](https://github.com/wrong-nebula/sculta/issues/354) 讨论的是凸包与二维轮廓偏移。实测此 npm 包拒绝给 `union` 或 `cut` 传网格列表；顺序减去两个圆柱则得到闭合、亏格为 2 的双孔板。编译器只生成已测试的逐次布尔运算。

## 三个入口的边界

- [CLI](https://github.com/wrong-nebula/sculta/blob/c2d1aa94b5be42c4445678d0114efd30eaaed51a/bin/sculta.mjs)：`sculta`、`sculta-3d` 均指向 `bin/sculta.mjs`，实测 `--version` 输出 `sculta 0.4.6`。多零件须显式使用 `--scene`，不依赖默认的末件导出；模型源声明 `units("mm")`，严格模式不允许在失败后发布半成品。
- [JS API](https://github.com/wrong-nebula/sculta/blob/c2d1aa94b5be42c4445678d0114efd30eaaed51a/docs/how-to/embed-wasm-js.md)：Node 条件入口 `lib/index.mjs`，浏览器条件入口 `lib/edge.mjs`，workerd 条件入口 `lib/workerd.mjs`。项目独立服务自行将已核验的 WASM 模块传给 edge 加载器。测试调用 `loadSculta` 和 `createSession`，在失败的多行编辑后比较导出 GLB 的全部字节及会话修订号，最后释放会话。
- [原生 stdio MCP](https://github.com/wrong-nebula/sculta/blob/c2d1aa94b5be42c4445678d0114efd30eaaed51a/bin/sculta-mcp.mjs)：`sculta mcp`、`sculta-mcp`、`sculta-3d-mcp` 进入同一服务器。真实 JSON-RPC 握手返回 `sculta-mcp 0.4.6`、协议 `2024-11-05`。工具枚举为 `eval`、`inspect`、`tx`、`export`；本探针只实际调用前两个，核对 40×20×4 mm 实体。原生 MCP 可处理导出路径，**不向网页暴露它**。它不等于用户已准许 ChatGPT 或 Dot 访问 Mac、项目或任意文件。网页使用受限模板，不运行用户提供的整段程序。Node 的[进程权限选项](https://nodejs.org/docs/latest-v22.x/api/permissions.html)是辅助限制，不能独自充当不可信代码沙箱。

独立服务安装、Mac 命令和访问控制见[本地适配器](../server/sculta/README.md)及[独立 Worker](../server/sculta-edge/README.md)。探针不启动公开端口、不收集访问令牌，也不尝试登录用户的 MCP 客户端。

## 可复验的公开样例

在完整集成分支的仓库根目录执行，无需先安装网页依赖。输出路径须不存在。

```sh
node tests/sculta-release.probe.mjs --preflight
npm ci --prefix server/sculta --ignore-scripts --no-audit --no-fund
node --test tests/sculta-model.test.mjs tests/sculta-mosfet.test.mjs tests/sculta-adapter.test.mjs
node --test server/sculta-edge/worker.test.mjs server/sculta-edge/real-engine.test.mjs
node tests/sculta-release.probe.mjs --example all --out ./sculta-public-check
```

[探针](../tests/sculta-release.probe.mjs)仅接受 `all`、`flange`、`mosfet`，不接受原始脚本、个人参数文件或网页地址。两个请求均为本项目自编的教学尺寸，非原厂图纸，不可用作生产或管脚定义。来源：[模板编译器](../src/sculta-model.mjs)、[六件装配配方](../src/sculta-mosfet.mjs)。

| 公开输入 | 几何检查 | 实测 GLB |
| --- | --- | --- |
| [flange](../tests/fixtures/sculta/flange.json) | 40×20×4 mm，中心 Ø8、四个 Ø3.2 通孔；glTF 为米、Y 向上，XYZ 跨度 0.040 / 0.004 / 0.020。 | 21,200 字节，SHA-256 `510b7b4f508ab819e3a6161076fb36f822d1679cf6c6d35b1b1691630eb9d746` |
| [mosfet](../tests/fixtures/sculta/mosfet.json) | TO-220 外形示意，塑封体 10×9×4 mm，脚长 13 mm；命名部件 body、tab、die、gate、drain、source。 | 14,580 字节，SHA-256 `3b041b0071a0f6fe188beb7e6fb4828b6c1c7d367c49f728ce2a2f8346b743ec` |

云端 Linux x64，Node 22.20.0 与 24.24.0 分别通过 16 项模型和本地适配器测试、4 项边缘服务测试及额外探针。同一输入的两次独立 CLI 生成逐文件相同；两种输入分别与 Node 内运行的实际 Worker 处理函数对比，GLB、STL、STEP、PNG、SVG 共 10 个内容摘要吻合。此处没有通过线上 HTTP 调用 Worker，也不是 Mac、iPhone 真机测试。另核对两个默认[内置样例](sculta-teaching-examples.md)的源码与五种内容摘要一致。SVG 仅作下载文件，不作 HTML 插入。

[本次本地结果清单](qa/sculta-public-manifest.json)列出请求、模型源、`result.json` 和五项输出各自的字节数及 SHA-256，两次 Node 环境下的整份清单一致。该清单由集成前各工作分支的源码在临时测试目录生成，`commit` 为 `null`；不能冒充最终提交的 Actions 产物。

[Actions](../.github/workflows/sculta.yml) 对命中的开发分支推送与 PR 自动验收，独立的 `workflow_dispatch` 只接受以上枚举。[GitHub 要求](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow)默认分支已有工作流文件才可手动派发。不要为启用按钮提前合并 main。CI 的 `sculta-public-<run_id>-<attempt>` 产物保存 7 天，含真实 `GITHUB_SHA` 的清单，以及每个选中样例的请求与生成结果。只应将公开教学材料用于这条通道。可解压后将该样例的 `result.json` 导回科学 CAD。

## 许可与发布决定

这是工程边界说明，不是对任意分发方式的法律保证。

- 编辑器沿用[仓库 Apache-2.0 许可](../LICENSE)；测试探针与独立边缘服务中直接使用引擎的代码标注 GPL-3.0-or-later。原版引擎由 npm 在隔离子目录安装；运行器、WASM 和 npm 源码不作为预览前端或公开样例的一部分提交。[Apache 关于 GPL 的兼容性说明](https://apache.org/licenses/GPL-compatibility.html)不允许将 GPL 组合作品简单改标为 Apache-2.0。
- 按[上游所附 GPLv3 第 0、2 条](https://github.com/wrong-nebula/sculta/blob/c2d1aa94b5be42c4445678d0114efd30eaaed51a/LICENSE#L99-L173)，只经网络交互且不转移程序副本，与把程序或 WASM 发给接收方不同。输出是否受 GPL 约束取决于其内容是否构成受覆盖作品。公开样例采用自编尺寸与配方，不含引擎程序；这不是对所有衍生资产、厂商模型或第三方素材的授权。
- 当前 UI 与服务以受限 JSON 交互。服务端打包、交给托管方运行、向第三方交付镜像、把 WASM 下发浏览器等应分别核查；进程或网络隔离并非自动豁免。独立服务提供 `/about` 来源和 `/license` 文本。分发受覆盖的源码、修改版或目标码前，按[第 4–6 条](https://github.com/wrong-nebula/sculta/blob/c2d1aa94b5be42c4445678d0114efd30eaaed51a/LICENSE#L195-L337)核对许可证及版权声明、修改说明和日期、适用的整体许可、对应源码与构建脚本的提供方式。仅给版本号、哈希或网站链接不当然满足这些义务。未核清前不要把引擎并入浏览器安装包。
