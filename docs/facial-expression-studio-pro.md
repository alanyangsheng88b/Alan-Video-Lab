# 人物表情与口型 Pro

本分支基于场景与动作库预览 `c27418c723810a55fb2b9888b1d010ae967eaa5f`，不更新旧站、备份或 main。真实口型、配音、动作和 CAD 编辑沿用现有工作台。

## 使用

1. 打开人物表情，自动定位选中的 Alan 片段；空工程可显式添加讲解角色。看正面预览、拖动旋转、缩放或按播放试听现有旁白。
2. 从十二张真实模型表情卡选表情。调整强度、时长和进入/退出，未添加前只是草稿。点击原始/新效果可对照。
3. 添加后，时间线上出现独立表情片段；拖动、裁剪、更新控制或删除。重叠按表情层顺序混合；一项修改一次撤销。源片段不足时会限在当前 Alan 片段内。保存工程保留这些数据。
4. 手动关键帧、导入模型、ARKit 和字词级时间戳仍可从高级入口打开。录音停顿校准不是任意中文音频的精确音素对齐；使用已有旁白与现有口型对齐数据。

## 局部批注和本机编辑 API

工作台的「圈选批注」将现有批注画面定格在真实 Alan 面部近景。圈出对象，选择首末帧，写下例如「眉毛表情改为惊讶 70%」。审阅面板显示参数和可用画面对比，接受后才提交，可撤销。群组仅允许 all、eyes、brows、mouth，且实际绑定由当前模型控制。原始口型和导入面捕曲线保留。没有自动上传声音或接入新外部模型。

在授权的网页里：
```js
const f = window.alanEditor.faceStudio;
const {revision, clipId} = f.describe();
const draft = f.plan({revision, clipId, op:'insert',
  settings:{preset:'smile', intensity:.8, duration:2, entry:.3, exit:.3}});
const change = f.apply(draft.token);
f.redo(f.undo(change.revision));
```

规划不修改工程；应用检查版本和播放头。编辑、更新或删除可用 `faceStudio` 全程共用历史；标记编辑继续经 `alanEditor.brief/propose/accept/rollback`。各通道只会在真实模型已有、未被导入权重占用时混合。录音处保留已有唇齿、发音及下颌优先级。模型覆盖率是实际形变计数，不表示 ARKit 认证；未绑定的真实表情在 UI 明确标注。
