# 场景与动作库 UI Pro

独立开发分支 `feature/scene-motion-library-pro`，起点是已经交付的电影渲染版 `f4b06260`。预览采用独立私有 Site，不覆盖此前任何预览、`main` 或正式站。

## 三步创作

1. 在编辑器顶部打开「场景与动作库」。选电子实验室、科技演播室、教室、电子器件、简洁或自定义背景。自定义可选颜色，或打开本机 PNG/JPEG/WebP；图片在浏览器解码、缩小后随场景保存，不传给建模服务。
2. 选择动作。小卡片从真实蒙皮 Alan 模型拍摄，所选动作可在旁边的 3D 窗口播放、暂停、拖动进度、调整视角。待机、走跑、挥手、指向、讲解、思考等动作走编辑器的程序化 IK 与真实蒙皮，不是视频或切换静图。
3. 设置时长、速度、是否循环和首尾姿势。可将动作按顺序加入组合；2–5 项分配在整段时长内，至少每项一秒。添加同时建立可编辑的场景和 ALAN 两轨。遇到原片段自动使用之后第一个足够的空档，不覆盖原片段。一次撤销或重做同时影响两轨。

横屏是选景、选动作与现场预览、参数三栏；窄竖屏按步骤展示。科学 CAD、GLB/STEP、录制与收藏姿势入口仍使用原来的编辑器功能。库里的播放和镜头转动均不修改工程；电影渲染的四档质量与原始导出管线不变。

## 结构化操作

在已打开且有权限的本机编辑器中，使用 `window.alanEditor.motionLibrary`。该接口不开放任意 URL、脚本、远程监听或操作系统权限。使用 `describe()` 获取当前标识及合法选项；`plan()` 仅准备目标帧与新片段摘要，不修改工程；`apply(plan.token)` 检查当前版本与播放头再进行原子提交。两个轨道必须启用和解锁。

```js
const library = window.alanEditor.motionLibrary;
const {revision} = library.describe();
const plan = library.plan({revision, op:'insert', settings:{
  scene:'lab', motion:'explain', duration:6, speed:1, loop:false,
  startPose:'idle', endPose:'hold', color:'#122641', sequence:['wave','explain']
}});
// 显示 plan.start、plan.clips；用户确认后提交：
const result = library.apply(plan.token);
const afterUndo = library.undo(result.revision);
library.redo(afterUndo);
```

自定义照片必须由本机会话显式选择。公开 GitHub 的合成场景缩图和原有公开基线 Alan 用于可复跑测试；授权 V8 模型、声音与原工程仅进入同一所有者的私有站点。自然度是程序化动作上的改进，不代表新动捕、完整 ARKit 52 或苹果真机性能。
