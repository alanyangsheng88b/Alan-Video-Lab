## Context
Primitives use right-handed Y-up mm. The compiler transforms points to Sculta Z-up and the GLB export handles conversion to metres. A solid is a finite ordered list of primitive and boolean features. No recursion, references, code, URLs or externally defined assets.

## Decisions
Use a simple polygon in the local XZ plane for extrusion. A revolve is an open radius/Y profile with increasing Y and solid caps; use an explicit cut for a through-bore. Reject invalid points and disjoint operations early. The compiler produces no geometry itself. Bounding boxes are conservative for CSG, not a replacement for exact validation.

## Trade-offs
The scope excludes general scripting, arbitrary offsets, constraints, fillets and manufacturing approval. A single-solid task exposes only that solid and cannot modify siblings; full-model proposals must be accepted as a separate action.
