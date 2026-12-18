# Alan Character Studio V2.4 Alpha
The [official Tripo Studio tutorial](https://www.tripo3d.ai/zh/blog/tripo-studio-tutorial-english) distinguishes one-click creation from selective work. Alan uses that progressive pattern with its own shared design tokens. No Tripo account, image upload, paid inference or model was used.

## What the score means
Local image preprocessing separates an ephemeral silhouette, estimated camera-facing evidence and reliable visible feature boxes. Neither the mask nor the source image is serialized. Bounded candidate geometry updates are evaluated with a stable CPU orthographic raster on the same reference grid. The best qualifying candidate is retained; low-confidence views are rejected without a score. The review panel also captures real shaded models under a common editor camera. It is not a calibrated camera reconstruction, photoscan, perception survey, pose retarget, texture comparison or hidden-surface identity test. Render-time conservation checks and local edits preserve the rig, 52 active shape controls, actions and verified package formats.

## Bounds
The retained appearance remains independently generated CPU geometry plus optional mesh-attached Gaussians. No new neural model weights, source RGB UV bake, photometric light separation, exact video lip-sync, dynamic cloth training or arbitrary generated-character timeline ingestion have been activated. Copied shade/outline measurements never count as unseen identity. [Apple documents MPS](https://developer.apple.com/metal/pytorch/) for supported PyTorch operations; this branch did not run a neural provider or MPS/Metal on a physical Mac. Phone-layout checks are cloud browser emulation, not performance or Safari certification.

## Use
Open `/avatar/`, select a use case, generate, then choose **进一步优化相似度**. Observe the field-specific report and the before/retained view. Commands include “眼睛再大一点”, “刘海不要遮住眼睛” and “裤子再宽松一点”; they use bounded local controls. If a request includes unsupported texture/pattern reconstruction, the UI rejects it rather than silently approximating the whole request.
