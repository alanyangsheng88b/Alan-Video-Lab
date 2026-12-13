# Hybrid · 同片源历史对照与定点修改

## 同机位比较

在同一台 Linux 云端 Chromium 158 / SwiftShader，分别构建 Alpha 11 Physics Cinema `2aac281b249bf433d27eec37ecfd9375711f0f8d` 与 CAD Studio Pro `582fe179cac48151e4e0134ec9f27913ce979835`。代码和片源取自 Git，使用相同编辑器导出入口 `__alanRender`、1280×720、同一公开的原始 65 关节角色和同一 MOSFET 六件式网格。Alpha 11 不理解后来增加的 Sculta 参数；只移除此元数据，保留网格、位置、剖切和镜头曲线。这不是声称当年已有 Sculta 集成。

[原始 RGB 摘要](hybrid-history.json)的六对图像逐像素相同：封装、剖切、拆解（0.8、3.8、8 秒），原始 GaN 指向动作（片内 1.5、4 秒），原生 Three.js MOSFET 原理演示（片内 1.1 秒）。后两组的全片时间分别加 12、22 秒。场景文件和自然动作基础函数在两个历史版本中也相同。这不代表所有历史镜头都一样，更不能把模型细节少、人物站姿固定全部归因于底层引擎退化。

脚本在同一浏览器顺序读三个本地构建。新版本直接调用本版作者函数，在相同物件位置、CAD 网格、机位和拆解曲线上分别测工程、Three.js 与融合，允许新材质和光影。画面指标仅辅助定位：RGB 摘要使用完整画面；亮度用编码 RGB 的 0.2126 / 0.7152 / 0.0722 加权和，固定区域 x=[256,1024)、y=[120,648)，比较相邻像素梯度 ≥12 的数量及 ≥250 比例。边缘增多不等于质量更高。姿态指标在真实浏览器加载同一 GLB，独立调用每版的 `createPresenter`，同一固定目标，指向、讲解、展示、挥手各 6 秒 181 帧；记录骨骼累计路径和速度，按角色身高归一化。脚踝骨骼不是脚底皮肤接触证明。

## 重放

在三个分别检出的公开源码目录先运行 `npm install --ignore-scripts --no-audit --no-fund` 和 `npm run build`，当前目录为 Hybrid。只使用可信的本地源码，设置 `ALPHA11` 和 `CAD_PRO` 为上面两个版本的目录。

```sh
npx playwright install chromium
node tests/hybrid-visual.probe.mjs --history "$ALPHA11" --reference "$CAD_PRO" --candidate . --out "$(mktemp -d)/comparison"
node tests/hybrid-scope.probe.mjs --replay --out "$(mktemp -d)/review"
```

不提供 `--candidate` 时只比较历史版本。默认使用仓库原始授权角色；另选有权使用的本地 GLB 时使用 `--actor FILE`，输出须置于不公开的目录。旧引擎并不兼容所有新眼部节点；`--noGaze` 只关闭独立姿态采样的眼部追踪，不证明旧引擎支持新表情。不要提交帧图、人物文件或个人工程。亮度、阴影、速度等指标不代表真机或其他显卡。

## 人机交接

[真实任务和答复](../../tests/fixtures/hybrid-scope.json)由云端浏览器在工作分支组合构建导出，ChatGPT 实际阅读后返回 JSON，不是内置 API 或本地规则生成。F240 箭头指向已拆开的环氧塑封体，要求「七成透明」；结果为不透明度 0.3 而非示例 0.6。逐帧核验 F234–269 共 36 帧改变，剩余 324 帧不变。反向测试修改错误零件被拒；预览、拒绝、接受、撤销、重做及重新导入有完整工程对照。[本轮实测](hybrid-scope.json)的 build.commit 为空，因该次使用开发中的组合构建。CI 仅重放同一案例，校验目标和范围后换用新的批注 ID 与版本，无额外模型调用。去掉 `--replay`，程序会等候本次真实任务的独立回复，最长 10 分钟。
