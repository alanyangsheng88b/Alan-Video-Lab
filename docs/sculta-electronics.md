# CAD Studio Pro · 教学电子元件库

在基于参数的 TO-220 MOSFET 之外，新增九种独立配方。它们是用于拆解、测量界面和课堂动画的**原创示意模型**，不对应厂商料号、封装标准、推荐焊盘或制造数据。所有数值单位为毫米。切换到真实器件项目时，请以所用料号和封装版本的数据手册为准。

| 模板 | 可观察的结构 | 主要可编辑尺寸 | 限制 |
| --- | --- | --- | --- |
| gan | 薄封装、四个边缘焊盘、散热焊盘、顶片和芯片 | 体宽、高、厚 | 非真实 HEMT 电极布局 |
| igbt | 双孔底板、陶瓷基板、双芯片、盖板与引出端 | 壳体宽高、孔径 | 无键合或内部连线 |
| diode | 轴向管体、阴极环、两端引线 | 管体长度、直径、脚长 | 不模拟 PN 结 |
| resistor | 陶瓷、两端电极、带修调槽的厚膜 | 宽、高、厚 | 层厚经过放大，不推算阻值 |
| capacitor | 圆筒、顶盖槽、底塞、长短脚 | 直径、高度、脚长 | 不通过模型判定实际极性 |
| inductor | 开窗磁芯与三段环状铜件 | 磁芯宽、高、厚 | 三段环不是连通导线 |
| ic | 八脚外壳和定位点 | 体宽、脚距、脚长 | 省略弯脚和具体电路功能 |
| pcb | 四孔基板、两条走线和四个焊盘 | 板宽高、厚度、孔径 | 放大铜厚，无网络或布线规则检查 |
| connector | 四个贯通方孔、插针与定位凸台 | 脚距、脚长、绝缘座高度 | 非真实配合界面 |

## 验证与复现

`src/sculta-electronics.mjs` 给出几何与尺寸范围，`src/sculta-model.mjs` 编译出参数化 Sculta-Pipe。各模板的默认结果位于 `public/sculta-examples/<模板>.json`，含 GLB、STEP、STL、PNG、SVG、源程序、尺寸、稳定部件 ID 和逐文件 SHA-256。静态样例只有经过实际重算后才能作为修改后尺寸的导出件。主编辑器不需要在浏览器加载 Sculta 引擎。

在安装应用依赖后运行：

```sh
node --test tests/sculta-electronics.test.mjs tests/sculta-examples.test.mjs
```

这会核对尺寸变化与受影响的部件、旧样例兼容性、内置文件哈希、真实 GLB 导入、闭边和孔数，并经 OpenCascade 重新读取 STEP。GLB 为米、Y 向上；STEP 与 STL 按 Z 向上导出，STL 数值按毫米解释。OpenCascade 对圆弧离散化，仅对轴向二极管的 STEP 回读包围盒允许 0.01 mm 差异；这是测试容差而非加工精度。

独立 CLI 重算示例（Node 和外置引擎版本以服务目录锁文件为准）：

```sh
npm ci --prefix server/sculta --ignore-scripts
out=$(mktemp -d)
for id in gan igbt diode resistor capacitor inductor ic pcb connector; do
  printf '{"template":"%s","parameters":{}}' "$id" \
    | node server/sculta/cli.mjs generate --out "$out/$id" || exit 1
  cmp "$out/$id/result.json" "public/sculta-examples/$id.json" || exit 1
done
```

验证时对 9 个默认值及 80 种尺寸上下界组合运行外部 Sculta 0.4.6 的严格场景检查和装配检查。通过的是这些取样组合，不是全部可能的参数或工程可靠性验证。
