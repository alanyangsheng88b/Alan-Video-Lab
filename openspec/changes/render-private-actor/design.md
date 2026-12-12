## Decisions
Serve only the checked-out application over loopback. Pass an owner-selected GLB to the existing session-local loader as a File, never as a public model URL. Assert rig readiness and exact input digests. Use the existing strict frame API at i / 30, not real-time capture. Keep a content-addressed work directory and replace only app-created partial output. Changed inputs or an unknown workspace must not reuse existing frames. The standalone audio mixer consumes WAV files and derives smooth, voice-controlled ducking. Do not interpret filenames from project JSON as local paths.

## Limits
This is a narrow desktop CLI for a skinned actor, not a hosted API. A local processor, compatible Chromium, fonts and encoder are required. No universal lip-sync or grasp claim. Within-machine resume assumes a stable font and graphics stack. The stock browser runtime is unchanged.

## Rollback
Remove the optional local scripts. The ordinary renderer and project schema do not depend on them.

## Acceptance evidence
The new JSON/GLB guard first failed with a missing module, then passed its two focused Node tests. The real local Chromium recipe rendered three 1920×1080 PNGs, skipped the verified three on a second run, regenerated one removed frame byte-for-byte and rejected a different actor. A separate one-minute renderer job uses the same session-loading and frame API; the first image SHA matched. The standalone Python mixer reproduced both one-minute PCM stems (ducked music and complete stereo master) byte-for-byte against the working production mix. Over 10 ms bins the median music gain was −8.00 dB during speech against −2.50 dB during sustained gaps. No private project, actor or recording is part of this change.
