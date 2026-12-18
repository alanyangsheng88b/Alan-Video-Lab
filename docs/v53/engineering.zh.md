# V5.3 原生高斯工程记录

## 构建与复验

```bash
npm ci
npm --prefix tools/character-studio/spark-v51 ci
VITE_ALAN_UNIFIED_V51=1 VITE_ALAN_GAUSSIAN_V53=1 npm run character:build
node tools/character-studio/v53-native/make-million-fixture.mjs /tmp/fixture.ply
ALAN_SOFTWARE_WEBGL=1 node tools/character-studio/v53-native/qa-native.mjs /tmp/fixture.ply
```

GAUSSIAN_V53 明确 opt-in；只打开 V51 不走 V5.3。合成仪表夹具 1,180,000 点用于浏览器压力和像素回归，不是模型或真人质量。V5.1 对同一文件返回数量策略拒绝；新查看器区分解码总量和真实排序绘制映射。全局质量档保留高斯记录，以分辨率换实时速度；不是面部细节感知 LOD。WebGL2 不是 WebGPU。gzip 是无损存储格式，不代表低秩压缩或渐进显示。

## 隐私和兼容

导入和工作区副本在浏览器；必须明确保存才能入 IndexedDB，清除只删浏览器副本。重开需用户主动操作。副本保存取景、源上轴、画质和显示透明度，原始资产字节不改。静态预览没有生产 Worker 时，明确停止真实生成。隐藏工作区只停止绘制，不声称立即释放全部 GPU 内存。用户设备不足时明确拒绝，不将有损文件标成原文件。离线运行指自包含构建或本机已纳入缓存的页面；不是受认证私有预览自动允许完全断网刷新。

软件 Chromium 测试包括人物上传、混合显示、骨骼、表情入口、桌面及手机模拟窗、后端读写隔离、原始 GZIP 完整性；物理 Mac 和 Chrome 的 GPU 证据分别测量。合成动态协方差原型仅作研究验收，不自动附着到真实导入 PLY。

## 素材许可

- 人体重建实验：Digital Reality Lab 的 [HSRD-100](https://www.digitalrealitylab.com/blog/hsrd-100/)（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）。发布方说明参与成人已签署授权。加工：抽取同一姿势有限视角、去除多余元数据、删除背景、校正相机、筛掉具有不相干人物或明显摄影棚碎片的视角，并重建高斯。留出图不用于优化、初始化或选择初始点。仅验证视角保持，不做身份识别。
- 压缩技术对照：Dok11 的 [Bolton Priory](https://superspl.at/scene/56496eab)，作者页面 CC BY 4.0；原视频作者 David Pickup。1,710,551 个发布记录，原始发布的 SOG v2 已量化，建筑而非真人；独立实验入口不代表产品支持 SOG。
- 不使用 SHARP 产品依赖、生成物或模型。私人照片与私有 V11.3 母版不进入分支、预览或公开日志。

## 已验证的压缩入口

- V5.3 导入传统 gzip 封装的 SPZ v2/v3，含 SH0–SH3。严格核对点数、大小、扩展标志、坐标、旋转和实际解码/排序映射；超限或不支持版本拒绝。SPZ v4/zstd、SOG、多文件贴图均未开放。
- 原件为 SPZ 时，导出保留导入的 SPZ 字节，不会声称还原压缩前的 PLY。真实 HSRD 初版（经授权、静态、非最终画质）同一固定镜头共 21,106 条；原 PLY 3,209,137 B，无损 PLY.GZ 约 3.04 MB，SPZ v3 为 327,998 B。前景并集 PSNR 40.47 dB、RGB MAE 1.92/255 是对 **PLY 渲染** 的有损编码差异，不是对真人参考照的重建质量评分，也不适用于任何文件。
- 在 Chromium SwiftShader 实际验收这份 SPZ：排序绘制点数、Z-up、错误资产保持上次场景、显式 Save→刷新→Reopen→原样导出。未用该软件测试估算 M1 性能。M1 Chrome WebGL 2 / Metal 另实测 1,180,000 条诊断资产的原始 PLY 及量化 SPZ 全量绘制；它是非人物压力夹具。另用 120,000 条真人 SPZ 验证同一硬件视口。慢速拖动画面不能宣传实时 60 FPS。


## 单图入口和编辑边界

「人物重建」的单图神经高斯入口只连接 [经核验的同源推理节点](gaussian-local-worker.zh.md)，不替代历史 G4、TripoSR 或高斯文件导入。仅当服务器能力明确宣布可用才接受用户显式提交文件。产物在同一个原生视口打开，能旋转、缩放、校正源轴、调节整体透明度、保存浏览器副本和原样导出。它不提供真人分区域改点、绑定或动画。用 Chromium 和 Linux WebKit 手机模拟分别检验无节点/正常传输/原样导出；协议测试不是模型推理及人物验收。

多视角 Brush Mac Metal 训练的交付资产与单图模型结果必须分别标注。固定 7 个留出实拍的 512 像素前景指标从初版 21.94 dB / .568 上升至 5k 24.62 dB / .730；仍有头发和眼部柔化、鞋靴重影、手指不清。6k 局部帽纹增强但整体回落至 24.26 dB，候选未替换 5k。以上数字不用于单图路线质量判断。
