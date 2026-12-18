# 让普通话旁白和口型共用一次合成的时间

适用于本机 **Kokoro 普通话预设男声 zm_082**。这是模型在合成这段声音时输出的时长，不是对真人录音做音素识别，也不是 Alan 的克隆声线。工作台仍使用原有的六个口型。模型含声调、标点、首尾等标记，不能把标记总数说成音素数。

## 环境

- Python 3.11+，已在 Python 3.12、NumPy 2.3.5、ONNX Runtime 1.22.1 CPU 上验证。Node 22+ 和本仓库依赖用于生成工程曲线。
- 自备 [sherpa-onnx 官方语音模型包](https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models) 中的 `kokoro-multi-lang-v1_1.tar.bz2` 完整精度版。验证过的压缩包 SHA-256：`b78e1ac42b852e839cceaafbe88f66806bf5860992d1d7b9a3f2ad1198427aed`。本工具另校验解压后的模型、词表、注音及预设音色四个文件。请遵循模型包和[原始模型](https://huggingface.co/hexgrad/Kokoro-82M-v1.1-zh)的使用条款。
- 工具不联网下载权重，不上传脚本和声音。它不接受用户声纹或任意模型。

## 合成和验证

在项目根目录运行，路径替换为已经解压的本地目录。旁白用规范汉字和中文标点，先把数字、缩写和易误读的术语改为希望听到的发音，例如「氮化镓」「栅极电压」。原字幕可以保持原样。

```sh
export ALAN_KOKORO_MODEL_DIR=/path/to/kokoro-multi-lang-v1_1
printf '%s' '{"lines":["妈妈，爸爸发光。"],"speed":1.04,"sid":95}' |
  python3 server/kokoro-durations.py --model-dir "$ALAN_KOKORO_MODEL_DIR" --output-dir ./spoken
node --test tests/kokoro-voice.integration.mjs
```

每行生成一对 `0.wav`、`0.events.json`，按 0、1、2 编号。限制：1–20 行、单行至多 180 字符、总计至多 600 字符、单行至多 509 个模型符号、语速 0.75–1.50。遇到未知字词、不同版本的模型或已存在的文件会报错，不会静默漏读或覆盖。再次合成同一句时音频可能不同，务必保留成对的原始文件。

## 接入现有工程

下例假定 `project` 为已通过校验的可编辑工程，`cue` 的起止时间为工程秒数。使用未改动的单句 WAV，先核对对应的口播文本再写曲线。

```js
import {readFileSync} from 'node:fs';
import {kokoroTrack} from './server/kokoro-alignment.mjs';
import {applyNarrationCue} from './src/narration-cues.mjs';
const meta = JSON.parse(readFileSync('./spoken/0.events.json','utf8'));
const wav = readFileSync('./spoken/0.wav');
const {speech,visemes} = kokoroTrack(meta,wav,cue.end-cue.start);
applyNarrationCue(project.clips,cue,speech,visemes);
```

把音频起点放在同一字幕起点，可以在句末补静音。不要裁掉开头、变速、另配音或把字幕估算值写回曲线。旁白超出片段时，延长片段或调整语速后重新合成。多个片段请按顺序写入并使用 `validateScene` 校验。摄像机、角色动作和表情轨道不由这个工具改写。
