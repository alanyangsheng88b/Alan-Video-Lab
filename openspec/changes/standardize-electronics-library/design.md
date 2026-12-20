## Decision
Use one catalog with separate historic resolver; never map archived IDs to new geometry. See [standard](../../../docs/assets/electronics-v1/STANDARD.md) and [wireframes](../../../docs/assets/electronics-v1/WORKBENCH.svg).

## Migration
Start at exact main 6487683cca1985f349db3a28088ef1e8318da637. Preserve all historic tuples, paths, bytes and display semantics; keep archive integrity checks independently. A reversible release requires zero main changes until the full gates applicable to the released batch pass.