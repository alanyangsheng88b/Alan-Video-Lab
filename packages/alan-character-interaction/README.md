# Alan interaction SDK · 1.2

Kinematic teaching props for a pinned Alan actor. Use the command engine
to validate the scene and locks first. Keep one interaction per actor:

```js
const props = interaction.createInteraction(group, actor);
function seek(t) {
  actor.seek(t);
  const result = props.update(validatedScene, actor.getState().time);
  renderer.render(group, camera);
  return result;
}
// before actor.dispose()
props.dispose();
```

**Coordinates.** Positive Y is up, the actor faces +Z. Distance is metres.
Actor-space wrist pins are measured from the one-metre actor frame, not
the native 2.8-unit stage. 'world' positions are relative to the containing
application group. A release with explicit position holds that group-space
location (pass the current report.positions[id]); without one the object
returns to its authored location. Changing an actor-local orientation also
turns that prop; use world space for a stationary laboratory fixture.

**Authoring.** Use stagesFor(object).table/hold/lens for actor-space wrists,
handPose(side,'grip'|'point') for editable G4 finger keys, scene.grasp at
the approach key and scene.release at the placement key. A grasp event
binds the object to the actual solved wrist-plus-palm offset; it does not
invent a pickup trajectory. With two hands, incompatible anchor locations
are averaged and flagged; the arms are never stretched. Orientation is
planned from the part frame and real palm landmarks. A bind-relative twist
is shared with the forearm while keeping the solved elbow/wrist positions.
For a pointer, pointStart and pointEnd delimit sustained pointing; orientation
eases in before it, out afterwards. Unreachable pins and gaps are reported.
The procedural PCB, mounted IC, loose chip and probe use grouped PBR meshes
and ordinary baked glTF channels, with no external resource URLs.

**What the readings mean.** The SDK checks the labelled deformed skin
vertices against box shells of substrate/IC and the probe barrel cylinder,
in local prop coordinates. Grip gap is the larger of the nearest thumb-pad
and nearest non-thumb fingertip distances. Point gap is the distal index
to the selected IC body. Penetration is the largest sampled inward offset.
A contact flag requires reachable IK, gap below 3 mm and sampled intrusion
below 2 mm. Missing skin samples produce null measurements, never a pass.
This is not force closure, mesh-to-mesh collision, gravity or a manufacturer
CAD model. Individual leads, trace heights, clothing, finger-to-finger and
environment collisions are not exhaustively checked. Keys outside sustained
contact can have larger gaps; inspect the full movement, not one frame.
The floor guard covers the nominal rotated prop envelope only.

Tests: node --test packages/alan-character-interaction/interaction.test.mjs.
Owner-only: node packages/alan-character-interaction/check-private.mjs DIR
with the original low.glb, medium.glb, closeup.glb and v112.glb. This loads
the verified medium G4, not a replacement. Never commit those files.
