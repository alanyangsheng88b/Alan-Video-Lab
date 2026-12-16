# V4 — 恢复本地视频表演
基于 PR #10 / 721aa06 与 V3/194800a，复用 130e90c9 的 Chromium 本地解码、MediaPipe worker、V1.3 捕捉 UI 及 SDK 重定向。独立开发分支，历史预览不动。
1. 主工作室人声/表演提供一级「上传已有视频」入口，直接进入同项目的专用捕捉工作台；不是摄像头入口。能力分开显示：可解码、模型就绪、私有角色可用、可导出及可应用。
2. 保留上传→片段范围→双画面对照→逐帧审查→接受采集→显式导出；真实检测、插值、推断和未恢复分开统计。允许 MP4、MOV、WebM 容器，实际按浏览器支持的编码报错。旧实现每次最多 30 秒，不许宣称 60 秒直接导入；60 秒应分段验证接缝。
3. 先建立可验证的最小导入桥，区分原生 SDK 动作与 Video Lab 叠加旋转。未证明两套旋转/IK 等价前，不移植 FK 曲线、不修改表演或旁白；只交付局部采集审阅与确定支持的接入。保留身体、脸、眼神、左右手、口型可独立审阅/锁定的目标。
4. 新配音以最终 WAV 时间和哈希为准；禁止读取参考嘴型来驱动新音频。支持字词对齐、估算口型的明确标签，真实音素另行验收。原视频可无声分析，不提取他人音色。
5. 优先真机 Mac，云端可用合成素材和明确授权的手部负例测；未经授权不发布私有 V11.3/声音/上传视频，不启用付费工作流。
6. 对每个模式单独记录 8/30/60 秒是否完成，未通过不替换旧版。工程：OpenSpec、模块测试、浏览器实际运行、GitHub 独立 PR；记录实际代理权限。

### Implemented first checkpoint
- Voice workspace local reference inspection and real adjacent-frame stepping. Character Studio preflight distinguishes missing metadata and worker startup failure. The reference is not shared automatically between the two views.
- Historical decoder/retarget code remains in Character Studio; reviewed workspace does not modify any clip. Full native integration remains gated.
- Actual MediaPipe CPU WASM 1.4.0 (three SHA-pinned tasks) on the CC0 hand-overlap negative clip: 10 frames at 5 Hz, one hand-positive frame, no pose or face detections, no external calls during inference. This is weak hand coverage under occlusion, not full-body accuracy.
- Verified word anchors in V3 are not validated Chinese phonemes. No new private asset upload; no spend, former preview unchanged.
- Frozen V4 ZIP: SHA-256 70422d434e05ca4b9132a041c1719d0b5d91a61ebd94b86d98ea56e168442ec0.
