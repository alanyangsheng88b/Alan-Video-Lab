## Decisions

1. Opt in per new walk key, not by a private filename or a clock. Keep generic walk/run and user pin priority unchanged.
2. Use the recorded root path at mid-stance for each planted foot, with a start anchor and final gathering step. Sample by phase, not frame history. Settle before a cut.
3. A planted ankle and a heel rocker are not the same quantity. Resolve ankle displacement around the actual shoe extremity with the analytic leg IK. Check animated shoe vertices independently; report flat, heel, toe and airborne states separately.
4. Author only the boot islands in an authenticated local GLB. Preserve joint order and all non-boot weights. Preview uses the normal skinned actor, camera follow, real renderer and editable project.
