# Durable, opt-in CPU results

## Why
The existing private owner workflow discards all results on worker restart. Keep temporary source images separate from completed models, and let owners recover only explicitly retained validated results.

## What Changes
- Optional short-lived authenticated result retention with restart recovery and deletion.
- Add same-origin opt-in and explicit job-ID recovery controls.
- Reproducible offline export verification; do not change production defaults or enable GPU.
