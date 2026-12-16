# V4 Gate A — GPU research / CPU delivery

Base: V3.2 assets and pipeline at `3d9cd8f`; CI-fix parent `e20df24`. No production cutover. One image may constrain the front but cannot verify occluded geometry. An imported GLB is not evidence of editable hair, expression maps, independent clothing, or trained Gaussian output.

## Admission gate for external compute

Zero cash, aggregate first probe at most 5 points, aggregate experiment at most 50, leave 10 in the verified balance. Exact offered price, admitted device, billed startup/release, platform hard runtime, no paid fallback, persisted output, stop verification and final billing are mandatory. A shell timeout is not a platform stop. The official OpenI [resource guide](https://openi.pcl.ac.cn/docs/index.html#/quickstart/resources) uses 6-minute billing and describes release delay. The [GPU debugging setup](https://openi.pcl.ac.cn/docs/index.html#/cloudbrain/debug/zhisuanGPU) does not document an enforceable short maximum. At a verified V100/A100 listing of 6/9 points per card-hour, a four-hour default potentially costs 24/36 points. Do not start it.

No OpenI submission, payment, or credit use is performed by this repository. SDK operations for files are distinct from compute scheduling; no scraping protected endpoints. An operator can seek a [bounded grant](https://openi.pcl.ac.cn/guide/index.html) separately, with explicit approval before disclosing project details. Use only original synthetic or cleared inputs for comparative experiments.

## Engine matrix (upstream evidence, not measured here)

| Engine | Upstream | Status |
| --- | --- | --- |
| TripoSR | [MIT code and weights; ~6 GB VRAM for a single default image](https://github.com/VAST-AI-Research/TripoSR) | Pinned CPU baseline; CUDA requires a real authorized device |
| Hunyuan3D 2.1 | [10 GB geometry, 21 GB texture, 29 GB full](https://github.com/Tencent-Hunyuan/Hunyuan3D-2.1) | No test; [specific license](https://github.com/Tencent-Hunyuan/Hunyuan3D-2.1/blob/main/LICENSE) requires deployment and redistribution review |
| TRELLIS.2 | [24 GB NVIDIA minimum; upstream tested A100/H100](https://github.com/microsoft/TRELLIS.2) | No test; capacity is not proof of supported kernels, V100 needs an alternative attention setup |
| SF3D/SPAR3D | Upstream gated weights | Not authorized or downloaded |
| Human-specific rigging, multi-view, expression, trained GS | Independent evaluations | Not eligible for automatic production claims |

The GPU and CPU comparison requires identical normalized inputs, checkpoint, voxel resolution, texture size, images and matched renders. GPU speed is not a fidelity gain by itself. Keep the CPU worker on the normal server; GLB/Blender/approved packages must open independently of OpenI. Upload, status, deletion, package validation and viewer tests are separate from art review.

## Gate A observed results

On the independent Dot Linux runner, the real authenticated HTTP worker generated the
repeated synthetic `h31a` picture in 29.722 s after 11.002 s worker readiness. Its
largest recorded process RSS was 2,474,324 KiB (~2.36 GiB), not whole-machine peak.
The pilot independently generated the same 683,908-byte GLB with identical SHA-256 in
31.388 s through artifact check. These different entrypoints are not a controlled
speed comparison. See the [HTTP receipt](cpu-loopback-receipt.json) and [CPU pilot receipt](cpu-pilot-receipt.json).
Anonymous downloads were denied; temporary input was removed by completion and
the operator delete removed the server result. No live hosting or cash cost claimed.

Blender 4.3.2 re-imported the GLB, rendered four matched azimuths, and reopened the
editable packed-texture .blend without any reconstruction service. ZIP
`bd031b5ed5513eef1707abe12f61592b460f1d5d86e30b15a6b55a2653879cbb` was
verified and extracted independently; the GLB matched byte for byte. Animation
preservation was tested separately on the existing public 65-joint Alan fixture,
not on the generated sample; see [Blender animation proof](blender-existing-rig-reopen.json).

A separate visual reviewer rejected h31a for high fidelity: near-planar face at
90°, a blocky inconsistent head/hair at 45°/180°, weak side-arm separation and
unverifiable back materials. Recognizable front hat/bag and color are real but do
not meet the profile or animation quality gate. This is a repeated diagnostic,
not a new blind population or a controlled version A/B. No GPU job ran, no
OpenI credit was debited, no paid service used, and the default remains unchanged.
