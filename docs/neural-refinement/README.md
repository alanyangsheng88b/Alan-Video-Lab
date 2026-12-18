# V3.1: fidelity and deployment results

**Release decision:** do not replace V2.5's editable character or V3.0's default raw provider. The owner-only gallery is an evidence viewer without online inference. The deployable private server accepts new authorized inputs; its source-texture preview is a separately labelled opt-in.

## What improved, what failed

- [Five CPU grid controls](sampling.md) from 96³ to 320³ and independent 1K–4K texture tests, with [exact receipts](v31-sweep.json). More samples did not recover the eyes, an articulated hand or credible side pose.
- [Independent same-input verdict](visual-gate.json): camera- and depth-aware texture recovered visible checks, collars, eyeglass lines and colors. The V3.0 projection experiment also helped; V3.1 does not claim universally better faces. Tests on two previously unseen synthetic sources found blocky side hair, flat faces and accessory fusion. The visible-source mask distinguishes projected regions, not identity accuracy. Source lighting is retained; backs remain estimates. Original V3 blind hashes survived but source photos did not, so those 10 inputs were not rerun. Exact V2.5 outputs were replayed in their own binding poses; no pose-equality claim.
- [Accessory experiment](eyewear-candidate.json): real independent, closed eyeglass-frame geometry on one case; existing projected rims create doubled lines off-angle. Not an accepted correction; temples are inferred, no lenses, no motion binding.
- [Blender animation](d02-motion-audit.json): a 14,712-triangle reconstructed shell retains its original UV texture and is bound to a separate 2,200-triangle Surface Deform cage. The portable GLB uses transferred weights, not the Blender modifier. 65 joint names are exported; 22 directly weighted, 0 facial morphs. Two genuine clips deform the exported mesh; 114 frames were checked after Blender readback, with maximum 1.5% height difference versus native on this sample. Fingers remain fused and elbow texture stretches. A separate d01 bind failed tolerance. These measurements do not establish complete hand/face/cloth/pose support.
- No trained Gaussian, cloth or independent expression path shipped. V2.5 remains the editable animation choice for prior assets, not a hidden fallback.

## Private service and CI

Dot Linux CPU (9 logical cores, 9.7 GiB, no swap or CUDA); Chromium 158 real loopback on the owner-authenticated server, from consent and upload through GLB display, local download, and acknowledged delete. [d03 standard](native-standard.json) was 57.023 s; [d02 opt-in source projection](native-source-preview.json) was 39.417 s. These are distinct images and load conditions, not a speed comparison. Anonymous 401, deletion 204, then job/asset 404, zero external requests. Phone-size viewport tests are not iPhone hardware. No paid API, GPU, or Mac inference was used.

[Deployment](../../server/character-reconstruction/README.md) includes a Docker image recipe. GitHub image smoke builds and imports the CPU dependencies without a checkpoint; actual inference ran in the native Dot worker, not in Docker. The first read-only container smoke exposed that PyTorch needs a temporary directory on import; the updated test retains the read-only root and provides only a writable tmpfs. See Actions for the exact final CI result.

[Provider and licensing notes](engine-audit.md): gated weights were not downloaded. No private model weights, input photos, binary assets or secrets are published in GitHub.
