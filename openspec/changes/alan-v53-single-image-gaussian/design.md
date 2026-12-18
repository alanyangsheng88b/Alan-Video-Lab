## Context

Brush training, static local file display, and single-photo inference are independent. A no-worker cloud Site remains useful as a viewer, but it must never show a ready generation state. Existing private assets must not be routed to an unrelated processor.

## Goals / Non-Goals

- Goal: a machine operator can install a legally suitable provider on its own computer; one user click then verifies and opens that exact result beside all existing modes.
- Goal: separate actual fresh input receipts from protocol unit/integration tests.
- Non-goals: speculative commercial license sign-off, reenacting a person's motion, running a model inside the existing static Site, guaranteed unseen geometry, public endpoints, SHARP, or generating a substitute.

## Decisions

1. One same-origin, loopback-default worker, with pinned local executable/weights and strict content and time budgets. Remote use requires independently operated private authentication, exact host/origin and trust at the proxy.
2. Native SplatMesh continues to validate file size/columns, digest, count and real paint. The generation controller posts only a constrained result `File` to the already-present same-origin iframe. Result input hashes reflect original uploaded bytes before any segmentation.
3. Use a separate input and explicit button. Loading/cancel/failure never silently resolve to another engine; no file is transferred by choosing it. Device-level validation, optional user-supplied cutout or deterministic local segmentation are documented per provider.
4. Keep SHA pairing and renderer validation separate from any claim that a remote worker used an authentic model or produced a recognizable character. Operator evidence and independent three-image review are required before calling it “high fidelity.”

## Risks / Trade-offs

- Browser cancellation does not guarantee immediate process termination; the worker enforces a local hard deadline and no automatic retries.
- A localhost browser and an authenticated remote website are different deployment targets. Do not bridge insecure cross-origin access.
- Apple M1, cloud CPU and CUDA compatibility are independently tested; model compatibility claims require full inference, not a platform label.
