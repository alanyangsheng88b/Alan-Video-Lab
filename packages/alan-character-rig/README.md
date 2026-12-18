# Character Studio V1.1 · 骨骼与约束

编辑器和独立 SDK 共同驱动 GLB 的原始蒙皮骨架。所有旋转均为 **局部 XYZ 弧度增量**，目标点和反馈均在角色根坐标系，单位为米。场景中移动角色、旋转角色或切换相机，不需要重写 IK 数据。绑定层级、骨骼长度和母版文件不变。

```js
const snapshot = actor.getRig();
const hand = snapshot.joints.find(j => j.name === 'LeftHand');
actor.setBone(hand.name, [0.24, 0, 0]);
actor.setTarget('LeftHand', [0.18, 0.49, 0.07]);
actor.setPole('LeftHand', [0.42, 0.47, -0.10]); // 只指定肘方向，腕仍固定
actor.translateJoint('LeftHand', [0.002, 0, 0], 'local');
actor.setGrip('Right', 0.8);
actor.setGrip('Right', 0.1, 'Index');
console.log(actor.getGrip('Right', 'Index'), actor.getRig().constraints.LeftHand);
actor.setTarget('LeftHand', null); // 同时解除该肢体的 Pole
actor.mirrorPose();
actor.resetPose('T');  // 或 'A'、'default'
```

## 实现边界

- `getRig()` 从实际装载的 65 关节层级读取父子关系、位置和每轴编辑限位。指尖、脚尖及头顶末端标记不可旋转。关节限位是这个角色的编辑保护范围，不是人体测量数据。姿势、关键帧和动作剪辑共享同一次骨骼求解。
- 直接移动只允许手、脚、髋、头部注视点和肘膝弯曲方向，其他骨骼使用 FK，不允许拉长局部骨骼。手脚可达范围受现有两段骨骼解算器限制；重投影保持末端朝向。接近奇点时将 Pole 的影响平滑退回参考平面，没有上一帧依赖。
- 脚踝参考高度来自现有鞋底。编辑腿脚时，额外测量已蒙皮的鞋底顶点，避免旋转后鞋边入地。地面为角色局部 Y=0；这不是任意地形、鞋底碰撞或全身自碰撞求解器。全身镜像依据左右不同的绑定旋转变换进行，固有左右尺寸差异不会被强制拉伸抹平。
- 抓握由手掌、食指和小指在绑定姿势中的相对方向计算轴线，控制近、中、远三节，读数来自实际指关节转角。没有基于特定道具的力反馈。
- `LeftArmPole`、`RightArmPole`、`LeftLegPole`、`RightLegPole` 是新增目标键。发布到旧版仅支持六个目标键的调用方，请使用烘焙 GLB 或随包 V1.1 播放端；不要将含这些新键的工程冒充 V1.0 数据。

## 验证

```sh
node --test tests/one-character-rig.test.mjs
node packages/alan-character-sdk/check-private.mjs "$PRIVATE_CHARACTER_DIR"
```

第二条仅在具有已授权的四个资产且能通过校验时运行。仓库、测试夹具和公开 CI 均不应包含私有 GLB。

本轮云端 Node/Three.js CPU 实测（不是 Mac、iPhone 或 GPU 渲染验收）：

- 经过真实 G4 Low / Medium / Closeup 和 V11.2 四档加载，固定左腕并移动 Pole，肘部位移约 126.45 mm，腕部位置误差小于 0.001 mm；右膝位移约 47.59 mm。不可达目标下，被测臂、腿各两段长度偏差小于 0.001 mm。
- 验证了双手独立、单指松开、镜像、A/T/默认姿势、对照资产、根节点变换、已打关键帧的保存和重开。体态过渡中插入 T 姿时曾观察到约 167 mm 的腕部高差；按插入后的实际动作源重新计算，静态过渡和行走片段两种复测差值均低于 0.001 mm。
- 仅使用踝部中心会导致部分鞋边入地 3.85–15.83 mm。修复后对三个原失败姿态及两侧脚踝各 50 个角度样本做实际蒙皮包围盒复核，测得最大下穿小于 0.001 mm。并非对所有姿态和装配组合的穷举。
- Medium 单个运行实例连续 120 次左腕目标更新与快照读取，样本 p50 约 1.65 ms，p95 约 2.72 ms。无浏览器绘制、资源下载或触屏延迟；该样本不代表设备端帧率。
