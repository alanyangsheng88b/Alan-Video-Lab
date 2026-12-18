# Alan Voice Engine Pro
## Why
Reuse the owner's established voice assets and existing scene/voice timeline without unnecessary paid synthesis or disclosing voice references.
## What Changes
- Introduce a private, serialized local Qwen batch runner with explicit engine receipts and no cloud fallback.
- Add the local generated PCM audition and handoff to the existing voice workspace.
- Require explicit spend authorization for MiniMax and separate metadata lookup from synthesis.
## Impact
Private voice samples and credentials stay outside repository and public builds. Existing project state and undo are unchanged. Existing estimated visemes are not upgraded to forced alignment.
