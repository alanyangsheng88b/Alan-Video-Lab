# Apple Silicon：TRELLIS v1 测试适配器

不附带模型、下载脚本会话、私有照片或 SHARP。基础要求：ARM64 Mac / macOS 14+（Apple Vision）/ Python 3.11+ / 原生 Metal / 经操作员校验的隔离运行环境。

- [TRELLIS v1 代码及微软许可证](https://github.com/microsoft/TRELLIS)，[固定权重版本](https://huggingface.co/microsoft/TRELLIS-image-large/tree/2476b8db9c8484a1bbd16772c24ff88890f2b19a)。
- [Meta DINOv2 with registers Large](https://huggingface.co/facebook/dinov2-with-registers-large)，编解码依赖的许可分别保留。不要用不带 registers 的 DINOv2 权重代替。
- [独立 MLX 移植固定提交](https://github.com/amirhossein-razlighi/mlx_diffuser/tree/a26b42aee4e31999dbb4429226b66d896d49e1d8)。CC0 只覆盖移植作者原创，不能改变上游授权。旧 PyPI 版可能缺这些实现，使用经审阅的固定提交及隔离环境。
- 先按固定版本和官方摘要验证原始权重；可用获授权的公开镜像传输**逐文件字节相同**的权重。离线运行移植的 `convert_trellis_checkpoint` 得到独立的五段目录，运行阶段禁止联网/自动下载。保留原始 SHA 和转换回执，运行用的五个转换后文件及配置另做本机 Pin。

```sh
swiftc -O foreground-mac.swift -o foreground-mac
# 提供转换后的五个 --weight，直接跑一张真实授权的图，记录回执。
/absolute/isolated/venv/bin/python run_trellis_mlx.py --input /private/authorized.png \
  --output /private/not-yet-existing.ply \
  --weight /private/converted/stage_a/model.safetensors \
  --weight /private/converted/stage_b/model.safetensors \
  --weight /private/converted/stage_c/model.safetensors \
  --weight /private/converted/stage_d/model.safetensors \
  --weight /private/converted/stage_e/model.safetensors
```

优先保留已提供的真实 RGBA 遮罩；对于不透明 PNG/JPEG，采用操作系统 Vision 最大前景实例。多人时可能选错；无法分离就报错。不是身份识别，也不声称分割已达到逐像素真值。原始图 SHA 与 HTTP 结果回执相绑定，EXIF 修正在本机转成独立临时输入。输入和临时遮罩不归档，不上传三方。

默认两个生成阶段各 25 步、seed 42。模型输出为静态神经高斯。采用与该 MLX 导出器一致的世界变换和 SH0 输出，但直接写入可被原生视口读取的二进制 little-endian PLY，避免 ASCII 文件开销。初始 `−Y` 是代码推导，部署前需用真实输出验证。保留全部落入支持尺寸范围的高斯；超限拒绝，不默默裁剪。单图看不见的角度均是模型推断，没有真实骨骼或表情。

查阅 `docs/v53/gaussian-local-worker.zh.md` 设置同源本地网页。先用 `make_trellis_manifest.py` 创建关闭状态的本机草稿，再根据授权和真实验证启用；默认模型未配置。模型初次启动数分钟属候选估计，网关实际超时需配置并验证。在确认来源和操作员声明前不要开放任何网络入口。
