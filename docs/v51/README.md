# Alan 3D Character Studio V5.1 · 统一数字人工作室

## 继承与验收
默认入口由 V5.0 CPU 椭球实验改回原生 Three.js 工作台。六个分区共用当前生成角色、相机和动作；连接历史原生工作室不共享工程数据、撤销栈或时间轴。

| 能力 | 来源及状态 | 当前验收边界 |
|---|---|---|
| 照片上传、分析和生成 | V2.5 本地分析、独立几何，恢复 | 输入新合成 PNG，分析确认，生成和导出；非神经重建 |
| 分割与面部观察 | 原生 MediaPipe 本地固定模型，有原诊断降级 | 所有资源同源，实测无 POST；轮廓不是身份相似度 |
| 侧面与面部特写、2K 衣料 | V2.5 专业设置保留 | 辅助可见部位和衣料；不是多视角重建或整身 2K 神经纹理 |
| 网格、本机高斯、混合 | V2.2 AGB1 + V2.5 网格绑定 | 三模式及配套 ZIP 实测；不是训练 3DGS |
| 标准高斯 PLY | Spark 2.4.0 独立 WebGL 2 页 | 180 点合成格式夹具实测渲染、透明度和非法文件；不是训练资产，不收 SPZ/普通点云 |
| 65 骨骼、52 形变、动作 | V2.5 Three.js 独立角色 | GLB 41,096 面，Blender 独立回读 65/52；不是 V11.3 原模型 |
| V11.3 三档、精细骨骼编辑 | 原生历史工作室代码及独立入口 | Mac 只读确认中档 GLB，未找到完整锁定清单、其它档位 |
| 视频捕捉、双手、导演、IK/锁腕 | 原引擎保留，旧工作室入口 | 未移植为当前生成角色的同一工程 |
| 表情、下颌、服装显隐、动作播放 | 原 V2.5 工具按分区聚焦 | 实测界面操作；滤镜非布料仿真，未做动态皱纹 |
| 本机保存 | 同图外观方案及撤销恢复，保留 | 原图不存；不等于跨站项目恢复 |
| TripoSR CPU | V4.2 原生客户端和同源 Worker 协议 | 静态站无 Worker 时拒绝提交；客户端与实际运行分开验收 |
| Video Lab 入轨、语音与连续演出 | 历史独立原生接口保留 | 本轮 GLB 手动入轨并导出 2 秒视频；不是一键集成、音频口型或高斯入轨 |
| 高保真画质、WebGPU、训练动态高斯 | 后续 | 实验外观或设计图不代表达到画质门槛 |

## 数据路径
本机照片 → 分割／估计 → 人工确认 → 可编辑网格 → V2.5 WebGL → GLB 或 AGB1 联合包。
本机 Gaussian PLY → 64 MiB 上限及格式/长度/有限值检查 → 独立 Spark WebGL 2 视口 → 仅预览，无自动绑定。
私有神经重建 → 同源 /v1 探测、主动同意 → 已授权 V4.2 Worker → 校验带纹理 GLB。不要将管理令牌放入浏览器，也不能以缓存图片或样例冒充生成。未接 Worker 的静态发布只提供客户端入口。

## 开发与离线运行
1. 根目录运行 npm ci。再运行 npm --prefix tools/character-studio/spark-v51 ci，隔离渲染依赖。
2. 运行 VITE_ALAN_UNIFIED_V51=1 npm run character:build。没有开关时旧工作台保持原入口。输出 dist/character-studio。
3. 可选运行 node packages/alan-character-capture/vision-stage.mjs dist/character-studio 以校验并打包 MediaPipe；可传入已核对的本机模型目录。许可随产物 vision 目录。
4. 在 dist/character-studio 下以 localhost/HTTPS 静态服务启动。私有同源神经 Worker 详见 server/character-reconstruction/deployment/README.md；构建不包含权重、密钥或 V11.3 私有素材。
5. 本机运行 node --test tools/character-studio/spark-v51/ply.test.mjs。浏览器安装 Playwright Chromium 后，分别运行 tools/character-studio/qa-v51-upload.mjs 与 qa-v51-spark.mjs；可设 CHROMIUM_PATH。

验收顺序：真实交互与导出、授权素材几何/外观质量、真实设备性能、V11.3 和 Video Lab 全链路。UI 参考图仅为视觉目标。Spark 源码使用 MIT，第三方高斯数据、人物、模型权重和人体模板的许可仍独立判定。
