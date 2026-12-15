# Alan V3.0 · CPU 神经重建实验

V2.5 基线：`5262e05a37696dd8e9e4233f5370d200f4d44c40`。这是单视图、有 UV 的**静态网格**试验，不能当作正式数字人发行版。保留 V2.5、main、正式站和旧预览。未获授权不启用付费服务。

## 从输入到文件

1. [独立上传页](../../apps/alan-neural-lab)显示真实服务能力、输入保留方式和结果 TTL；默认不上传。连不上服务时禁用，不复用 V2.5 或预生成模型。
2. [Linux Worker](../../server/character-reconstruction)单人私用，需在信任边界内由同源认证网关注入服务端凭证。以真实进程阶段反馈、限制输入及并发、支持取消和结果删除。不会从用户图像访问外部服务。
3. TripoSR 的 CPU 适配器使用校验过的官方 MIT 权重和本地模型代码。透明主体或 CPU U²Net-P 前景分割 → PyTorch 将单图编码为三平面场 → 分块密度提取 → marching cubes → xatlas → 对神经颜色场采样并烘焙 UV → 嵌入纹理的 GLB。没有借用 G4 的头、身体、服装或颜色参数。
4. 输出保留原生 GLB 和独立 Blender 审核工程。配件与身体可能粘在同一壳上，未自动拆件或重拓扑；UV 是实际图集，不是原图的逐像素投影或物理材质分离。

## 环境及边界

- Dot Linux、Intel Xeon Platinum 8573C、9 个可见逻辑 CPU、9.7 GiB RAM、无 swap、无 CUDA 设备；Blender Headless 4.3.2、PyTorch 2.8 CPU。实验一般使用 3–4 线程。磁盘约 20 GB，开始时可用 4.4 GiB；`/tmp` 是内存盘且此环境不持续在线。
- TripoSR 官方权重 **1,677,246,742 B**，本地 SHA-256：`429e2c6b22a0923967459de24d67f05962b235f79cde6b032aa7ed2ffcd970ee`。来源 [官方代码](https://github.com/VAST-AI-Research/TripoSR)、[官方模型版本](https://huggingface.co/stabilityai/TripoSR/tree/5b521936b01fbe1890f6f9baed0254ab6351c04a)；Python 适配器固定摘要 `93ec2ec7ee4889e6f903d47819e9c5179abda1dca4d2cb31ee3dc23c47d7b84e`。
- U²Net-P 经 ONNX Runtime 跑在 CPU，**不是**把 TripoSR 转成 ONNX；未实测 TripoSR ONNX 转换或量化。原始权重和所有输入不纳入 Git。
- [SF3D 和 SPAR3D 的实测准入记录](alternate-providers.md)：官方权重及配置匿名请求均返回 `401 GatedRepo`，没有绕过。未运行也没有做性能、成本或质量排名。TripoSR 是目前唯一实跑 Provider，不是横评获胜者。
- 本轮未调用付费 API、未租 GPU。没有 24/7 托管报价或成本实测；本机计时和内存见数据记录。Docker 提供构建配置，当前 Dot 无 Docker 客户端/服务，未声明已验证镜像。
- 此阶段停止于原生 Mesh 的真实外观。丢失眼镜、粗糙人脸、侧视肢体姿势偏差等未过门槛，不安装虚假的骨骼／ARKit／布料／3DGS。V2.5 自身的已验证动画与高斯功能不变。

## 高斯不是当前质量补丁

[SplattingAvatar](https://github.com/initialneil/SplattingAvatar)把可训练高斯关联到可变形表面；[GaussianAvatars](https://github.com/ShenhanQian/GaussianAvatars)以可绑定的脸部模型驱动高斯；[OpenSplat](https://github.com/WebODM/OpenSplat)提供 CPU/GPU 路径，也依赖适用的多视角与相机/场景数据。三项源代码只作为后续方案参考，本项目没有在本轮图像上训练或测出动态高斯。即便以后提供程序化三角面采样，也应与图像优化 3DGS、时序优化 4DGS 分别标注。

## 复验

按 [Worker 使用说明](../../server/character-reconstruction/README.md)和 [评价方案](evaluation-protocol.md)复验。普通 CI 不下载模型和私有测试输入；证明学习模型有效的数据由真实 Dot CPU 运行产生，不是 stub 队列测试。

已复验的完整 20 张开发插画＋10 张冻结后独立插画、另 2 张匿名授权成人照片见[测量数据](cohort-report.json)。原图与盲测资产未纳入公开仓库。所有 30 份插画 GLB 都经过独立结构校验；输入结构与纹理通过不等于身份通过。参见[两组姿势不同的同图对照与是否发版的判定](visual-gate.md)、[盲测摘要](holdout-summary.json)、[盲测人工抽查](review-aggregate-safe.md)和[Blender 审核](blender-review.md)。
