# V4 TripoSR CPU/CUDA 对照 · 离线研究工具

这不是 GPU 调度器、启智授权凭证、线上生成入口或试验通过证明。**不申请机器、不提交任务、不操作账单或账户，不下载权重**。运行成功也不表示实例已回收。

## 先决条件

- 仅在已授权、只读、隔离网络的 Linux 环境使用。冻结 V3.2 修复基线 `e20df24869ffe96bac36d7628b55ee6491de46a4` 的 `triposr_cpu.py`、`prepare_source.py`、`assets.py`。调用原 `load()` 核验 TripoSR 代码树、检查点、分割网络和配置；不给服务器 API 增加任意执行入口。参考 [CPU 依赖及权重说明](README.md)，另建与当前驱动和 GPU 架构兼容的 CUDA 环境，保持两侧 PyTorch 主次补丁版本及其他依赖一致。CPU Docker 镜像不能用作 CUDA 镜像。
- 以下命令不分配资源。**在使用启智前**由外层 Compute Hub 和可信操作者核实资格、单卡实际报价、计费取整、排队与启动、保存和资源释放上界、平台强停和最高扣分。首测所有尝试合计最多 5 积分，余额至少保留 10，总计最多 50，现金 0。若平台硬限制、保存或结算任一项不明，禁止开机，不能用 shell 超时替代。实例已经分配也可能在空闲时持续计费。手动退出程序、CUDA 进程消失并非平台释放证据。
- 不把个人图片、密钥、机密模型或访问令牌放入代码、输出、日志或公开仓库。仅使用授权非私密测试输入，先核对来源和 SHA；禁止复用受试者私照。上传、工单、预约、预算、停止、审核与账单在脚本之外进行。
- 本脚本要求原仓目录层次，在 `server/character-reconstruction/provider` 下运行。每次单独进程，一个授权图片，一个全新私有输出目录，保存原始文件和环境摘要。人在两台机器操作时使用完全相同的源文件、线程数、采样档、脚本版本；`PY` 指向该环境的 Python 3.12，`SOURCE` 指向原图，`RESULTS` 指向 Git 和网站之外受控的持久化目录。

## 操作顺序

```sh
# 无需模型和 GPU 的离线契约测试。测试桩不是实测。
(cd bin && python3 -B -m unittest -v test_triposr_ab)

# A. CPU 生产基线。权重在其他目录时设置 ALAN_TRIPOSR_WEIGHTS。
OMP_NUM_THREADS=3 "$PY" -B bin/triposr_ab.py run --device cpu \
  --input "$SOURCE" --quality standard --out "$RESULTS/cpu"
```

**仅当上述外部限制全部满足，且已经由受信机制分配一张授权的 NVIDIA 卡后**，在离线 GPU 实验环境执行：

```sh
set -eu
umask 077
"$PY" -B bin/triposr_ab.py probe > "$RESULTS/probe.json"
OMP_NUM_THREADS=3 "$PY" -B bin/triposr_ab.py run --device cuda \
  --input "$SOURCE" --quality standard --out "$RESULTS/cuda"
```

先持久化原始 GLB、回执、授权与停止证据；无论成功或失败都须外层确保平台终止、释放和实际扣费对账。不要在算力实例上等评审。取回受控结果后离线比较：

```sh
umask 077
"$PY" -B bin/triposr_ab.py compare --input "$SOURCE" \
  --cpu "$RESULTS/cpu" --cuda "$RESULTS/cuda" > "$RESULTS/comparison.json"
```

## 判读

- `probe` 仅核实一个可见 NVIDIA CUDA 设备及已同步的 FP32 矩阵乘法，不读取模型。PyTorch CPU 版、ROCm、无 CUDA、不止一张可见卡、计算校验失败均非零退出；不会回落为 CPU。只对受信进程直接产生的原始文件做比较；哈希可核对文件一致性，并非数字签名或远程硬件证明。
- `run` 在请求的设备上执行实际编码、密度与纹理三平面查询，禁用 TF32。CPU 负责前处理、等值面提取、UV 排布与导出。计数须分别等于网格采样点数和实际有效纹理像素数。所有 GPU 时间都含相应同步和传输，不是纯 CUDA kernel 时间。`rssPeakKiB` 为 Linux 进程内存峰值，GPU 两项峰值只覆盖 PyTorch 分配器，不含其他进程或驱动开销。启动和检查耗时不代表计费时长。
- 每个运行目录保存静态外观 `mesh.glb` 和最终 `receipt.json`。缺回执、退出非零、输入/预处理哈希不一致、脚本/适配器校验失败、GLB 被改变或缺 GPU 实测信息均不可判为可比结果。保持失败目录供核查，重试请另建目录并重新核对预算。
- 任何通过的配对均保留 `billing: null` 和 `visualAcceptance: null`。另用相同焦距、距离、灯光、姿态、尺寸和四视角渲染，对脸部、头发、手指、服装、配件及侧面逐一人工审查。浮点数及 UV 排布差异可能改变字节哈希。没有动画、蒙皮、表情、Gaussian、真实不可见区域或更高相似度的自动证明。不可外推成本或替换生产默认引擎。
