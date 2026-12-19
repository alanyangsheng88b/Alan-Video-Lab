# Alan Video Lab V2 Design System

数值以 `design-tokens.json` 为准，本文解释用法。CSS 变量名为 `--avl-` 加 token 路径，例如 `color.bg.panel` 对应 `--avl-color-bg-panel`。修改 JSON 后运行 `node design/claude-v2/tools/build-tokens.mjs`。

## 原则

1. 画面和时间轴是主角，界面本身退后。颜色留给内容：七类轨道各有色相，界面只有一个强调色。
2. 用明度分层，不用描边分层。面板贴合，靠 1 px 分隔线和背景明度区分。
3. 密度向专业工具看齐：默认 12 px 字、28 px 控件、24 px 图标按钮。
4. 说明文字不常驻。提示放在 tooltip、状态栏和菜单的禁用原因里。

## 颜色

背景四级明度，由深到浅：`bg.app`（窗口和缝隙）、`bg.inset`（轨道区、预览四周）、`bg.panel`（面板）、`bg.raised`（输入框、菜单）。`bg.hover` 和 `bg.active` 只用于交互反馈。

文字三级：`text.primary` 正文和名称，`text.secondary` 标签和未激活按钮，`text.tertiary` 单位、标尺、占位符。`text.tertiary` 在 `bg.panel` 上约 4.7:1，不要用在更浅的背景上。

强调色 `accent.default` 只用于：主按钮（每屏一个，即“导出”）、焦点环、选中页签和开启的开关（用 `accent.muted` 底）、吸附线。播放按钮用 `text.primary` 实心圆，不占用强调色。

状态色：`status.danger` 只用于删除，`status.warning` 用于未保存和轨道锁定/静音开启，`status.success` 用于已保存。

### 轨道色

| 分组 `data-timeline-group` | Token | 包含的 track ID |
| --- | --- | --- |
| captions 字幕 | `color.track.captions` | 4 |
| text-motion 文字 / 动效 | `color.track.text-motion` | 3、2 |
| alan | `color.track.alan` | 7 |
| picture 画面 | `color.track.picture` | 1、0 |
| background 背景 | `color.track.background` | 无（代理行） |
| voice 人声 | `color.track.voice` | 5 |
| music 音乐 | `color.track.music` | 6 |

片段填充为轨道色按 `clip.fill-alpha`（22%）混入 `bg.inset`，左侧 2 px 实色脊线。悬停 30%，选中 38% 加 1.5 px `playhead` 色外框和两端 6 px 裁剪手柄。轨道色同样用于轨道头左侧 3 px 色条、轨道图标、菜单标题色点和检查器标题色点。

播放头用中性的 `color.playhead`，避免与任何轨道色混淆。

## 字体

界面字体 `font.family.ui`，中文回落到 PingFang SC / Noto Sans SC（仓库已有 `@fontsource/noto-sans-sc`）。`font.family.mono` 只用于时间码、标尺和数值输入，并开启 `font-variant-numeric: tabular-nums`。

| Token | 字号 | 用途 |
| --- | --- | --- |
| `font.size.2xs` | 10 | 标尺刻度、时长角标 |
| `font.size.xs` | 11 | 字段标签、片段名、状态栏 |
| `font.size.sm` | 12 | 默认：按钮、菜单、页签、轨道名 |
| `font.size.md` | 13 | 面板标题、时间码、多行输入 |
| `font.size.lg` | 15 | 对话框标题 |
| `font.size.xl` | 18 | 编辑器以外的页面标题 |

字重三级：400 正文，500 选中页签，600 标题和主按钮。不使用全大写标签。

## 间距、圆角、尺寸

间距 9 级，4 px 基准：0、2、4、6、8、12、16、24、32。面板内边距 12，控件内边距 8，图标与文字间距 6。

圆角：片段 2，按钮和输入 4，菜单和缩略图 6，对话框 8。面板不做圆角。

固定尺寸见 `size.*`。主剪辑台在 1440×900 下的划分见 `../02-layout/editor-layout.svg`。

## 图标

16×16 视窗，1.5 px 线宽，圆头圆角，`currentColor` 描边，无填充（播放/暂停除外）。全部以 `<symbol>` 定义在 `../03-prototype/editor.html` 顶部，可直接复制。不使用 emoji 或文字符号充当图标。

## 组件

| 组件 | 规格 |
| --- | --- |
| 按钮（默认） | 28 高，无边框无底色，`text.secondary`；悬停 `bg.hover` 加 `text.primary` |
| 按钮（主） | `accent.default` 底，白字，600 字重。每屏一个 |
| 按钮（描边） | 内描边 `border.default`，用于检查器里的次要操作 |
| 图标按钮 | 28×28 或 24×24，必须有 `title` 和可访问名称 |
| 开关按钮 | `aria-pressed=true` 时 `accent.muted` 底、`accent.hover` 字 |
| 分段页签 | `bg.inset` 槽，选中项 `bg.active` 底 |
| 输入框 | 28 高，`bg.raised` 底，内描边；聚焦时描边变 `accent.default` |
| 菜单 | 最小宽 232，`bg.raised`，圆角 6，`shadow.popover`；项高 28，三列：图标、文字、快捷键；禁用原因换行显示；危险项用 `status.danger` |
| 轨道头 | 176 宽：色条、图标、名称、显示或静音、锁定 |
| 片段 | 上下各留 3 px，圆角 2；音频轨带波形；画面轨带每 48 px 一道的帧分隔 |
| 焦点环 | 2 px `accent.ring`，偏移 1 px，仅 `:focus-visible` |

## 动效

悬停与按下 90 ms，菜单与弹层 140 ms，曲线 `motion.easing`。没有装饰性动画。遵守 `prefers-reduced-motion`。

## 兼容性

原型用了 `color-mix()` 和容器查询单位（`cqw`/`cqh`），需要 Safari 16.2 以上。如需支持更旧的 WebKit，片段底色改为预先算好的 7 个颜色值。
