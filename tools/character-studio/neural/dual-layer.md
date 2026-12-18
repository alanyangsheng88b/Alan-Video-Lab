# V3.1 双层网格验证：仅限上半身实验，不是通用自动绑骨

这里处理的是**已经生成的 TripoSR 表面**。V2.5 只提供骨架层级、指骨相对尺寸和两个动作的旋转增量，不输出或替换任何外观网格。实验与默认生成、上传 Worker 和生产导出隔离。本次**没有通过人物动画质量验收**。

## 复现方法

依赖：项目 lockfile、Node 24、Blender 4.3.2（带 glTF 导入及 NumPy）、Python 3.11+、Playwright Chromium。只处理已审核的本地自包含 GLB，保持输出目录私有；不要把外部任意 GLB 或 .blend 开放为服务器输入。

```sh
set -eu
umask 077
export OPENBLAS_NUM_THREADS=1
f=tools/character-studio/neural
tmp=$(mktemp -d)
# INPUT 指向上游神经重建文件；INPUT_SHA256 来自其可信生成回执。
: "${INPUT:?set INPUT first}" "${INPUT_SHA256:?set INPUT_SHA256 first}"
node "$f/rig-bridge.mjs" > "$tmp/rig.json"
blender -b --factory-startup --disable-autoexec -t 1 --python-exit-code 1 \
  -P "$f/dual-layer.py" -- --input "$INPUT" --sha256 "$INPUT_SHA256" \
  --bridge "$tmp/rig.json" --out "$tmp/experiment"
python3 "$f/check-dual-layer.py" "$tmp/experiment/audit.json"
node "$f/verify-portable.mjs" "$tmp/experiment"
for variant in "" "--native"; do
  blender -b --factory-startup --disable-autoexec -t 1 --python-exit-code 1 \
    -P "$f/render-dual-layer.py" -- "$tmp/experiment" $variant
done
```

Playwright 可通过环境变量 CHROMIUM_BIN 选择本地可执行文件，拦截请求只加载项目内的 Three.js 和本地 GLB，不向外发送模型。浏览器测试在每段动作的九个时间点读取实际蒙皮顶点，并截取位移峰值画面，不是实时性能测试。Cycles 前视和 45° 图为 384²、每像素 6 次采样的低成本缺陷诊断，不能作为成片质量。

输入约束：直立、正面、+Y 向上、+Z 朝相机、全身、双臂与躯干分离，单网格单图、浮点位置/法线/UV、32 位三角形索引及无节点变换。复杂道具、交叠、半身、侧身、异常正反面及深度歧义可破坏分区；参数化截面推断不是人体关键点检测。

## 数据流与门槛

1. 对原始 GLB 校验 SHA-256，保留坐标、索引、UV、法线、材质和内嵌图像数据。仅对副本焊接同位置接缝、减面为控制笼。根据躯干切片与手臂表面测地距离估计肩、肘、腕及关节中心。
2. 对控制笼按骨段距离分配权重并沿网格邻接扩散，每点最多四个影响。原生 .blend 使用实际 Armature → 低面控制笼 → Surface Deform → 原始高面外观。选择骨架后可在动作编辑器切换 experimental-explain / experimental-wave；控制笼默认隐藏且不渲染。
3. GLB 不携带 Blender 修改器。将最近控制三角形的权重以重心坐标转回原表面，保留原始 UV 接缝位置；追加标准蒙皮、逆绑定矩阵和两个适配于该静止姿态的旋转片段。不可直接套用 T 姿态的全身动作。
4. Blender 导入便携模型，在同一骨架上逐帧比较真实原生与便携形变；保存母版后再打开验证。两者必须都有实际位移、恢复静止首尾，且接缝误差 < 0.0001，最大逐点差异同时低于模型高度的 3% 和 0.03 个原始单位。这里不是实测人体米制精度。失败时仅保留 unchecked.* 调试文件，不生成可发布命名的资产，不得上传或改为默认。
5. 若存在显著扭曲、遮挡、错误手指或纹理污染，即使数值通过仍应拒绝用于正式动画。

## 实测与失败记录

- d02 144³ 轮廓修正、2K 可见面投影。输入 SHA-256 `57715984b28efdcb380e6a2754b13152aaec11926db3d3e157694b0f5be7396c`，GLB `ef619df321c10203930d057a026acfa6166d766080453c83270d353806148559`。14,712 外观三角形、2,200 控制三角形、65 个关节名，其中 22 个有直接非零顶点权重；两个片段只驱动躯干、头与上肢部分关节；**0 个面部 Morph**。重载后纹理哈希相同，静止几何最大误差约 1.8e−7，UV 接缝位置差为零。
- 每秒 20 帧，讲解手势 65 帧、抬手 49 帧（含首尾）。原生/便携最大顶点差分别为 0.00645 / 0.01525 个原始单位，后者约模型高度的 1.50%。独立 Chromium 158 / Three.js r170 实际 GLB 九点采样最大位移 0.07564 / 0.67544。数字表示**确实运动**，不是动作自然度。
- d01 投影网格：默认控制笼抬手时差异 0.03925，未通过。手动在独立目录用 `--control-triangles 3150` 重试，差异 0.02494，通过数值门槛；3,800 档反而触发 Blender 的 invalid polygons。d03 原生网格默认控制笼最大差异 0.01041。较密的笼子不一定更好。
- **视觉否决**：d02 眼镜不是独立几何，静止时原网格腕部前后方向有误，手背出现黑色条纹，抬手后尤为明显；肘部变细、手指合并，不能作为自然手势。未验证手指、脚接触、面部、布料、跨人物动作库或动态高斯同步；没有以空表情、隐藏几何或固定模板填充。尚无 Mac/iPhone 真机验收。
