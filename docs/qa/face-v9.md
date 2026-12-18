# V9 面部回归检查

## 公开仓库

从干净的工作区运行。依赖使用锁文件，浏览器用 Playwright 的 Chromium 和 WebKit。

```sh
npm ci
npx playwright install chromium webkit
npm run typecheck
npm test
npm run build
npm run e2e -- tests/face-pro.spec.ts --workers=1
node tests/face-v9.probe.mjs --out ../portrait-public-new
```

公开测试使用仓库中的原版 65 关节角色，不替换为带假标签的 V9。该资产没有标准 ARKit 形变，只有平静、微笑可用；演示应禁用，直接写入眨眼操作也应被拒绝。浏览器测试读取画布像素，按正面、45° 和侧面切换真实镜头，要求暂停时间不变。它还覆盖手机尺寸下的分步添加、桌面拖动与裁剪、保存恢复、圈选嘴部后仅修改目标帧区间、审阅和回滚。使用视口或触控模拟不表示完成了真机测试。

## 仅在授权的隔离环境验证角色

不要将模型、工程、截图、测试追踪、录音或其下载链接写入仓库、CI 缓存和公开构建。需要可信清单给出的原始模型及相应工程 SHA-256；V8 配原工程，V9 配带表演种子的工程。输入均为仓库外本地文件。先建好私有父目录，输出子目录必须不存在。

```sh
umask 077
node tests/face-v9.probe.mjs --owner-only --articulation \
  --actor "$ACTOR" --sha256 "$ACTOR_SHA256" \
  --project "$PROJECT" --project-sha256 "$PROJECT_SHA256" \
  --browser chromium --out "$PRIVATE_PARENT/check-chromium"
```

换成 WebKit 时使用 `--browser webkit` 和另一新目录。脚本在回环接口启动源代码模块服务，通过浏览器 File 导入核验过的文件，**不会**把输入复制到静态服务目录。对两个模型运行同一版本的脚本和渲染器，检查：

- `expressions.png`：统一站姿，1.20 秒，固定正脸、无自动眨眼和视线漂移。以 352×352 像素逐个渲染可用预设。相同构图下检查两两差异，而不是对带标题的卡片截图做哈希。
- `angles.png`：逐行检查平静、微笑、大笑；每行是正面、45°、侧面。看帽檐和发际线、眉眼间距、眼睑闭合、脸颊高光、嘴角接缝、下颌及牙齿。
- `overlap.png`：大笑加眨眼、生气加惊讶、强笑叠加双唇闭合。检查混合前后口腔是否异常，并核对双唇闭合时下颌与唇部抬升是否被抑制。
- 可选的 `--articulation` 仅在授权环境生成 `articulation.png`：每行对应一种预设，六列依次为 aa、ee、oh、ou、mbp、fv。按 244×244 像素实际渲染 72 个 100% 峰值，要求目标口型保持 1、静音校正权重为 0，12 次双唇闭合时均不得叠加下颌张开和唇部抬升。这些是压力样本，不是新的录音。
- `summary.json`：区分形变字段、位移范围、渲染像素和语音权重。检查 12 种表情与 6 种口型共 72 种组合；对 5 × 6 秒的原讲解工程按 30 fps 逐帧调用真实人物混合器，逐一比较六个口型的最终值与按原口型曲线和语音增益计算的期望值。统计双眼闭合超过一半的帧数，而非眨眼次数。

对独立封装的私有构建，先在本机仅绑定 `127.0.0.1` 的 4173 端口启动预览，再在非 CI 环境复用该实例。将 Playwright 证据输出到专用、空白的私有目录；不要交给公开工作流。

```sh
# 终端 1
npx vite preview --host 127.0.0.1 --port 4173 --strictPort --outDir "$OWNER_STAGE"
# 终端 2
umask 077
ALAN_FACE_EXPECT_OWNER=V9 npm run e2e -- tests/face-pro.spec.ts \
  --workers=1 --trace=off --output="$PRIVATE_PARENT/owner-browser-new"
```

这项检查要求真实角色请求、清单路径与摘要一致、实际渲染器报告 V9，且 24 秒无声近景演示能暂停并在多个时间点独立定位。返回后原工程、表演数据及编辑游标必须保持不变。

**判读限制**：像素差异不等于人类能准确识别情绪。形变范围和抽样画面不能证明每一帧无网格自交。900 次姿态求值不是 900 帧成片编码，不验证中文音素识别或硬件帧率。分支 CI、隔离的本地构建与已发布的私有网站应分别核验。
