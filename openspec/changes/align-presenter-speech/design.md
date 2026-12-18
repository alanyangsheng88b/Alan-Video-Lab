## Decisions
Clip time zero is the visible in-point. Convert to source time by adding the actor offset once. Use the scene's existing speech and six-weight viseme arrays and one undoable update. Preserve out-of-range keys and refuse excess keys instead of thinning measured boundaries. Reject stale selections and inaccessible media.

Measure the overlapping part of one unmuted track-5 clip using 10 ms RMS windows, aligned using both clips' project starts and source offsets. Bake only a bounded, piecewise-linear speech gate, not PCM or a file path. Reading a waveform thumbnail is cheaper but cannot reliably distinguish short pauses. All decoding is local and opt-in. Independent timeline moves require a new calibration.

## Limitations and rollback
Word interiors still use the existing Pinyin estimate. Background sounds also register as activity. This does not identify a speaker, generate audio, infer phonemes, certify ARKit coverage, or change the GLB. Undo either operation or revert the feature; projects keep their existing schema.

## User workflow and constraints
Select and pause an actor clip. Under 面部表情 → 模型与动作数据, import e.g. `[{"text":"妈","start":0.4,"end":1}]` relative to its visible start. This replaces the in-range rehearsal intensity and visemes. Then, optionally, press 按解说轨停顿收口. A single enabled T5 narration clip must overlap the actor, with a local file at most 32 MiB and 120 s long. Outside that recording the visible actor closes its mouth. No PCM leaves the browser.

Activity uses the loudest channel's RMS in each 10 ms window, thresholded at the larger of 0.003 full scale and 2.5% of peak window RMS. Bridge gaps shorter than 40 ms, discard isolated single windows, ease over at most 10 ms at each edge, and refuse more than 601 keys. This is intentionally a volume gate, not voice separation. A noisy room may not produce a clear pause.
