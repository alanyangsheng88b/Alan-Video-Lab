## Decisions
- Primary navigation has a desktop 40 px minimum target; coarse mobile styling retains its existing 44 px. The dock and main workspace are still determined by the existing route and browser breakpoints.
- The compact desktop timeline uses the flex layout budget rather than the inherited max-height subtraction. Large NLA stacks still scroll; the nine-row test uses the unexpanded initial project.
- Reuse the native local list and existing object URLs, decode/peak generation, add/drag, and undo. Search and filter are view-only, and specialized routes borrow the same DOM without inheriting main-editor filtering.

## Rollback
Revert this isolated branch or open the existing legacy style query. No data migration or server change.
