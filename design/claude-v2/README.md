# Alan Video Lab V2 设计交付（第一轮：主剪辑工作台）

分支 `design/claude-v2-ui-refinement`，基于 `2ab6c05`。本目录只新增设计文件，不改动 `src/`、测试或任何业务逻辑。

| 目录 | 内容 |
| --- | --- |
| `01-audit/ui-ux-audit.md` | 现状审计，含本地实测数据 |
| `02-layout/editor-layout.svg` | 主剪辑工作台布局规划，带尺寸标注 |
| `03-prototype/editor.html` | 高保真交互原型，单文件，双击即可打开 |
| `04-design-system/` | `design-system.md`、`design-tokens.json`（唯一数据源）、生成的 `tokens.css` |
| `05-compare/` | 优化前后截图，`compare-editor.png` 为并排对比 |
| `06-handoff/dot-tasks.md` | Dot 开发任务、需保留的选择器、视觉验收标准 |
| `tools/build-tokens.mjs` | 由 JSON 生成 `tokens.css` 并写回原型 |

## 本轮范围

已完成：主剪辑工作台（标题栏、素材库、预览、检查器、七类多轨时间轴、右键菜单）及其 tokens。

未做，等主剪辑台确认后再推广：首页、工程概览、各独立专业工作台、移动端布局、亮色主题。

## 审计条件的限制

- 私有预览站需要 ChatGPT 登录，无法访问。全部截图来自本地 `vite` 运行的同一提交 `2ab6c05`。
- 本地没有已保存工程，工程概览只看到“未找到工程”状态。
- 原型只在 Chromium 1440×900、1920×1080、1100×760 下验证过，未测 WebKit 和触屏。
