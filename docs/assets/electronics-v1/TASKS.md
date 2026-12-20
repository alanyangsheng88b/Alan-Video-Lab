# P0/P1 工程任务与发布验收
状态：阶段一候选；下列运行门禁均未验收，基线原有验证不代替新版。本包包含实际 SVG 布局、HTML 交互和高保真界面参考；里面的旧版 ESP32 静态渲染仅作为历史视觉参考。

| 任务 ID | 需求 | 验收 ID / 证据 |
|---|---|---|
| EAL-T01 统一目录 / 双解析及错误状态 | R01–R02 | EAL-AT01：新目录不出现旧两条；两份历史 fixture 原 ID/版本/SHA 原样打开、保存重开、时间线播放及导出视频像素复核；篡改/越权/缺文件不得插入或导出错误替代品。 |
| EAL-T02 通用模型与装配/知识 / 同帧多实例 | R03–R06 | EAL-AT02：按部件点击与双语/端口/来源联动；实体单位与显示倍率测试；依赖环、缺子件、跨权限拒绝；两个版本的独立动画无相互影响，资源按预算回收。 |
| EAL-T03 统一正式 ESP32 | R01–R07 | EAL-AT03：冻结 WROOM-1 PCB 天线版本与原理图 rev；原厂外形、位置、引脚、GPIO38、板级内部可见结构逐项对照；旧展台对比真实镜头。芯片内部、层叠和走线未证实不称实物。 |
| EAL-T04 平面 NMOS 与沟槽硅 MOSFET | R03–R07 | EAL-AT04：横向/纵向导电路径各自正确；剖面、栅压动画测试，标出教学结构和非等比。 |
| EAL-T05 MLCC 与铝电解 | R03–R07 | EAL-AT05：MLCC 电极交错对应端头；电解阳极氧化膜、阴极集流与极性正确；充电演示不显示电子穿越介质。 |
| EAL-T06 金属膜与厚膜贴片 | R03–R07 | EAL-AT06：膜/陶瓷及端电极准确；螺旋切槽不是绕线；已识别系列和型号的规格与教学温升分离。 |
| EAL-T07 统一工作台与全链路 | R01–R07 | EAL-AT07：每个正式条目搜索→360°→结构→部件/属性→拆解或剖面→原理动画→插入→编辑→存储/重开→1080p 导出并读取帧、音轨（带声工程）；Chromium/WebKit 桌面/移动尺寸；实际 iPhone 单记；渲染截图与证据。 |
| EAL-T08 云端归档与回归 | R01,R07 | EAL-AT08：新环境冷读回全部 SHA，Mac 不参与；Alan V11.3 12 表情/动作、剪辑、音频、字幕、九行、导出、原引用身份，精确 SHA CI 和验收通过后才申请切换统一入口。现场验证与浏览器模拟分别记。 |
| EAL-T09 P1 | R02–R07 | SiC、GaN HEMT、薄膜电容、碳膜电阻、绕线电阻、多层 PCB，逐项沿用 AT02 / AT07 / AT08；额外核实 SiC 结构、2DEG、膜结构、绕线分布效应与 PCB 叠层出处。 |

进场顺序：先 R01 兼容门禁，再做正式 ESP32 单项闭环，以沟槽硅 MOSFET、MLCC、金属膜各自检验结构、层级、材料和模型复用，按表补足其余 P0。无阶段二发布动作。候选不加入公开资产目录，无需更换统一入口或更改旧预览。后续 verified 只接受真实工程和浏览器／导出证据。

### 资料 / 教学边界
- [Espressif v1.1 指南](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s3/esp32-s3-devkitc-1/user_guide_v1.1.html)；[原理图](https://dl.espressif.com/dl/schematics/SCH_ESP32-S3-DevKitC-1_V1.1_20221130.pdf)。正式资产仅一套，锁 WROOM-1 PCB 天线；WROOM-1U 是另一个料号变体，不共用同一个外观。
- [Toshiba N 沟道工作机制](https://toshiba.semicon-storage.com/us/semiconductor/knowledge/faq/mosfet/how-do-n-channel-mosfets-work.html)；[Toshiba 结构对照](https://toshiba.semicon-storage.com/us/semiconductor/knowledge/faq/mosfet/what-types-of-structures-are-there-in-mosfets.html)。平面 NMOS 采用四端横向增强型教学单元；沟槽型采用竖直硅功率单元、侧壁沟道与背面漏极。无私有实测，不定制工艺尺寸、Vth 或电流。
- [Murata MLCC 结构](https://www.murata.com/en-global/support/faqs/capacitor/ceramiccapacitor/conf/0001)：以 GRM188 封装系列为参考候选；内部无确证层数不标实物。采用通用端电极与介质剖面。
- [Nichicon 电解技术资料](https://www.nichicon.co.jp/english/products/pdf/aluminum.pdf)：湿式径向教学结构；氧化层是电介质，电解液作为实际阴极接触，阴极箔用于集流；纸隔离层不要标为主要介质，安全阀随系列核验。
- [Vishay MRS16/MRS25](https://www.vishay.com/docs/28724/mrs16m25.pdf)：金属膜轴向电阻，螺旋刻槽是膜缺口，不是电阻丝；具体色环与标称值随料号。
- [KOA RK73H](https://www.koaspeer.com/products/resistors/general-purpose/rk73h/)：1J/0603 候选，基板、膜层、内外端电极与保护层分别显示；修调形状没有型号级证据就不指定。

> 原型仅供历史参考；以 [原位集成契约](../../../openspec/changes/standardize-electronics-library/in-place.md) 为准，不开发独立编辑工作台。
