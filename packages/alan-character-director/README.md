# Alan Character Director 1.2

The director proposes a plain command list. It has **no commit capability**. A caller must stage it in its own command engine using the current version, hash, locks and scope. It should inspect both the diff and the evaluated private rig, then ask the owner before committing.

```js
import {planPerformance, PROMPTS} from 'alan-character-sdk/director';
import {createCommandEngine} from 'alan-character-sdk/command';

const engine = createCommandEngine(actor.getState());
const before = engine.snapshot();
const scope = {};
const draft = planPerformance(PROMPTS.A, {...before, scope, rig:actor.getRig()});
const proposal = engine.preview(draft.commands, {
  source:'ai', scope, expectedVersion:before.version, expectedHash:before.hash
});
// Use a separate preview actor or restore the original snapshot on rejection.
await previewActor.restoreState({...proposal.state, time:draft.previewTime});
interaction.update(proposal.scene,draft.previewTime);
// After explicit approval: engine.commit(proposal). Otherwise engine.reject(proposal).
```

- `planPerformance(text, context)` is a **local deterministic grammar**, not a live model. It composes hand roles, targets, grip, actor-space eye aim, body adjustments, preset clips, facial beats, Mandarin text timing and scene events. It accepts explicit time ranges and scales a five-beat demonstration to supplied intervals. It does not infer arbitrary physics or guarantee naturalness. A complete demonstration replaces the six tracks and the demonstration PCB after review; check its warnings. Limited object vocabulary: PCB, IC and probe.
- `authoredProposal(id, context)` recompiles a development-time score authored by GPT-6.3 Astra (Persistent, not simultaneous Ultra). This is **pre-authored** and never invokes a model at playback. The UI starts from the real project and revalidates. A–D are examples, not a hidden fallback for unknown text.
- `parseProposal(json, context)` imports an untrusted array or an object with `commands`, optional `baseVersion`, `summary`, `steps`, `previewTime`. Input capped at 128 KiB / 256 commands. No source escalation, arbitrary code, remote URLs, deletes, clear-track operations, writes to external applications or publish commands. Previously accepted project history is replayed by the command engine, not this narrower JSON importer.
- `createModelInput(text, context)` returns a user-reviewable request, **without transmitting it**. `requestProposal(text, context, {approved:true, endpoint, model, signal})` makes one explicit loopback-only chat-completions request and requires the exact echoed revision. The UI confirms each send. Only the entered prompt plus whitelisted pose, time, selection, constraints and fixture coordinates are sent. No project history, GLB, attachments, credentials, cookies or redirects. Keep private data out of the prompt. The local endpoint must be trusted, enabled and accept browser access; HTTPS, CORS or local network policy can block it. Requests time out at 45 s. There is no hosted AI integration or unannounced fallback.
- All units are seconds, actor-space metres, radians and 0–1 weights. A detached object release uses host space. Explicit offsets such as “选中的手向上移动 12 毫米” and “PCB 向右移 3 厘米” are bounded to 30 cm and still subject to lock/scope validation. Ordinary language is not an authorization mechanism. A manual hand timestamp such as 113/30 s is never rounded into a second near-duplicate key. If a protected wrist has no usable pin, the planner skips torso motion and explains why.
- Chinese speech uses the V1.1 text-to-viseme estimator. No acoustic forced alignment, synthesis or audio recording is implied.

## Reproduce the offline score examples

`node packages/alan-character-director/examples.mjs` recompiles and checks the four JSON fixtures, then imports each through the untrusted boundary and stages it with the shared engine. A, B and D start from a fresh, empty four-second timeline at revision zero. C starts from A, then a human moves the right hand (+12, −11, 0) mm at frame 113/30 s and locks it. Revisions must match; use `authoredProposal(id, context)` instead of editing revision numbers to adapt to a different project. Raw JSON examples contain no model or private project data.

Run `node --test packages/alan-character-director/director.test.mjs` for parser, permissions, provider-transport stub, gesture, timing, scene and replay tests. These tests are not real-device or live-model validation.
