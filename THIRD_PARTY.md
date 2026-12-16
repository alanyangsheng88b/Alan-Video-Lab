# Third-party references
Original implementation; no upstream project source or media copied. Direct dependencies: Three.js (MIT), Mediabunny (MPL-2.0, unmodified package). Retain upstream notices and corresponding MPL-covered source availability when redistributing; see package license files and https://github.com/Vanilagy/mediabunny/blob/main/LICENSE.
Reference-only: HyperFrames (Apache-2.0; seekable frame runtime), HyperFrames Launch Video (visual inspiration; bundled asset rights not assumed), FreeCut (MIT; timeline), OpenCut (MIT; layout), Motion Canvas (MIT; programmatic animation), 3b1b/manim (MIT; scientific teaching), CircuitJS1 (GPL family; no code imported). Review exact upstream commit licenses before any future copying.
https://github.com/heygen-com/hyperframes
https://github.com/heygen-com/hyperframes-launch-video
https://github.com/walterlow/freecut
https://github.com/OpenCut-app/OpenCut
https://github.com/motion-canvas/motion-canvas
https://github.com/3b1b/manim
https://github.com/pfalstad/circuitjs1

OCCT STEP importer: unmodified occt-import-js 0.0.23, separately loaded as JS/WASM in a classic Worker; LGPL notices and source links copied into /vendor/occt at build time. See https://github.com/kovacsv/occt-import-js and the packaged LICENSE.md. No third-party CAD model files are added to the repository. Review distribution compliance before formal release.

## Native Motion Graphics
- The four native Canvas templates derive from first-party Alan Agent Toolkit V2.4 (`d866cd6`); the required source is included here. No external plugin runtime, preview video, or external template asset is loaded.
- `@fontsource/noto-sans-sc` 5.3.2, Noto Sans SC weights 400 and 700, SIL OFL 1.1. The complete font notice is distributed as `public/licenses/Noto-Sans-SC-OFL.txt` and in the built site. Linux render hosts may install Noto Sans CJK and DejaVu system fonts. Equivalent glyph availability is not a claim of byte-identical typography across hosts.
- The GaN sample uses the existing public Alan model under the original asset rules, and a newly synthesized eSpeak NG 1.52 test recording of first-party text. The synthesizer itself is **not** included in client output. This is a demonstration of narration, not a replica of Alan’s voice or validated lip synchronization.
- Node renderer references its pinned MIT Canvas package and runtime FFmpeg, which is installed separately unless specifically building a container; choose reviewed FFmpeg builds for redistribution. H.264/AAC deployment also needs a separate patent/territory review. No assumption that the optional Remotion evaluation license covers commercial use, and neither it nor HyperFrames/ChatCut/CapCut is a dependency of the native renderer.
