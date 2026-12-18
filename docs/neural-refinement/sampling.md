# V3.1 · CPU extraction audit / matched controls

**Decision: sampling alone fails the requested character-quality gate.** These are real CPU TripoSR outputs, not new identity estimates, animations or a trained Gaussian model. One synthetic development reference (d02), not a blind test. Exact input and artifact hashes, timings and validation results: `v31-sweep.json`. Keep private images and assets out of the public repository.

## Implementation check

[Upstream adapter](https://github.com/VAST-AI-Research/TripoSR/blob/107cefdc244c39106fa830359024f6a2f1c78871/run.py) and [image preparation](https://github.com/VAST-AI-Research/TripoSR/blob/107cefdc244c39106fa830359024f6a2f1c78871/tsr/utils.py): upstream uses rembg, a nonzero alpha crop, 0.85 foreground ratio, grey background, 256³ extraction and vertex colours unless baking is requested. CPU retains 0.85, a 512² encoder and density threshold 25; U²-Net-P for this opaque example, explicit alpha or connected flat background for other inputs. CPU caps longest input edge at 2048 before alpha>=64 inclusive crop. The exact aligned matte is now available separately. No physical camera estimate, no extra mesh smoothing. Field evaluated in slabs; scikit-image marching cubes, xatlas UVs and neural colours queried at UV texel centres in bounded batches, not upscaling.

## Matched results

3 Torch threads in a shared CPU environment. Times include measured preprocessing + one forward + extraction + UV/bake + GLB, exclude startup, Blender and postprocessing. 96–256, density and UV variants reused **one** latent (startup 5.60 s; segmentation 0.62 s; forward 17.03 s); 320 if listed uses a separate cold run. RSS is Linux process high-water, cumulative across serial variants, not per-stage memory. Not a latency guarantee.

|Grid|UV|Density|Triangles|s|Peak MiB|GLB B|
|---:|---:|---:|---:|---:|---:|---:|
|96³|1024|25|6416|21.00|2457.1|1101912|
|144³|1024|25|14712|24.80|2457.1|1353388|
|192³|1024|25|26728|33.56|2457.1|1751244|
|256³|1024|25|48040|59.63|2457.1|2524232|
|320³|1024|25|76132|96.27|2447.9|3553244|
|144³|2048|25|14712|42.27|2457.1|2843764|
|144³|4096|25|14712|51.94|2636.4|6982440|
|144³|1024|16|14996|32.31|2636.4|1450236|
|144³|1024|40|14376|31.88|2636.4|1269120|

## Readback and visual gate

- Blender 4.3.2 matched renders (front, 45°, profile): at 144³ the 1K/2K/4K neural bakes show nearly the same soft plaid and fused glasses. Lower density 16 thickens the exterior and introduces shirt marks; 40 thins it. None corrects the forearm projecting behind the torso. Do not switch the default to a bigger grid or texture based on mesh counts.
- An offline bounded silhouette-flow derivative of 144³ retains all UV, texture, indices and vertex depth. Four accepted updates on the **fitting mask** improve 384² silhouette IoU 0.916→0.978, maximum displacement 1.91% height rounded up. This is not an independent score. With a separate 2K source bake the front shows clearer glasses and plaid, but the profile and arm remain wrong. Back surfaces are inferred. Retain raw alongside both derivatives. No pose or identity acceptance.
- Seven offline tests: run `python bin/test_sampling.py -v` inside an installed provider. Reproduce from the original evidence PNG with `OMP_NUM_THREADS=3 python bin/sweep_appearance.py d02-reference.png --out controls --textures 2048 4096 --thresholds 16 40 --label d02`; run 320 separately with `--grids 320` and no texture/threshold overrides. Use different output paths when rerunning. Offline overrides do not change worker defaults.
