# Sculta Scientific CAD Studio

Tracking: [Issue #3](https://github.com/alanyangsheng88b/Alan-Video-Lab/issues/3).
Baseline: Alpha 17 `6de73d154cc401122d475274221ec78b542e5d3f`. Development is isolated on `feature/sculta-scientific-cad`; the original Alpha 17 preview, main and production are not targets.

## 从浏览器开始

1. 打开私有预览中的「科学 CAD」。默认 TO-220 式 MOSFET 有塑封、散热片、芯片和三根具名引脚，也可以打开五孔法兰。直接切换装配、剖切、爆炸或完整拆解。
2. 改尺寸或输入诸如「把引脚长度改为 16 毫米」，先核对差异和联动部件再接受。选择「服务生成」生成相符的真实网格；首次使用可点「连接服务」用同一 ChatGPT 账号连接独立私有服务。默认与预制变体无需服务或 Mac。
3. 用「追加到片尾」把可编辑场景加入当前工程，不覆盖已有片段。可在时间轴移动、裁剪、分割和撤销；可编辑插入后的场景对象与动画。Sculta 的尺寸修订在 CAD 工作区进行，新结果是新的已审核几何，不把旧网格改名当作再生成。
4. 可下载原始参数化源码、GLB、STEP、STL、PNG、SVG。原始尺寸和动作演示要区分：引脚位置和散热片为教学示意，剖面是渲染裁剪、爆炸偏移是动画，均非制造图纸或电气/热仿真。STL 的格式字段不存单位，导入时按毫米解释；GLB 为 Y-up / 米，工程界面为毫米。

中文快捷输入是浏览器内的有边界规则，不是在线大模型。用「ChatGPT」页复制带目标 ID、修订号与字段限制的任务，再粘贴 JSON 进入人工审核。结构化 API 由同一页面的 `window.alanEditor.cad` 提供，已有 Alpha 17 视频批注仍使用原接口。旧修订、跨对象操作和任意源码不直接执行。

## 三种真实建模路径

- **云端独立服务**：私有 Workerd 执行核验过的 Sculta 0.4.6 WASM。网页只发送受限参数，从不上传视频工程、图片、模型或密钥。普通浏览器只有经过所有者认证才可调用；错误来源、访客和越界参数拒绝。
- **Mac 或其它本机**：用户已在 Mac 验证 0.4.6 能启动。本项目用锁文件安装独立适配器，执行网站下载的参数，再导回 `result.json`。单独启用上游 stdio MCP 需向合适的客户端注册并限制工作目录；Dot 不会因此获得 Mac 或浏览器控制权限。
- **GitHub**：独立 Actions 用公开教学请求验证真实生成、MCP、失败用例与可复现性。功能分支上的 push 可以运行；GitHub 的手动派发入口是否可用取决于工作流是否存在于默认分支，当前未更新 main。

```sh
npm ci --prefix server/sculta --ignore-scripts --no-audit --no-fund
node server/sculta/cli.mjs generate --out ./new-sculta-model < mosfet-request.json
npx --yes --package sculta-3d@0.4.6 sculta-mcp
```

最后一条是 stdio 服务，需要由已配置 MCP 的客户端启动，不能当成打开网页的命令。不要把私有工程、供应商数据或凭据附在公开的 GitHub Actions 或 Issue 中。

## 可复验的几何与许可

目前核实 0.4.6 的 npm 包、真实 CLI/MCP 和五种输出，用固定版本避免主分支接口漂移。Sculta 引擎为 GPL-3.0-or-later，独立部署，不并入原有编辑器前端；应用与许可证安排详见 [独立服务说明](../server/sculta-edge/README.md)。相关资料：[npm 发布包](https://registry.npmjs.org/sculta-3d/0.4.6)、[对应上游代码](https://github.com/wrong-nebula/sculta/tree/c2d1aa94b5be42c4445678d0114efd30eaaed51a)。不将服务隔离说成所有分发情形的法律豁免。

- 真 CLI 与本机服务验证法兰 40×20×4 mm、五个贯通孔，以及 MOSFET 六个具名闭合实体。前端原有的 GLB 和 OCCT STEP 导入器另做回读。
- 真云端服务实测 46 mm 法兰与 18 mm 引脚 MOSFET 均返回五种格式，核对命名 GLB、输出尺寸/单位、文件长度与散列。未经许可的访问与超限值拒绝。
- 桌面与手机尺寸的软件 Chromium/WebKit 用于界面回归，不等于实机 iPhone、iPad 或 Safari。网站无需 Mac 常开，Mac 已运行 CLI 与本项目在云端验证是两条不同证据。

[教学工程与几何证据](sculta-teaching-examples.md) · [OpenSpec](../openspec/changes/sculta-scientific-cad/tasks.md) · [独立分支 CI](https://github.com/alanyangsheng88b/Alan-Video-Lab/actions?query=branch%3Afeature%2Fsculta-scientific-cad)
