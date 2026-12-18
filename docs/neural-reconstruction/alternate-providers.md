# V3.0 候选引擎准入记录：SF3D 与 SPAR3D

**结论：两者均未进入实图盲测。** 在 Dot Linux CPU 环境，匿名读取模型信息成功；对下列各自的 `config.yaml` 与 `model.safetensors` 发起真实 GET（`Range: bytes=0-127`），共四次均为 HTTP 401，错误码 `GatedRepo`。没有代用户接受协议、传输测试图片或向推理服务付费。下载失败是权限结论，不是质量、CPU 速度或兼容性结论。未使用镜像或第三方权重。

| 候选 | 官方公告的权重大小（不是峰值内存） | CPU 路径 | 本轮判定 |
| --- | ---: | --- | --- |
| [TripoSR](https://huggingface.co/stabilityai/TripoSR) | 1,677,246,742 字节 | 同项目独立推理任务评估 | 独立 HEAD 确认可达，不能凭 HEAD 声称推理成功 |
| [Stable Fast 3D](https://huggingface.co/stabilityai/stable-fast-3d) | 4,024,289,892 字节 | [官方 CPU 说明](https://github.com/Stability-AI/stable-fast-3d/tree/ff21fc491b4dc5314bf6734c7c0dabd86b5f5bb2#cpu-support)，`SF3D_USE_CPU=1` | 等待授权，未实测 |
| [SPAR3D](https://huggingface.co/stabilityai/stable-point-aware-3d) | 7,326,949,440 字节 | [官方 CPU 说明](https://github.com/Stability-AI/stable-point-aware-3d/tree/fdc311b16809e6a8adc2f5a3407ebb3db1a95bd1#cpu-support)，`SPAR3D_USE_CPU=1` | 等待授权，未实测 |

## 为什么不是简单装依赖即可

- [SF3D 依赖](https://github.com/Stability-AI/stable-fast-3d/blob/ff21fc491b4dc5314bf6734c7c0dabd86b5f5bb2/requirements.txt) 包含 OpenCLIP、非 Darwin 平台的 GPU 版 rembg、重网格化包。无 CUDA 环境需要单独验证 CPU 版 ONNX Runtime 和抠图兼容性；不能把去背景 ONNX 化称为 3D 主干已加速。其目标包括纹理展开与原照光照分离，不自动提供角色级表情拓扑。
- [SPAR3D 依赖](https://github.com/Stability-AI/stable-point-aware-3d/blob/fdc311b16809e6a8adc2f5a3407ebb3db1a95bd1/requirements.txt) 含 OpenAI CLIP、AlphaCLIP、transparent-background。运行需锁定两个 Git 依赖及其可能的外部资产，不应在请求时动态下载。点感知几何推断并非骨骼驱动高斯。
- 上游两套 C++ UV/纹理扩展均涉及 PyTorch、C++ 和 OpenMP。[SF3D 启动脚本](https://github.com/Stability-AI/stable-fast-3d/blob/ff21fc491b4dc5314bf6734c7c0dabd86b5f5bb2/run.py) 与 [SPAR3D 启动脚本](https://github.com/Stability-AI/stable-point-aware-3d/blob/fdc311b16809e6a8adc2f5a3407ebb3db1a95bd1/run.py) 均接受 CPU，但参数帮助同时警告无 CUDA/MPS 时烘焙可能失败。[构建脚本](https://github.com/Stability-AI/stable-fast-3d/blob/ff21fc491b4dc5314bf6734c7c0dabd86b5f5bb2/texture_baker/setup.py) 有 CPU 扩展路径。只有真正完成 UV、纹理回读与表面渲染，才算通过，不能仅检查导入成功。
- 容量快照：本次 9 个可见逻辑 CPU、9.73 GiB RAM、无交换空间，磁盘工作区探测开始时约 4.4 GiB 可用、依赖安装期间降至约 3.67 GiB。约 4.87 GiB 的临时文件系统是 tmpfs，占用内存，不能与可用 RAM 相加。SPAR3D 单个权重文件已大于任一当时可用分区；SF3D 也缺少安装与中间文件余量。应为权重准备单独磁盘卷，单路串行、批量 1，限制工作线程与临时存储，逐段实测进程及机器峰值；不要把 README 中的显存数字直接换算为 CPU RAM。实际服务价格和运行时限不能由这些数据推得。

## 授权与复核

[SF3D 协议](https://github.com/Stability-AI/stable-fast-3d/blob/ff21fc491b4dc5314bf6734c7c0dabd86b5f5bb2/LICENSE.md) 和 [SPAR3D 协议](https://github.com/Stability-AI/stable-point-aware-3d/blob/fdc311b16809e6a8adc2f5a3407ebb3db1a95bd1/LICENSE.md) 均为 Stability AI Community License，不能按 MIT 批量分发。上线前需由授权主体核实适用范围、商用注册、关联方合计年度收入门槛（涉及 100 万美元）与分发署名等条款；各模型卡边界表述不完全一致，不能只凭简表判断。访问需授权主体自行在对应模型页同意相关条件和信息共享。若日后获得权限，密钥只交给服务器受控存储，不进入前端、仓库或归档。先锁定模型修订、完整下载并核验文件，确认数据处理和运行限额后再对同一批盲测输入测试，不计未运行引擎的虚构分数。

[原始记录](../../tools/character-studio/neural/stability-access.json) 由本次四个匿名响应、官方目录元数据与下载的六个上游源码文件摘要整理；模型修订与 GitHub 源码修订独立记录。访问受限时 Hugging Face 将对象的 LFS 摘要遮蔽，公开的指针 Git ID 不等于文件 SHA-256，故校验字段保持空值。TripoSR 项仅为另一条独立 HEAD 记录，完整推理以其实际运行报告为准。

复测 Stability 路径：在此目录用 Python 3.9+ 和 curl 运行 `python3 tools/character-studio/neural/probe_stability.py > fresh-access.json`。仅读取公开元数据与文件开头的授权响应，不追踪签名重定向。不读取本地账户或样图。遇网络问题时 `transportCode`、空 HTTP 状态或 `metadataError` 单独记录，不能解释为授权失败；多次复核中有连接超时。脚本报告不是推理结果，不自动将选项启用。

## 前景分割模型的独立核查

U²-Net 作者在[原始权重许可说明](https://github.com/xuebinqin/U-2-Net/issues/208)中确认已发布模型适用仓库的 [Apache 2.0](https://github.com/xuebinqin/U-2-Net/blob/master/LICENSE)，并指出 U²Net-P 使用的 DUTS 数据集条款需独立核查。不能把 rembg 的 MIT 代码许可当作所有模型权重的许可。此次复核的 [ONNX 发行文件](https://github.com/danielgatis/rembg/releases/tag/v0.0.0)为资产 85857953，4,574,861 字节。下载后 SHA-256 为 `309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8`，MD5 与 [rembg 指定摘要](https://github.com/danielgatis/rembg/blob/main/rembg/sessions/u2netp.py) 一致；GitHub 发行元数据未附单独的 SHA-256。模型保持服务端外置、不随网页和源码分发；不可据此宣称已完成 [ONNX 转换件商用与再分发审查](https://github.com/xuebinqin/U-2-Net/issues/409)。
