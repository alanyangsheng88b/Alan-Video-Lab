# Alan Video Lab · 流畅剪辑版

本版本基于单页专业编辑器。工程、素材、轨道、表情数据及所有现有入口仍共用同一个项目模型和历史记录。该分支只供独立预览，不修改 main 或旧站。

## 设计参考
- [Adobe Premiere: Navigate in a sequence](https://helpx.adobe.com/sg/premiere/desktop/edit-projects/change-clip-sequence/navigate-sequences-in-the-timeline.html)：视图导航与内容操作分离。缩放不改项目；放大保留当前观看位置，新增「全片」显示整个片段范围。
- [Blender: Sequencer navigation](https://docs.blender.org/manual/en/3.6/editors/video_sequencer/sequencer/navigating.html)：用同一条时间标尺定位，并给工作区提供适应片段的视图缩放。
- [Apple: Gestures](https://developer.apple.com/design/human-interface-guidelines/gestures/)：拖动时预先反馈结果。触屏吸附预览使用与松手相同的计算，取消时不写入历史。
- [Apple: Buttons](https://developer.apple.com/design/human-interface-guidelines/buttons)：按钮同时说明操作和选中状态，快捷面板不遮挡同一工作区的其他入口。

## 验收重点
- 截止 V1.3 alpha.18.unified.1，GitHub 专项与全量均记录 Chromium 中点误差（59 应为 60）；此次增加分数像素回归，不用放宽测试容差替代修复。
- 放大、缩小和适应全片仅重建轨道表现层，不刷新素材库、检查器或 3D 对象。所有轨道用同一个播放头坐标；重复设置同一时间不再要求重绘。
- 正常拖动只预览位置，松手产生一项可撤销编辑；取消、反复查看或关闭面板都不改工程。
- Undo 恢复原先选中的角色，测试必须仍验证具体表情值和角色 ID，而不是点击无须出现的重新定位按钮。
- 云端 Chromium/WebKit 不等同于真实 Mac/iPhone/iPad；不以布局仿真的耗时冒充硬件帧率。

## 人物与渲染
- 表演：沿用真实 V10 的 65 根骨骼、34 个可用 ARKit 形变和 6 个口型通道。自动眨眼优先选附近低发声窗口，不吞掉捕捉表情或语音口型；左右下颌和嘴角方向冲突由局部驱动处理。内置 30 秒工程的数值验收覆盖 900 帧。
- 渲染：固定 CAD 网格边界只计算一次；网格变化后重新生成剖切封口；同一贴图缓存命中不重新序列化像素。独立渲染模块在真实工程上对照 180 帧剖切空间数据和 8 个桌面/移动档画面的像素，没有改变选定画质。
- 面部：只修正脸颊 24 对同位置、同权重、同形变的 UV 缝法线，保留眼睛、嘴唇、顶点位置、材质和全部骨骼/口型数据。合格接缝的最大法线夹角由 6.36° 收敛至 0°；保守的局部修补，不是重拓扑或补造 ARKit 通道。可复跑的工具位于 `tools/alan-v10/cheek_finish.py`。原 V10 资产仍保留，新候选只用于站主私有预览。
