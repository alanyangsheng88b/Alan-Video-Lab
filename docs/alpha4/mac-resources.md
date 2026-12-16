# Mac · 真机探针与协同
实测 M1 8 核 CPU / 8 核 GPU、16 GB、macOS 26.6.2 arm64，Alanspace 存在、约 616 GiB 可用。Blender 5.2.0 LTS 后台 Python 3.13.13：默认立方体 Shape Key 顶点差 0.10000002，Cycles 仅 M1 Metal 96×96 单采样渲染完成 1.072s。FFmpeg 8.1.2：强制 h264_videotoolbox 不许软件回退，合成 1080p30 的 30 帧空输出耗时 0.31s。上述为小探针，不是角色性能及正式导出。受限 shell 的 Metal / VideoToolbox 首试失败，范围受控的 Mac 执行成功。
Python 3.14.7、Node 22.23.2、Chrome 159.0.8154.58、Safari 26.6.2 已安装；Ollama 本地目录响应有 1 个模型，未推理。未访问摄像头。旧 alan-roundtrip.glb 仅 23 骨/0 命名变形，非 V11.3。
云端负责架构、代码、CI 与 CPU 降级；Mac 在 /Users/apple/AI/Alanspace 下单开隔离目录，只读取经授权且 SHA 已确认的 V11.3 副本。Blender 使用 --factory-startup --disable-autoexec；Metal/WebKit 与授权摄像头分别日志记录；不上传动作视频，不读取私有文档，不破坏 Python 环境。用固定 seed/帧/机位脚本化批处理。真机不在线时云端完成其余门，保留真机行待测。记录实际 shell 秒数/硬件使用时长；没有可见的 Codex 账户耗用数值，不估成实际统计。

## V2：资源选择的实证
1d1d150 真机 Metal 900 帧完整成片用 77.68 s；云端软件渲染曾因挤占压力试验暂停。后续先用定点帧试片，Mac 才跑全片；禁止一边跑云端全片一边做 Chromium 压测。Mac 离线先做云端小样、保持质量门，不用挤压精度赶进度。跨环境传递只用授权的所有者私有路径与哈希验证；GitHub 不存私有项目、模型或凭据。
