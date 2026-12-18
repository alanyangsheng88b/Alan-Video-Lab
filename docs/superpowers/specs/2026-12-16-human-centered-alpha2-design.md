# Alpha 2: four views, one project

Reference: owner's four-quadrant UI. Home helps choose an activity without showing a timeline. The guided route starts on writing and then shows an editable storyboard, native picture/motion/audio tools, timeline and native export. A fixed module strip borrows existing commands and never shadows them with a second implementation. The character workspace uses the approved model and can edit an existing compatible actor or explicitly append a new clip.

Implementation choice: extend the current DOM controller and SceneIR transaction path rather than introduce a framework or a new product. Recent-project metadata is a browser-local index of successfully saved documents; it does not replace IndexedDB or upload user media. Existing explicit editor URLs, sample project isolation, undo, assets and verified model access are preserved. Detached and unsupported Local/Cloud capabilities are labelled honestly instead of displaying a successful connection.

Verification: use existing contract tests as regression gates; add browser coverage for home, guide and return to editor, real module operations, project persistence and viewport interaction. Screenshots from emulation are not real-device acceptance. An independent older renderer proof is not evidence of Alpha 2 browser export. No main merge, public deployment, DNS edit or neural/3DGS work.
