# CAD Studio Pro · 中文建模与局部修改验收

**第一次实测**：云端 Linux，Node 24.24.0，Chromium 158.0.8127.0 / SwiftShader。使用 `git archive 82ce200e6883f87c6c919095dce7f98a98ab8347` 的公开源码；没有注入部署变量，因此[原始测量](./cad-pro-handoff.json)的 build.commit 为 null。软件模拟视口，不是真机或托管预览性能。手机审阅空闲等待截图首次超时；延长截图超时后重新读取新任务，完整通过。

1. 浏览器导出中文任务，ChatGPT 读取原始内容并返回结构化提案。未采用随附的双零件示例；新建八边形拉伸底板、对角通孔、旋转打孔的独立金环与指示灯。再次导出单零件任务，只增加金环外径 9 → 11 mm，内径仍为 4 mm。两次真实[任务和答复](../../tests/fixtures/cad-pro-handoff.json)均为合成案例，无个人工程。**人工传递 JSON**，不是内置联网模型或自动 API。
2. 每轮先检验错误目标、待审、手机拒绝、再接受、撤销和重做；第二轮还拒绝旧版本答复。只在点击“服务生成”时调用回环测试路由中的真实隔离引擎；不是托管身份验证测试。浏览器各下载 GLB、STEP、STL、PNG、SVG 并核对每份摘要。未上传模型或引擎二进制。
3. 核对 GLB 顶点、通孔边缘、实际尺寸和部件数据摘要，底板及灯不变，环变化。两版均 644 三角形；GLB 读回 34 × 8 × 22 mm（Y 向上），OCCT 读回 STEP 34 × 22 × 8 mm（Z 向上）。旧字幕不变，片尾加入 12 秒演示、4 条动画轨、4 条字幕；撤销、重做和工程再导入一致。两次点击至预览分别 4554 / 4309 ms，仅两次并发负载下的观测。
4. 320、390、844、820、1440 CSS 像素宽检查对话框及按钮宽度、横向边界与 44 px 触控尺寸，390 视口执行触摸拒绝。未验证物理手机、真实 GPU、制造精度或外部模型服务。

## 重放

```sh
npm ci --prefix server/sculta --ignore-scripts --no-audit --no-fund
npm install --ignore-scripts --no-audit --no-fund
npm run build
npx playwright install chromium
node tests/cad-pro-handoff.probe.mjs --replay --out "$(mktemp -d)/cad"
```

CI 只回放该次答复，校验请求、范围和模型初态后绑定本轮新 revision，所有按钮、导出、几何和历史检查重新执行。移除 `--replay` 可独立复测：依次读取输出目录下的 `create-request.json`、`resize-request.json`，按当前版本和范围独立生成对应的 `*-reply.json`，以原子重命名放入同一新目录，每轮最多等待 10 分钟。仅用于公开合成测试。
