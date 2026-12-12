# 私有角色逐帧导出

用于在自己的设备上重现 16:9、1080p、30 fps、最长 60 秒的场景及字幕工程。与普通浏览器导出、`render:local` 并存。只接受已授权的单文件蒙皮 GLB（最多 20 MiB）及含角色的 JSON（最多 8 MiB），不把模型写进项目或网站。请使用可信的本地工作副本，准备好 Node 22、项目依赖、Playwright Chromium、中文字体、FFmpeg 和 Python 3。启动前先执行 `npm run assets:preview`。

将项目、模型及素材放在仓库外的私有文件夹。以下命令在仓库根目录运行；输出目录应不存在，父目录应已存在。只读本地素材，不连接语音服务。

```sh
node server/private-film.mjs ../private/film.json ../private/actor.glb ../private/pictures
python3 server/mix-voice-bed.py ../private/voice.wav ../private/score.wav ../private/audio
ffmpeg -n -framerate 30 -i ../private/pictures/f%04d.png -i ../private/audio/mix.wav -map 0:v:0 -map 1:a:0 -map_metadata -1 -vf "scale=1920:1080:out_color_matrix=bt709:out_range=tv,format=yuv420p" -color_primaries bt709 -colorspace bt709 -color_trc bt709 -c:v libx264 -crf 17 -preset medium -profile:v high -level:v 4.1 -g 60 -c:a aac -ar 48000 -b:a 192k -movflags +faststart ../private/film.mp4
```

- 角色通过回环地址上的本机会话加载，模型不能引用外部资源。导出工具不读取 JSON 内的媒体路径，拒绝未处理的音频或视频片段。改用单独的无音轨视觉工程及对齐的 WAV。
- 中断后重跑第一行。工具核对工程、角色、应用源文件和图片哈希。不要并发写同一个目录；切换字体、浏览器或依赖时使用新目录，避免不同渲染环境混用。
- 对齐到画面总长度的 48 kHz、16 位 PCM：单声道旁白、双声道原始音乐。每 10 ms 分析旁白能量，平滑后的音乐增益在 −2.5 至 −8 dB 之间。输出 `ducked.wav` 和 `mix.wav`。若已有处理过的音乐，不可再做一遍避让。脚本检查 PCM 削波，但仍应在编码后核对真峰值和音画时长。
- 此工具不生成语音，不检测外部真实音素，不自动将用户提供的录音与角色口型对齐。

回归命令：`node --test tests/private-film.test.mjs`，`python3 tests/mix-voice-bed.test.py`。
