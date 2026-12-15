# Change: Independently generated character identity meshes

## Why
G4 fitting retains the Alan face and outfit identity even when the photo is of another character.

## What Changes
- Add an explicitly labeled independent CPU geometric route alongside the original G4 fit.
- Infer dimension and appearance from locally measured front and optional side-view features; create separate topology for head, hair and several garment classes.
- Build a new normalized armature with the public Alan joint names, bind independent meshes and export actual generated morphs and motion.

## Impact
- Affected specs: alan-image-avatar
- Affected code: character studio, image analysis, runtime, Blender validation
- This is not an enabled GPU neural reconstructor. Hidden faces, hair at the back and garment structures are modeled estimates.
