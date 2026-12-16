# Alpha 3 基线与第一阶段观察
Push [49820022108](https://github.com/alanyangsheng88b/Alan-Video-Lab/actions/runs/49820022108)：236 通过/2 失败/1 跳过；PR [49820082415](https://github.com/alanyangsheng88b/Alan-Video-Lab/actions/runs/49820082415)：237/1/1。新模块专项在两套中均通过；旧宽屏链路未通过。
Playwright trace：Chromium SwiftShader、2 workers。PR 的 30 秒采样窗口中部分 Evaluate 5.1–11.1s；另一画布约 7.9s 可出现变化。push 人脸单张截图 17.2s、最后点击 27.2s，动作的一次 Evaluate 18.9s。当前是证据，不是定因。实验分离持续宽屏渲染、GPU 同步读回与动画时钟；不要把最后调用的等待误认根因。浏览器本轮准备包的验证以及实现候选在另外的日志中逐个记录。

PR 原始追踪 JPEG 的局部裁片对比发现挥手及指向两卡分别出现 170 和 70 个变化像素；说明卡片并非从未运动，不能用追踪图的 RGB 取证取代原测试阈值。源代码可疑处：motion-library-preview.js 翻页重建和同步热身；generated-runtime.js 桌面预览 MSAA / 2K 质量固定。按单变量基准验证，不做大面积渲染改写。
