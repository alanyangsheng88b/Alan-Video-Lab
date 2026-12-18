# V5.2 重建研究：静态外观、可编辑网格、可动画高斯分开验证

V5.1 已发行界面不变。本分支增加离线数据工具与研究证据，不托管推理、不加入第三方权重、不消耗积分。数据工具与模型无关；不能用于把普通点云或网格采样伪报为训练结果。

## 四条路线与放行标准

| 路线 | 算法／资产 | 什么结果才算通过 |
|---|---|---|
| 快速可编辑 | V5.1 本地照片辅助 G4 兼容或独立几何；TripoSR 走私有同源 Worker | 本机模型的 65/52/动作读回与 TripoSR 的静态带纹理 GLB 分别验收，不混同 |
| 单图神经高斯 | Apple SHARP 可作为独立非商用科研对照 | 官方固定模型实际生成 PLY、近视角画质、原始预测与有损显示版分开；不验证 360° 遮挡背面、语音或骨骼 |
| 多视角高斯 | Brush／OpenSplat 读取已标定的相机、图像，部分流程还需稀疏点 | 真正训练、至少一个未参与训练的视角；保存数据许可、标定与提交哈希 |
| 可动画高斯 | 头部优先评估 UIKA/LAM；全身优先评估 LHM++ | 固定同一批粒子在多个姿态下可以回读并按相同绑定变化，不只输出多个静态 PLY |

## 技术与数据许可
- Apple [SHARP 代码与说明](https://github.com/apple-aiml-research/ml-sharp)区分预测（CPU/CUDA/MPS）和原厂轨迹渲染（CUDA）。[模型条款](https://github.com/apple-aiml-research/ml-sharp/blob/main/LICENSE_MODEL)仅允许特定非商用科研用途，并排除产品开发或商业产品/服务使用。本分支不包含 Apple 模型、预测代码、发行服务或默认后端；实测只用于独立科研比对。
- [Brush](https://github.com/ArthurBrussee/brush) Apache-2.0，训练素材和已训练资产另查许可；[OpenSplat](https://github.com/WebODM/OpenSplat) AGPL-3.0，部署/分发前需评估义务，未引入正式依赖。
- [LHM++](https://github.com/aigc3d/LHM-plusplus)公开的 700M 8 视图最小显存 8 GB 是作者说明，非本次硬件测得；官方安装 CUDA 12.1。试验建议 16 GB VRAM、32 GB RAM、30 GB 空盘，后三者为工程余量。原厂[权重条款](https://github.com/aigc3d/LHM-plusplus/blob/main/LICENSE_WEIGHT)是 CC BY-NC 4.0。
- [LAM](https://github.com/aigc3d/LAM)依赖 CUDA 和受独立条款限制的人像组件，[资产许可问题](https://github.com/aigc3d/LAM/issues/111)不可忽略。[UIKA](https://github.com/robbyant-research/UIKA)自研权重为 MIT，仍需核查依赖 FLAME、DINOv3、VGGT 的许可且需要 CUDA。
- [GaussianAvatars](https://github.com/ShenhanQian/GaussianAvatars/blob/main/doc/installation.md)要求 Compute Capability ≥7.0、11 GB 显存和跟踪流程；[SplattingAvatar](https://github.com/initialneil/SplattingAvatar)作者实验用 RTX 3090 24 GB。两者非商用部分不引入生产。
- 引用的官方公开模型、体验状态或标称显存不等于现场成功。免费算力要真实额度、硬停与总预算，不通过就不启动。

## 离线工具
- 使用 Python 3.11+ 和 NumPy，运行 python3 -m unittest discover -v。
- python3 gaussian_viewer_ply.py source.ply viewer.ply --subsample --max-points 600000 --opencv。默认不抽样。OpenCV 转换为绕 X 轴刚性翻转，旋转位置与各向异性高斯四元数；不改尺度或 DC 颜色。含高阶 SH 时拒绝该轴转换。抽样是有损显示副本，始终保留原始 PLY。转换报告含输入/输出 SHA256、数量和处理边界。
- python3 align_landmarks.py verified-pairs.json --max-error 0.015。输入是 splat 和 mesh 两组对应的三维点；仅返回正定姿态的相似变换、残差。默认检查共面、反射、高误差，未自动定位人物、未重新绑定三角面或骨骼。
- viewer_import_test.mjs 对发行的原 V5.1 Spark 本地页面做 WebGL 渲染回归；浏览器路径经环境变量传入。测的是导入和像素变化，不等于真实硬件 GPU 性能、身份质量或变形正确。
- 有真值、多视角标定且相同机位再算 PSNR/SSIM/LPIPS；只有单张输入时，不用其他角度生成结果自证。
