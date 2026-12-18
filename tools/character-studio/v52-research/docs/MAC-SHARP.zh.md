# Mac M1 · SHARP 原厂模型复现（非商用独立研究）

- 设备：MacBook Pro，Apple M1，16 GiB。PyTorch 2.8.0，官方 Apple SHARP CLI，源码提交 aed6527499ef91cba3b54c18d49a870f25947190。官方权重 2,809,738,232 B，SHA256 94211a75198c47f61fca7d739ba08a215418d8d398d48fddf023baccc24f073d。断点续传后与独立云端原版 SHA 一致。
- 实际输入：[NASA S63-01755](https://www.nasa.gov/image-detail/amf-s63-01755/)，输入 SHA256 bc7fd12edba66394612a3749a1bbab10202bf659fac60d3eaa5a27f8c622bbf0，与 Linux 同图。无 EXIF 焦长，预测流程使用默认 30 mm 等效值，不是现场量测。
- 官方日志突破：设备 MPS，实际进入神经推理，保存正常，CLI 退出码 0。自动 CPU 回退未启用；上游实现明确在 CPU 处理部分协方差 SVD，不能表述为整个流程均使用 GPU。
- 本次命令执行约 180.14 秒，推理日志跨度 116.691 秒，不含权重下载。macOS 进程 RSS 最大 5,898,485,760 字节，峰值内存占用 15,085,169,792 字节（14.05 GiB，统一内存，不是 VRAM）。仅为本次测量，不与 Linux 的不同计时口径作百分比对比。
- 原生 PLY：1,179,648 个神经高斯，66,061,086 B，14 列逐元素通过有限性检查，7 个元数据段。SHA256 3d1040e890336bf940c65217feddb788d557c6eee5c6d7fe82dac57e120356f1。和云端产物同结构但哈希不同，不宣称数值完全一致；已有实渲画质附图取自云端参考运行，Mac PLY 未做同机位视觉复审。
- 只做单图科研推理。不是 360° 或骨骼资产，未部署在线后端。产品默认值、V5.1、main 和历史预览不变。没有现金或启智积分支出。Apple [模型许可](https://github.com/apple-aiml-research/ml-sharp/blob/main/LICENSE_MODEL)不允许产品开发或商用；本仓库不包含任何 Apple 权重、运行资产或私人照片。
