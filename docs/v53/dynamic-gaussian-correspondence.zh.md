# V5.3 动态高斯对应 · 独立实验

## 本次实现

预绑定输入，而不是自动绑骨：每个高斯提供一个已配准网格、三角面编号（可补充显式第四顶点）、位于原始网格同坐标系的中心、线性 RGB、透明度，以及因子矩阵 A 的三列标准差轴。原始场景的各向异性协方差是 Σ=AAᵀ，不把原高斯替换成网格均匀采点。

- 先由 Three.js 实际求出目标形变，然后经过蒙皮；每个用到的顶点每帧只求一次。
- 三角面保留局部出平面距离，面外厚度按面积比开平方作为约定；它不是从缺少的真实视角推断出来的几何。四点模式用实际定向体积，不接收翻转或扁平四面体。
- 以 F = D_current · D_rest⁻¹ 构造局部梯度，再乘实际世界变换。输出轴 F A 保留拉伸和剪切，协方差 Σ′ = FΣFᵀ；法向量按逆转置变换，而不是直接套旋转。若只调用一般的世界矩阵更新，Three.js 附加绑定的蒙皮逆矩阵不会及时刷新，角色根运动会被重复应用；本实现明确调用 SkinnedMesh 的正确更新路径。
- 索引拓扑发生变化、对应物体离开角色、坐标非有限、几何退化、四点翻转、突变的条件数异常时，失效片元被赋零透明度并回报原因；恢复有效姿态后恢复输出。廉价条件上界不能判定时，改用精确奇异值判断；最大拉伸仍为 8 倍，最小仍为 1/8。不把上一帧伪装成有效帧。
- 与现有 in-memory WebGL2 渲染器所用轴、颜色和透明度字段兼容；为隔离验证，没有新增静态 PLY 导入时的“可动画”按钮，没有更改 AGB1 绑定和历史包格式。上限 32,768 点是 CPU 实验护栏，不是百万级实时动态承诺。

## 可复验

在安装仓库既有依赖后：

```bash
node --test apps/alan-character-studio/gaussian-correspondence.test.mjs
node --test apps/alan-character-studio/gaussian-{binding,renderer,appearance,package}.test.mjs
CHROMIUM_PATH=/path/to/chromium node tools/character-studio/qa-gaussian-correspondence.mjs
```

此次实测 7 项新单元测试通过（含 128 个独立仿射变换样本），15 项既有 Gaussian 回归通过。Chromium 158 WebGL2 / SwiftShader framebuffer 验证：人造 splat 从中性到表情变形时亮度质心横移 13.27 px，X 方向方差从 591.08 升至 954.58；再到骨骼姿态时横移 62.10 px，XY 协方差从 146.87 升至 388.44。故意破坏索引时提交 0 个实例、像素总和为 0；修复后当前帧读回矩完全恢复。没有外部网络请求。该实验验证了几何与着色消费，不验证照片相似度、头发细节或 macOS 的实时帧率。

## 从实验走向授权真人

1. 仅选授权清晰、自有或受试人许可的多视角采集。保留静态原高斯母版、相机、配准坐标和许可记录，不把旧 SHARP/NASA 探索资产交给产品。
2. 首先用尺度与方向明确的人工标志点、轮廓验证，将静态高斯配准到同一中性头部网格；耳朵、嘴内、睫毛/头发分别约束。按距离、法向及遮挡一致性打分，对应置信度不足时手工复核或保持静态，不自动捏造附件。下一单应绑定一小块授权脸颊/眼周并核验独立机位。
3. 保存带原 Gaussian/GLB SHA-256、坐标系和拓扑身份的对应文件；非索引网格的同缓冲原位重排不是当前运行时可判定的拓扑变化，必须靠上游对应/拓扑摘要校验防止。尚未实现持久 sidecar、自动配准、活体脸部重建、视角依赖 SH 外观旋转、遮挡/穿插碰撞、脸部细节重训或全身高保真动态。
4. 量化静止/眨眼/张嘴/转头的遮挡可信度、覆盖率、像素漂移、边缘破损与实际帧时间，再决定扩容。不要把示例的两骨骼调度或既有 65 骨骼、52 变形控件的网格，误报成新生成的真人可动画高斯。

## 商用路径筛选（未下载或运行第三方权重）

| 路线 | 核查结论 |
| --- | --- |
| 自有角色 + 自有/明确授权的多机位素材 + 独立高斯重建/显式绑定 | 推荐先做；原始代码无需外部头像权重，刚性/局部软组织已能独立验收，人物授权和分发仍需逐资产登记。 |
| FLAME 2023 **Open** | [官方 Model License](https://flame.is.tue.mpg.de/modellicense.html) 明确允许署名条件下商业用途，同时附专门的非色情、非假冒或误导等限制；它与同名非商用的 **FLAME 2023** 不可混用。纹理、遮罩、训练驱动、最终人物授权分别核验；不能假定 Open 权重与研究 ckpt 直接替换兼容。可作为条件候选，不是本次依赖。 |
| LAM / LHM++ | [LAM 权重条款](https://github.com/aigc3d/LAM/blob/master/LICENSE_WEIGHT) 和 [LHM++ 权重条款](https://github.com/aigc3d/LHM-plusplus/blob/main/LICENSE_WEIGHT) 都是 CC BY-NC 4.0。不能将代码仓库的开放许可证套给权重。 |
| GaussianAvatars / SplattingAvatar | [GaussianAvatars 仓库条款](https://github.com/ShenhanQian/GaussianAvatars/blob/main/LICENSE.md) 含 NC-SA；[SplattingAvatar 论文](https://arxiv.org/abs/2403.05087) 可作技术参考，既有研究实现、驱动网格与演示人物不复制到本文。 |
| UIKA / GAGAvatar 等 | [UIKA 资产清单](https://github.com/robbyant-research/UIKA/blob/master/install/prepare_assets.md) 明确单独取得 FLAME 2023 / FLAME_masks 等并区分训练才用的 DINOv3；公开发布不等于第三方权重全部开放。 [GAGAvatar](https://github.com/xg-chu/GAGAvatar) 也拆开了追踪器与 FLAME 等资产。未完成商用依赖链与所需硬件的逐项验收，不能纳入发布。 |
