## Diagnosis
The pelvis was offset toward the unweighted average of whichever feet were currently locked. Adding and removing a foot changes that average discontinuously, especially during the unsupported interval of a run.

## Design
Use smooth contact-phase weights for the horizontal balance correction rather than a binary membership change. A planted foot keeps its authored anchor; the pelvis can continue transferring its previous load after toe-off without extending foot lock. In flight the residual weight falls away toward the uncorrected pelvis. Apply the original strength and displacement limits. An explicit hips target takes precedence.

## Verification and rollback
Bracket each support transition in the 30 s sample and measure consecutive poses through its complete gait section. Confirm repeatable seeks and unchanged root trajectory. Compare actual editor frames at 60 fps, not a substitute animation. This is a kinematic correction, not a force or muscle simulation. Revert the commit to restore the prior solve.
