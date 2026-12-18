# Alan 3D Character Studio V5.0 · Dynamic Gaussian Human Pro
## 第一阶段：验证资产表示与驱动，不替换 V4.2
基线：V4.2 私有 Worker 分支，`ca5d16ae37f2979022af33021a86791ba3e10833`。不修改 V4.2 入口、模型、上传服务或计算预算。样件原创且程序生成，未使用私人资产、受限权重、GPU 或商业生成服务。

## 本地启动
在本目录运行 `python3 -m http.server 8050 --bind 127.0.0.1`，访问 `http://127.0.0.1:8050/web/`（无需外部网络）。测试：`node --test web/binding.test.mjs`。浏览器验收脚本在 tests 下，设置 PLAYWRIGHT_MODULE 为可用 Playwright 安装路径，需本地 WebKit。渲染脚本产出可供 FFmpeg 编码的 PNG 帧。

## 架构和实做范围
网格状态（姿势、表情、部件）→ 当前三角面 → 局部重心中心/法线偏移与协方差 → 计算投影椭圆 → 同一机位比较 Mesh / 绑定高斯 / Hybrid。当前为 **CPU / Canvas 2D 正交投影参考实现**，采用深度排序与径向透明度，不是训练完成的 3DGS、WebGPU 渲染或正式的可微 rasterizer。三角面只能推断切平面形变，单位法线保留物体原本厚度。极瘦或折叠面剔除；尚无拓扑漂移、翻面修复和学习残差。保留隐私与硬件边界，浏览器仅保存状态，不保存或上传图像。导出 JSON 仅是实验状态。

| 工作室 | 交互 | 尚无 |
|---|---|---|
| 人物重建 | 同一个合成角色的正/侧/背视角、交互旋转缩放 | 任意图像输入、分割、回归盲测 |
| 高斯编辑 | 同场景三种表示、半径/透明度、数值状态 | 局部选点编辑、WebGPU、训练 |
| 骨骼绑定 | 骨架示意、程序姿势对照、步进检查 | V11.3 / 65 骨骼 / 权重绘制 / IK |
| 面部表演 | 特写、微笑、下颌、水平视线、眨眼 | ARKit 52、拖拽控制点、自然口型 |
| 服装编辑 | 上衣和胸针独立显隐 | 实际衣物接触、褶皱、衣料仿真 |
| 数字演员 | 迈步、挥手、屈伸，暂停、拖动、保存、实验 JSON | 双手动捕、原生 Video Lab 导入、多角色 |

## 下一阶段开放条件
1. 先用授权合成网格和真实 V11.3 **私人隔离副本**，校对关节、手指、表情的同一顶点 ID、蒙皮权重、拓扑绑定和 Blender 生产管线。不能把本样件当 V11.3。
2. 一套真实的多角度、许可清晰的数据，持出新视角，加入低成本暖启动对照；人工盲测普通、老年、卡通、复杂服装、眼镜。无受限权重。对训练与推理分别记录 GPU/CPU 时间、内存、显存、失败和成本；Compute Hub 未确认硬停限额时不启动启智任务。
3. WebGPU 后端和 WebGL 降级验证真实后端能力；监测持有帧时间、内存体积和不同浏览器；再做三种视图的真实角色 A/B，测走/蹲/转身/闭眼/口型/服装。
4. 为 Video Lab 做有版本的资产清单和 SceneIR 唯一时间轴接入；用同一角色在产品内构建、保存、重开及视频导出。做完前不标记集成成功。

## 研究边界（第一手资料；均未在本轮运行）
- [Gameable Engine](https://engine.gameable.com/)、[角色 WebGPU API](https://engine.gameable.com/api/%40gameable.character)、[Three.js 插件](https://engine.gameable.com/three/gameable-character)。开源引擎不等于开源数字人生成服务；插件与核心运行条件应分别核对。
- [HumanOrbit](https://github.com/otiek/HumanOrbit)：单图生成环绕视图和纹理网格，不是已核实的可拖拽面部编辑器；作者仅在 A100 80GB 测过，文档要求超过 48GB。
- [Tripo H3.5](https://www.tripo3d.ai/blog/tripo-h3-5)、[P2.0 重拓扑](https://www.tripo3d.ai/features/ai-retopology)、[积分](https://www.tripo3d.ai/product-doc/studio/getting-started/pricing-credits)：外部厂商功能与计费说明，未调用。
- [SplattingAvatar](https://github.com/initialneil/SplattingAvatar#license)：网格嵌入参考，CC BY-NC-SA 4.0；不引入代码及数据。
- [GaussianAvatars](https://github.com/ShenhanQian/GaussianAvatars#licenses)：绑定 FLAME；非商用约束，rasterizer 独立，不能直接作生产依赖。
- [HeadStudio](https://github.com/ZhenglinZhou/HeadStudio#installation)：MIT 仓库不代表 FLAME 2020 权重可商用；[FLAME 条款](https://flame.is.tue.mpg.de/modellicense.html)逐版本核查。
- [SuperSplat](https://github.com/playcanvas/supersplat)、[SplatTransform](https://github.com/playcanvas/splat-transform) 优先评估编辑/互操作；[gsplat](https://github.com/nerfstudio-project/gsplat) 是可研究的 CUDA 后端，不是现有 CPU 能力。
