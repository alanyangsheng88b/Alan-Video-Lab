# 制作步骤 5：普通话旁白

## 用户边界

- 六个标准模板（氮化镓、MOSFET、PCB、SiC、ADC、运放）可按字幕和镜头时长组合 **Kokoro 预制普通话男声**。不是 Alan 本人声音、克隆音色，也不是在线任意文本合成。自定义台词需导入授权录音，不能用相似句子、无声 WAV 或浏览器试听代替成片旁白。
- 本机拼接只按需获取同源清单与对应 WAV。先匹配整句字幕，再选在分镜内能放下的最慢原生语速。没有合适音频就提示延长镜头；不截词、不变调。长镜头中可能留有演示时间。下一次编辑或重排脚本后应检查并重新制作声音。
- 每句经同一次模型推理输出 PCM 和 token 时长，使用现有六个口型并按声能门限闭嘴，时间轴不使用二次估计。导入录音时只做本地音量分析、停顿和按字估算；**不是**语音识别、逐字强制对齐或原声核实。用户录音经浏览器解码并输出单声道 24 kHz/16 bit PCM，不保留原始元数据。最多 60 秒、24 MB，超出区间或无有效音量不写入。
- 人物更新、音轨与资产由原编辑器一次写入，提交前再查工程版本及轨道锁。模型和旁白资产仅部署到私有预览；项目仓库不提交模型包、用户录音或账号信息。

## 生成和校验

见 [本地 Kokoro 环境](kokoro-token-timing.md)。官方 [Kokoro v1.1-zh 模型卡](https://huggingface.co/hexgrad/Kokoro-82M-v1.1-zh) 及所用完整模型包均标注 Apache-2.0；[sherpa-onnx 对照表](https://k2-fsa.github.io/sherpa/onnx/tts/all/Chinese-English/kokoro-multi-lang-v1_1.html) 核对预设 95 / zm_082。使用仓库已有 SHA 校验的完整精度权重、词表、词典、音色和本地 CPU 推理，不打包或下载运行时权重。模型许可不能代替真人声音或录音授权。

```sh
# 仅在明确设置本地模型路径时运行；输出使用全新工程外目录
ALAN_KOKORO_MODEL_DIR=/path/to/kokoro-multi-lang-v1_1 \
  node server/build-production-voice.mjs /private/new/production-voice
# 模型输出存在随机性。独立审核新包后，显式在 src/production-voice-banks.mjs 新增版本和准确清单 SHA-256。
# 不替换原包摘要，也不得从网页参数、同目录声明或网络自动信任新摘要。
node server/check-production-voice.mjs /private/new/production-voice
node --test tests/production-voice.test.mjs
CHROMIUM_PATH=/path/to/chromium node server/probe-production-voice.mjs /private/new/production-voice
```

私有构建阶段将已校验的目录原样复制到私有站根目录的 `production-voice/`。浏览器对完整清单及每个请求的 WAV 验 SHA-256；脚本或音频拒绝后不进入编辑器。普通构建不会自动打包音库；也可本地导入授权录音。

### 单独封装到本人私有预览

无需人物 GLB 或示例项目。使用 Git 提交身份已写入、且经核验的构建：

```sh
node server/stage-stock-voice.mjs --owner-only DIST NEW_OUTPUT BANK_DIR TRUSTED_BUILD_INFO_SHA256
```

只将 `NEW_OUTPUT/overlay` 的 `production-voice/` 和 `licenses/` 发布到确认仅本人可访问的对应 **同一构建**。普通构建、公开站和源代码仓库不打包这些 WAV。版权说明含 Apache-2.0 文本和 Hexgrad / sherpa-onnx 来源，不包含权重、用户录音或私人样例。脚本拒绝未固定清单、额外文件和不合规 WAV；浏览器仅接受同源 JSON 与 WAV MIME，随后逐字节核验。权限验证仍须在部署端执行，`--owner-only` 不会设置访问权限。

固定的新回读资产：`kokoro-zh-zm082-recovery-01`，清单 SHA-256 `cc11016c518a5338200e8a5d28062d84c37b6938023ea005f926f46fe3fb7dc4`。这是对同一公开预设与模板的重新合成，不是原始音频逐字节恢复，也不是 Alan 本人音色。旧版本摘要仍受支持。

## 该版验收记录

- 32 句、56 个原生语速版本，共 10,679,681 字节；清单 SHA-256 `6ac69a821a9208fe64548ffde335a5c46e3747edfd1d1f6a375f37761e1f9252`。封装前只切除首尾可测静音，保留自然起收，口型时间按同一采样偏移裁切。六主题 × 6–60 秒整秒时长共 330 组选择均通过；这是时长和字幕匹配测试，不是 330 次观影或主观语音评审。
- 云端 Chromium 158.0.8127.0、真实浏览器模块、隔离同源路由：校验 7 份模板（氮化镓 6 / 30 秒、SiC 15 秒、其余各 6 秒），逐一解码成品 WAV 并检查每个讲解员的有效口型键；拒绝篡改音频、改写台词及过期分镜；48 kHz 测试 WAV 信号导入后时长 2 秒，发往第三方的请求数为 0。未据此声称在真机 iPhone 或 Mac 上验证。
