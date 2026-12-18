# V3.2 provider decision notes
No gated checkpoint was accepted, fetched, or run. Inferences beyond the tested
TripoSR CPU pipeline are not benchmark results.

- [TripoSR](https://github.com/VAST-AI-Research/TripoSR) remains the measured general-purpose neural mesh provider, not a canonical anatomical rig.
- [ECON](https://github.com/yuliangxiu/econ), [ICON](https://github.com/YuliangXiu/ICON) and [PIFuHD](https://github.com/facebookresearch/pifuhd) are clothed-body research candidates. Audit their code, model/data terms and accelerator dependencies separately before any production trial.
- [SAM 3D Body](https://github.com/facebookresearch/sam-3d-body) and [MHR](https://github.com/facebookresearch/MHR) are worth evaluating for structure and pose, not final textured clothes, hair, objects or identity.
- [DECA](https://github.com/yfeng95/DECA) and [EMOCA](https://github.com/radekd91/emoca) describe research-use license terms. The [FLAME 2023 Open](https://flame.is.tue.mpg.de/) release announces CC BY 4.0 for that particular model, unlike prior releases. Do not transfer that grant to old checkpoints, textures, or related research libraries. None of these weights were used.
- [MediaPipe Hand Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker) predicts landmarks, not a mesh. [MANO](https://mano.is.tue.mpg.de/) has its own downloadable model and terms. This work does not fill invisible fingers by claiming measured landmarks or use restricted MANO weights.
- Official gated entry points: [SF3D](https://huggingface.co/stabilityai/stable-fast-3d), [SPAR3D](https://huggingface.co/stabilityai/stable-point-aware-3d). Neither was benchmarked here.
- Mesh-bound Gaussian references [SplattingAvatar](https://github.com/initialneil/SplattingAvatar), [GaussianAvatars](https://github.com/ShenhanQian/GaussianAvatars), [HAHA](https://github.com/david-svitov/HAHA) have separate data, terms and training environments. Do not ship high-frequency splats on unaccepted anatomy or equate a surface sample with a trained representation.
