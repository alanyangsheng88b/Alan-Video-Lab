# GaN 30 秒 H.264：测试运行器调度证据

- 基准：PR #24 `316a2bc7ed1f77e1b0159ee110de1da19eb6051f`；需求 REQ-16 / REQ-16C，功能 RENDER-01，任务 T05-RENDER-01，验收 AT-RENDER-01 的技术样例部分。不是包含真实 Alan、配音和音乐的混剪发布验收。
- [失败运行](https://github.com/alanyangsheng88b/Alan-Video-Lab/actions/runs/50442820168) 在相同页面点击原生导出按钮后，330 秒等待下载超时。[浏览器证据](https://github.com/alanyangsheng88b/Alan-Video-Lab/actions/runs/50442820168/artifacts/17292771434) 的无障碍快照保留“正在编码 98%”，证明已经通过初始化和 H.264 配置、仍在渲染/送帧循环，未进入完成下载。原测试轨迹保留 865 个 screencast 资源。
- [上一应用提交运行](https://github.com/alanyangsheng88b/Alan-Video-Lab/actions/runs/50442322526) 相同用例下载并解码 30 秒、7,720,442 B、用时 5.0 分钟；上一 [PR #23 运行](https://github.com/alanyangsheng88b/Alan-Video-Lab/actions/runs/50439944876) 通过同一用例，7,738,049 B、4.6 分钟。两个较慢但成功的数值只代表该用例，并非全量 CI 为绿。
- 失败运行同时执行宽屏表情真模渲染（2.3 分钟）、手机表情试演、区域嘴型真实预览。GaN 与这些 Chromium 用例使用同一个 GitHub runner 的软件 WebGL 后端。观察到的瓶颈是逐帧吞吐量不足；SwiftShader 与录制/截图任务竞争是由并行时间线和单独复验支持的工程判断，并非已直接量化的 CPU 硬计数器结论。
- 最小修补：沿用必需 `verify` 检查、原始测试文件与时间界限，将重型 900 帧真导出单独运行（Chromium、1 worker）。随后执行原有其他用例；独立导出失败时也运行另一套并保留原 job 的失败状态。两套 JSON 和失败截图/轨迹均上传，输出路径彼此独立。Playwright 按 project 和 spec ID 比对：285 个原有唯一用例 = 独占 1 + 其余 284，重复及缺失均为零。720p30、H.264、原场景、默认 final 质量、容器/播放/时长断言与 330 秒不变。
- 发布状态：仍需最新集成 SHA 的 GitHub 实际 `verify` 运行和全量真实人物验收。

## 原生浏览器实跑

同一基准的 production build 经真实 Chromium 160 / SwiftShader 打开页面，载入原 GaN 示例、选择原 720p 档并点击导出。点击至真实下载 259.399 秒。250.166 秒时记录 883/900 帧已提交，后续继续完成。FFprobe 真实解码 `H.264, 1280×720, 30/1 fps, 900 帧, 30.000000 秒`，7,736,360 字节，SHA-256 `5220fb0644d6092000e4e750aa0d7a2a92d5f3caf3e85cd3eb1172ac5f0ccaec`。媒体是程序化技术 Demo，不含私有素材、人物或声音。报告和样片仅作专门测试证据，不替代混剪验收。
