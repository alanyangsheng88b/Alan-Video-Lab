# Alpha 15：本机普通话旁白

这是本机命令行功能，网页不会下载模型。默认仍为离线 eSpeak NG。另有两种通用合成音色可选，都不是大 A 本人录音或声音克隆。选题与脚本来自现有分镜模板；神经网络负责读稿，不负责撰稿。

## 准备一次

按[制作说明](alpha8-production.md)准备 Node、FFmpeg 和 ffprobe；输出 MP4 还需构建前端、安装 Chromium。使用 Python 3.11+ 的独立环境。**自己选择**下列一种模型，下载并解压到仓库外的本机目录。程序不会联网代劳，也不会把文本发给供应商。使用前请核对对应模型和转换包的许可。

- `kokoro`：[Kokoro v1.1-zh](https://huggingface.co/hexgrad/Kokoro-82M-v1.1-zh)，[声线 95 / zm_082](https://k2-fsa.github.io/sherpa/onnx/tts/all/Chinese-English/kokoro-multi-lang-v1_1.html)，24 kHz。[完整模型包](https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-multi-lang-v1_1.tar.bz2)，不是 int8 版。包 SHA-256：`b78e1ac42b852e839cceaafbe88f66806bf5860992d1d7b9a3f2ad1198427aed`。
- `melo`：[MeloTTS Chinese](https://huggingface.co/myshell-ai/MeloTTS-Chinese)，单音色 0，44.1 kHz。[转换包](https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-melo-tts-zh_en.tar.bz2)，本次下载实测 SHA-256：`e58351ed7149f290a54534538badd4077cdbe6fddc964b24d0bee870415d1514`。

## 生成工程和声音

```sh
python3 -m pip install 'sherpa-onnx==2.0.4' numpy
ALAN_VOICE_PROVIDER=melo ALAN_VOICE_MODEL_DIR="$HOME/models/vits-melo-tts-zh_en" \
  npm run film:produce -- ./melo-demo "用六秒讲解氮化镓"
```

默认 `ALAN_VOICE_TIMING=estimated`，使用能量包络与拼音估计口型。Kokoro 也支持这一模式。需要模型自己预测的词元时长时，使用配套原生适配器（`993d3ac` 的 `server/kokoro-durations.py` 与 `server/kokoro-alignment.mjs`）。缺少适配器或校验失败就报错，不会改用估算：

```sh
python3 -m pip install 'onnxruntime==1.22.1' numpy
ALAN_VOICE_PROVIDER=kokoro ALAN_VOICE_MODEL_DIR="$HOME/models/kokoro-multi-lang-v1_1" \
  ALAN_VOICE_TIMING=native ALAN_VOICE_SPEED=1.04 \
  npm run film:produce -- ./gan-take "用六十秒讲清氮化镓的原理"
```

- 新建输出目录。需要视频时在命令末尾加 `--render=1080` 或 `--render=720`。用自己的工程时设置 `ALAN_PROJECT_PATH`，省略提示词。
- 脚本最多 20 段，读法每段最多 180 字、总共 600 字。口播把 GaN HEMT 展开为“氮化镓，高电子迁移率晶体管”，把“栅压”读作“栅极电压”，保留自编字幕。未收录的拉丁缩写和数字需改写为中文。分号、换行和顿号用于分句。
- 语速 0.75–1.5，Kokoro 默认 1.04，Melo 默认 1。估算模式可按分镜加快至多 1.5 倍；原生模式不拉伸、不裁切，超长请缩短台词或提高合成语速。原生词元与同次 WAV 对应，六组口型仍是近似映射，不是真人音素强制对齐。
- 导入 `science60.json` 后将 `science60-narration.wav` 对齐 0 秒。另有 SRT 和 `science60-voice.json`：可核对每段实际读法、原始时长、变速比、合成模式与整轨响度。原生记录的哈希对应本次分段源 PCM，不是母带；重新合成不保证逐样本一致。

## 验证范围

云端 Linux CPU 使用真实权重，分别完成 6 秒 Kokoro / Melo 估算模式（−18.54 / −18.51 LUFS）；配套原生适配器完成 60 秒 GaN 版，8 段，48 kHz 单声道共 2,880,000 个样本，−18.57 LUFS、−1.96 dBTP。后一次命令耗时约 60 秒，未含视频渲染。不是 iPhone 或 Mac 实测。CI 仅验证无权重契约并保留原 eSpeak 有声渲染测试，不会下载神经网络或调用付费接口。

## 逐句控制语速（Alpha 16，可选）

原生 Kokoro 可以让提问慢一点、解释稍快一点。为**已经有五条旁白**的本地工程指定五个速率，例如：

```sh
unset ALAN_VOICE_SPEED
ALAN_PROJECT_PATH="./my-project.json" \
  ALAN_VOICE_PROVIDER=kokoro ALAN_VOICE_TIMING=native \
  ALAN_VOICE_MODEL_DIR="$HOME/models/kokoro-multi-lang-v1_1" \
  ALAN_VOICE_CUE_SPEEDS="0.86,0.96,0.95,0.96,1.02" \
  npm run film:produce -- ./new-take
```

列表按旁白起点排序，每段一个十进制数（0.75–1.50），用英文逗号分隔，最多 20 段。不要与整轨 `ALAN_VOICE_SPEED` 同时设置。增删或调整字幕顺序后，请同步修改列表。旁白条数不符、时长超出分镜、模型不符均报错，不会裁切或改用拼音估算。去掉列表即恢复原有整轨设定。

语速直接送入模型，同一次推理产生声音及词元时长，不对导出的声音二次变速。核对 `science60-voice.json` 中的 `cues[i].speed`（逐句合成速率）、`seconds`（原生秒数）和 `tempo`（原生模式恒为 1）。重新合成后请使用新工程与同次生成的 WAV。直接调用 Python 时可用 `"cueSpeeds":[0.86,1.2]` 替代单值 `"speed"`，此例需要两行台词。
