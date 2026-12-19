## Context
CI run 50523116202 showed the stock branch has the same two user-flow failures as earlier candidates: Chromium and WebKit both report about 80% intersection for the timeline lane container after Guide → rotate → Add Shot → editor → Undo.

## Decision
The normal short-landscape split subtracts one header. Folded Claude has an additional actual module rail. PR #27 restricted only the preview column, leaving the timeline on the older height. Share the existing folded-chrome calculation across the two columns and constrain the timeline panel, allowing the existing internal lane scroller to shrink. Keep toolbar and rulers at native heights, preserve existing track scales and other layouts.

## Rollback and Limits
Revert the candidate CSS and its new regression check together. No schema changes. Browser viewport rotation is not physical iPhone browser-chrome approval.
