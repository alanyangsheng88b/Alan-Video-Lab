# Fixed three-second public continuity preview — P0 candidate
Status: **local product PASS / Gateway HOLD**. This is a fixed data-only product function, not an HTTP service, remote runner, scheduler or formal task authority.

## Real product evidence (2026-12-30)
- Base Video Lab `fafbf5912617d32af79efb70986a192420655a4d` PR70. Reused `audio-wav-window.mjs` blob d23e47022d1775facdab53572f671f8a1a3d66e7 plus its original dependencies. No new package/runtime installed.
- Previously generated authorized 5s public non-music continuity fixture, 960044 B, SHA256 921b860ea55fe13d6863b0d0bb803c8514457af4b834c97e5a3db0ed3104e5c3. New product: exact 0.5–3.5 second trim through PR70 bounded reads, 48kHz stereo PCM16 144000 frames / 576044 B. SHA256 dc2aed872611c8423d0a4f05a9f71cc33c68f66b2f07243de619ea22113106d5. Source digest intentionally reads full fixture once (integrity, not a claim of reduced total bytes). 70400 nonzero frames. Original source unchanged.
- Actual Mac native Node 22.23.2: 24.87ms render (one sample, not P50/P95). Source was existing local retained fixture; imports relocated to in-memory module URLs while preserving reader logic. Independently verified output PCM bytes against exact source interval, RIFF sizes, digest; re-parsed with original reader. ffprobe separate actual process: pcm_s16le, 48000, 2 channels, 3.000000s. User received the new WAV in private chat; actual user listening/import acceptance pending.
- Local consumer receipt, temporary SQLite only: fixed row created and revision comparison transaction changed exactly one row; duplicate expected-revision update changed zero; closed/reopened database persisted revision 1; second independent process read-only matched file byte size and SHA256. This verifies local product receipt atomicity and persistence, NOT claim/lease authority, concurrency under real network, production CAS, process-loss recovery during commit, or formal Registry mutation. Node SQLite experimental mode observed; not a production dependency decision.
- Exact reproduction source included as `tests/fixed-public-preview.integration.mjs`; executed equivalent inline body on the Mac using exact original dependency code, not CI and not an identical checkout run. No remote task, H255 pickup, or Mac-off result claimed.

## Boundaries and rollout
| Component | Scope | Actual status |
|---|---|---|
| ECS maintenance | existing dedicated non-login identity; only approved narrow maintenance; no root/sudo | P0-A PASS |
| Gateway runtime | separate product-data service identity; no host command or arbitrary program execution; no infrastructure management rights | proposed, untested |
| H255 | existing ordinary R&D account separate from future product service identity; no added host permission | historical local identity PASS; business path untested |
| Dot | independent scoped identity through approved product interface; no self-grants/Owner credentials | untested |
| Registry | existing formal contract and unique future runtime task authority; no second queue or live DB introduced here | formal writes HOLD |
| Preview processor | exactly one verified public source Blob, fixed trim; outputs bytes and metadata only, no path, network, process or credential interface | actual local PASS |

PR67 remains Draft. Real task-state persistence/claim, generation, lease renewal, fencing, authenticated receipts, actual stop evidence, canonical state, replay across restarts and safe interruption recovery need separate verified authority and narrowly scoped review before production. A consumer receipt CAS is not a task lease. Do not treat a declaration or SHA match alone as authenticated authority or process stop.

Before any approved deployment: review fixed allowlisted data interface, service identity/revocation and real control-plane access; confirm backup and rollback of candidate only while preserving original Nginx/V52/SSH/security group and history; keep actual owner-authorized release separate. Publish/return new product evidence only after independent byte/consumer acceptance. On cancellation or timeout, retain HOLD until actual stop evidence; no automatic reuse or old generation receipt acceptance. Final true acceptance must observe a new product from independent Dot → ECS → H255, authenticated receipt and consumer import while Mac is physically offline, with controlled interruption/duplicate cases. All such cross-node checks are NOT TESTED. No production deployments/privilege changes/fees in this PR.
