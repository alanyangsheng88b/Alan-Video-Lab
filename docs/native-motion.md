# 原生动效工作室 / Native Motion Graphics

从 **素材 → 原生动效** 插入模板，也可拖到主时间轴的「原生动效 / HyperFrames」轨道。点时间轴上的片段后在 **属性** 打开图层、关键帧、拖动关键帧、遮罩、混合或分组。属性值是 SceneIR 的数据，不是运行脚本。可以从空白动效新增文字、字幕、图形、粒子和图层组。相同模板有横/竖独立版式，不强行拉伸画面；已有工程的画幅无需为某个叠加片段改变。安全线仅是编辑提示，不导出。

[十份可编辑横竖屏工程](../examples/native-motion/)可直接导入；混合工程使用内置授权模型和自带的测试旁白。

这是一套原生模板引擎。产品 UI 是可编辑的演示动画，不是可导出的应用 UI；HUD 是 Canvas 视觉设计，不是三维光学仿真。RC 使用理想阶跃充电公式，R、C、V 可编辑。混合案例沿用原有 Alan 三维模型与器件场景，加上可编辑字幕和离线合成短旁白，**没做口型同步**。

## 独立前端

Node 22 或更高支持版本：`npm ci && npm run build`，静态托管 `dist/`（例如 Nginx 或 Cloudflare Pages）。本地可用 `npm run preview -- --host 127.0.0.1` 后访问 `/?studio=editor`。静态文件包含字体和示例资产；手动编辑、保存、打开和导出不调用 AI 或插件。现有 AI 入口继续独立、按需配置，不增加产品启动依赖。公网 HTTPS 或本机 loopback 方可使用相应浏览器 API。

「保存」存本机 IndexedDB；「导出工程 JSON」用于迁移版本化动效和内置素材引用，外部用户媒体仍需另带或本机保存。浏览器按能力导出 WebCodecs MP4(H.264/AAC) 或明确选择 WebM(VP9/VP8 + Opus)。不要用改文件后缀替代转码。

## 无浏览器 CPU 2D 渲染

```sh
npm ci --omit=dev --ignore-scripts
npm ci --prefix server/motion-renderer
node server/motion-renderer/cli.mjs project.json output.mp4
```

在 Linux 安装 Node、FFmpeg（含 libx264）和 Noto CJK；Mac Apple Silicon 可用本机 arm64 Node 和 FFmpeg，若未装中文字体请补齐。浏览器和 Node 共用视觉与声音公式，字形栅格化不承诺像素完全一致。四种样式不依赖远程素材。三维混合场景应走现有浏览器或下面的三维合成命令，不能交给纯 Canvas CLI。

## 独立三维 + 动效 CLI

```sh
npm ci
npx playwright install chromium
npm run build
ffmpeg -i src/assets/native-motion-gan.mp3 -af apad -t 6 -ar 48000 -acodec pcm_s16le gan-example.wav
npm run render:local -- examples/native-motion/mixed-landscape.json mixed.mp4 1080 mp4 --narration gan-example.wav
```

`gan-example.wav` 来自内置合成示例，不是个人配音服务；用软件 WebGL 在没有账户的 Linux CPU 上执行可用时，可设置 `ALAN_RENDER_CHROMIUM` 指向本机已安装的测试 Chromium。私有角色资产、生产站和 DNS 在本阶段均不改动。外部混音、评论、账户治理和公网自动任务不应从该 CLI 的验证外推。

## 服务器接入

[CPU CLI、受控 HTTP 队列与部署说明](../server/motion-renderer/README.md)随源码交付；Docker Compose / Nginx 属于部署配置，不代表已部署到生产或完成跨设备验收。

## 许可

参见 [THIRD_PARTY.md](../THIRD_PARTY.md)。可选 HyperFrames、Remotion 并非核心依赖；Remotion 的商用许可按环境另外核实。
