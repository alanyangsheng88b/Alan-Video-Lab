# Alan Video Lab · 统一编辑接口 `alan.editor.contract.v1`

## 三条独立边界

- **人和工程**：同一个编辑器、时间轴和 SceneIR。模块是工具入口，不新建工程副本。编辑器已经有的原生审阅、批注、保存、撤销和锁轨继续生效。
- **AI**：默认关闭，不需要账号。可使用本地规则（不是 AI）、人工复制交接，或管理员另行配置并授权的同源服务。开启 AI 不选择算力、不开通付费服务，也不代表模型调用成功。发送范围沿用[同源与手工交接约定](unified-ai.md)。
- **算力**：浏览器编辑不依赖 Mac、Dot 或远程服务。Mac 是独立 Worker 的偏好，不表示已在线或已连接；云端需要独立能力和授权。编辑接口不分派计算、不接收远程 URL、Cookie、Token 或账户权限。独立 Worker 的能力回执只用于判断候选环境，不能替代真实任务或触发上传。

## 模块与实际动作

`discover()` 返回 12 个模块、各模块的人工入口及已接入的结构化操作。操作的 `available` 仅表示相应原生命令通道存在；未选目标、模型没有相应表情、暂停要求、轨道锁定及批注范围仍可能阻止特定提案。没有结构化操作的功能继续从原有 UI 使用，不伪装成可由 AI 调用。

| 模块 | 审阅后才可生效的结构化操作 | 继续由原有 UI 明确操作 |
|---|---|---|
| Alan 3D 人物 | 角色动作；有效表情通道上的批注编辑 | 专业姿势编辑、表情轨、动作捕捉、模型管理 |
| 文案与字幕 | 追加已支持的科普分镜、调整现有字幕 | 自由写作、字幕校对 |
| 动效 | 在当前时间插入可编辑的动态文字、RC、UI、HUD 或粒子 | 图层、曲线、模板库 |
| 场景与背景 | 布景、镜头视角及调色 | 高级布光、背景素材 |
| 电子仿真 | 支持的示意片段中调整驱动电压或 Buck 占空比 | CAD、器件与装配；不是 SPICE 求解系统 |
| Three.js | 指定对象与帧范围的位置、透明度及整段颜色 | 资产导入、复杂关键帧、模型查看 |
| 人声 / 音乐 | 分别仅能调整第 5 和第 6 轨批注指定的音量 | 文件导入、生成旁白、口型及试听 |
| 时间轴剪辑 | 移动、缩短选中片段；移除整轨时间并集的空白 | 轨道锁定、批注、撤销/重做 |
| 素材库、渲染、工程管理 | 不开放自动写入或执行 | 用户明确选择文件、保存、恢复、导出 |

## 本页 API

从同一浏览器、同一页面调用。在未来适配 MCP 时只能显式转发已验证的操作；这不是 MCP 服务、远程控制通道或跨站 JavaScript 安全沙箱。

```js
const editor = window.alanEditor;
const contract = editor.contract;
const { schema, modules, operations, boundaries } = contract.discover();
const { revision } = contract.context();
const packet = {
  schema, revision,
  operation: 'motion.insert',
  args: { preset: 'science', title: '观察电容充电' }
};
const { route, proposal } = contract.propose(packet);
// 原工程未改变。由可信编辑器适配器展示 proposal，用户明确确认后才调用
// 原有 editor.production.accept(proposal.id)，或用原有 reject 拒绝。
```

- `context()` 只返回当前时间、选择、轨道状态、工程统计及不透明版本。不会返回文件名、素材地址、工程文本、截图、密钥或批注文字。显式提供 `context({noteId})` 时，仅多返回该已保存批注的目标和帧范围；打开批注不在该隐私范围内，仍走原有 UI。
- `prepare(packet)` 解析并绑定原生提案，仍不修改工程。现有「创建分镜」里的本地规则、手工交接和授权服务三个入口把建议经过同一解析器，交给原生审阅。原始分镜表单继续调用同一原生提交器。
- `propose(packet)` 仅生成待审项，既有待审项不会被它覆盖。返回 `route: 'production'` 时走原有分镜审阅应用；`route: 'annotation'` 时走原有画面批注审阅。适配器不得自动调用旧接口的接受、渲染或付费服务。直接调用本地接口不自动打开抽屉，不创建另一套审批 UI。
- 批注类 `args: { noteId, value }` 只能引用工程已保存的批注，目标轨道、对象 ID、时段由编辑器绑定，不能借提案扩大范围。不存在、已更改、违反目标锁定、元数据失效或范围不符均需重新准备。
- 移动播放头、换选片段、换工程、编辑、锁轨等会使旧请求失效。提交前原生内核仍会检查版本、片段及权限。
- 不接受存储路径、任意代码、服务 URL、账号凭据、未知操作及绕过审阅的指令。不要在提示词里粘贴敏感信息。没有任何默认网络请求或第三方推理。

## 验证

`node --test tests/one-editor-contract.test.mjs tests/edit-commands.test.mjs tests/production-studio.test.mjs tests/one-ai-studio.test.mjs` 验证真实原生解析、字段拒绝、改前后帧范围、不同音轨、旧绑定、编辑撤销及无网络。 `tests/editor-contract.spec.ts` 验证浏览器中由新接口发现模块、由现有编辑器生成待审 RC 动效、写入第 2 轨并原生撤销。浏览器模拟布局不视为 Mac 或 iPhone 真机。
