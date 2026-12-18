# Alan Video Lab · Scientific CAD Studio Pro

独立功能分支 `feature/cad-studio-pro`，基于 Sculta `fd02fdea4e9cfc1ee7401eb26af0af66e509fe7f`（已含 Alpha 17）。不覆盖原预览、main 或正式站。

## 操作入口

- 默认打开一份已经配好 V8、普通话旁白和配乐的 [可编辑教学工程](cad-pro-lesson.md)。播放和查看已有工程不依赖 Mac。
- 点击实时画面旁的「科学 CAD」。器件库内置 MOSFET、GaN HEMT、IGBT、二极管、电阻、电容、电感、IC、PCB、连接器、法兰和通用草图构造示例。基础模式侧重查找、观看及短流程；专业模式可修改草图和实体。
- 真实几何支持长方体、指定轴圆柱、闭合多边形草图拉伸、径向轮廓回转、并/差/交。单位毫米；每份 recipe 最多 12 个命名实体和 24 个构造步骤。支持的形状及范围由验证器决定，不允许运行任意原始代码。
- 可把中文意图交给 ChatGPT，将其生成的**结构化方案**导入审阅。与上一版简单规则相比，方案可组合真正的几何操作，不必匹配固定模板。未审核的模型代码、非本项目授权账号及第三方文案不直接执行。首次需要云端再生成时，可在「连接服务」处用同一 ChatGPT 账号连接独立几何服务。
- 已验证的命名部件可插入现有时间轴；已有 CAD 片段可以在审阅后替换目标几何。请用编辑器检查所选对象和作用范围；保留其它片段、已有摄像机轨与人物、音乐等。拒绝、不一致或过时的提案不写工程。切、爆炸和回装是可编辑动画，不改变几何来源或图纸真实性。

## 数据、格式和证据边界

- [电子器件库](sculta-electronics.md) 使用原创示意尺寸，不宣称与具体厂商零件或制造公差匹配。近似形状不能用于电气或热仿真。
- 真实 Sculta 0.4.6 按受限输入生成五种经验证输出：GLB、STL、STEP、PNG、SVG。GLB 为 Y-up 米制，编辑界面为毫米；STL 格式不带单位，应使用毫米。现有 OCCT 路径回读 STEP；曲面三角化略有误差，不作加工保证。
- ChatGPT 用独立任务 JSON 与项目共享目标 ID 和版本审阅，不直接访问未授权的浏览器或用户 Mac。独立云服务/本机 CLI 可回读同一方案；[npm 0.4.6](https://registry.npmjs.org/sculta-3d/0.4.6) 和 [上游精确源码](https://github.com/wrong-nebula/sculta/tree/c2d1aa94b5be42c4445678d0114efd30eaaed51a)。GPL 引擎不进入主网页 bundle。
- Chrome 和 Linux WebKit 可验证 320–1440 px 与触控模拟：这不是实体 iPhone、iPad 或 macOS Safari 的验证。标准发布仍须独立核对精确 GitHub CI 和线上私有预览。

[OpenSpec](../openspec/changes/cad-studio-pro/tasks.md) · [独立分支 CI](https://github.com/alanyangsheng88b/Alan-Video-Lab/actions?query=branch%3Afeature%2Fcad-studio-pro)

## 独立验收摘录

真实 Chromium 里先读取编辑器生成的临时审阅任务，再让 ChatGPT 独立构造三件样品及后续只针对回转环的方案。不是取预设套答案。先生成带切角和孔的拉伸底板、回转环与第三个独立件，再只将回转环指定直径从 9 改为 11 mm。实际原生后端生成两次，五种下载的 10 个文件均按散列核对；未改的底板和第三件网格字节不变。越权目标和过时版本被拒绝，接受、撤销、重做及重新导入工程保留原字幕。

在保留摄像机关键帧、角色轨、标注和时间轴撤销的前提下验证发生几何注册的片段。形状等外尺寸但截面不匹配时不冒充正确的部件。另使用真实 Sculta 原生 STEP 与原有 OCCT 导入验证常用及通用形态。详细测试在独立分支执行，不把这些教学验收当作加工精度或实体设备证明。
