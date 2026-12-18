## Context
A canonical ARKit name is a binding opportunity, not evidence of anatomical quality. The published mesh has a painted mouth. Runtime vowel/consonant shapes modify that surface; they are not separate teeth, tongue or a jaw.

## Decisions
Use [Apple's subject-relative convention](https://developer.apple.com/documentation/arkit/arfaceanchor/blendshapelocation). Normalize case, common separators and paired side suffixes; count a name once and only if it has a finite, nonzero vertex displacement. Correct only known legacy lid geometry using the shoulder axis. Interpolate named tracks by absolute scene time and override only keyed channels. Retain manual expression controls and the current local-session model lifetime. Clamp inactive intervals to neutral without imposing a pause between contiguous syllables.

## Risks and rollback
Nonzero targets can still be mis-sculpted. The counter does not certify tracking, visual quality or audio alignment. Old readers predate the optional track field, so clear it before exporting back to older versions. No source asset is rewritten. Roll back by reverting the feature and omitting the optional track.
