## Diagnosis
The failed job (150695130710) passed all drag and rendered-camera assertions. The mismatch is after reload, where the previous edit returned. A broad “已保存” match could accept the older camera notice before the queued write committed. This is a reproducible race window, not proof of the runner's exact scheduling. The existing save queue serializes cloned snapshots; normal success already waits for transaction completion, not just put success. A transaction abort without a request error, however, left the promise pending.

## Decisions
Show a pending message in the click handler before the first await. Use exact, separate language for camera editing and durable local project saves. Preserve IndexedDB oncomplete as the success boundary, reject aborts, and retain queue recovery. Verify the pending state in the same event turn and deliberately abort a real project transaction after its put succeeds to prove the difference. No sleeps, weaker comparisons or extra test retries.

## Rollback
Revert this commit; there is no migration.
