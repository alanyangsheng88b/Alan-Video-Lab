# Sculta 教学件：复现和验收

三个样例使用本项目自己的尺寸和布尔配方。仓库中的 JSON 包含模型参数、Sculta-Pipe 源码和外部 `sculta-3d@0.4.6` 生成的 GLB、STEP、STL、PNG、SVG，每种文件分别记录 SHA-256。样例不含 Sculta 引擎、上游例程、个人素材或账号凭据。打开预生成样例无需启动 Mac；更改尺寸后，只有实际重新运行引擎的结果才是新的 CAD 文件。

| 预览数据 | 规格（mm） | 验证结果 |
| --- | --- | --- |
| [mosfet.json](../public/sculta-examples/mosfet.json) | 塑封体 10 × 9 × 4，脚长 13，脚距 2.54，安装孔 Ø3.2 | 整体 10 × 28 × 4，六个部件，238 个三角面 |
| [mosfet-long.json](../public/sculta-examples/mosfet-long.json) | 仅脚长变为 18 | 整体 10 × 33 × 4，六个部件，238 个三角面 |
| [flange.json](../public/sculta-examples/flange.json) | 法兰 40 × 20，厚 4，中心孔 Ø8，四个安装孔 Ø3.2 | 1 件、5 个通孔，676 个三角面 |

尺寸约定：上表器件的整体尺寸按编辑器 X/Y/Z 顺序。GLB 以米为单位、Y 向上；Sculta 输入、STEP 和当前 STL 坐标使用毫米、Z 向上（STL 文件自身没有单位标记）。对应的法兰 GLB 尺寸为 40 × 4 × 20 mm。

## 如何验证

在已安装应用依赖的仓库根目录，运行以下命令。第一组测试读取实际 GLB 网格，焊合渲染法线拆点后核对闭合边和孔数，并通过 OpenCascade 重读 STEP；第二组使用独立安装的 CLI 从参数重新生成并比对三个完整样例。命令要求 Node.js 和空白输出目录，不会替换已存在的样例。

```sh
node --test tests/sculta-mosfet.test.mjs tests/sculta-examples.test.mjs
npm ci --ignore-scripts --prefix server/sculta
out=$(mktemp -d)
for name in mosfet mosfet-long flange; do
  sample="public/sculta-examples/$name.json"
  node -e 'let {template,parameters}=require("./"+process.argv[1]).model;console.log(JSON.stringify({template,parameters}))' "$sample" \
    | node server/sculta/cli.mjs generate --out "$out/$name" || exit 1
  cmp "$out/$name/result.json" "$sample" || exit 1
done
```

## 几何和边界

- `src/sculta-mosfet.mjs` 定义 `body`、`tab`、`die`、`gate`、`drain`、`source`。先从塑封体背面减去散热片槽，再减去芯片凹位；两个切削工具多伸出 0.2 mm 以避开共面布尔面，成品没有因此留出额外缝隙。芯片位于内部，要用分解或隐藏塑封体查看。
- 在 Linux 云端对 64 种参数边界组合、2 个预设和 4 种中间值运行实际 `eval --unit mm --strict --scene --critique`。最终尺寸范围内六个部件均闭合、零非流形边，六对贴合面无体积交叠报告。引脚截面 0.82 × 0.48，取长 24 时引擎会报极端长宽比，因此上限设为 21。
- 示例用于解释封装结构，没有键合线、绝缘/热界面层或制造公差，不描述电气或热仿真。引脚顺序仅为本教学模型定义；实际接线与封装尺寸应以具体器件的数据手册为准。不要把三角网格孔壁当成精确机加工曲面。
