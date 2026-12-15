// Deterministic, authored G4 contact stress test, NOT motion capture. All three
// comparisons use these identical targets before any specialist processing.
// Actor coordinates are metres. Z is towards camera, +X is Alan's left.
export function contactPose(frame, fps=24) {
  if (!Number.isFinite(frame) || !Number.isFinite(fps) || fps<=0)
    throw TypeError('contactPose requires a frame and positive fps');
  const t = ((frame/fps)%4+4)%4;
  const pulse = (start,end) => {
    const u = Math.min(1,Math.max(0,(Math.min(t,4-t)-start)/(end-start)));
    return u*u*(3-2*u);
  };
  const squat=pulse(.16,1.5), touch=pulse(.82,1.8);
  const hipY=.344-.082*squat;
  const bones={Spine2:[0,0,-.09*squat]};
  const targets={Hips:[.002,hipY,-.045-.015*squat]};
  for(const [side,s] of [['Left',1],['Right',-1]]) {
    targets[side+'Foot']=[.002+s*.112,.08012,-.05];
    targets[side+'LegPole']=[.002+s*.136,hipY-.108,.13];
    targets[side+'ArmPole']=[.002+s*.19,hipY+.12,-.09];
    targets[side+'Hand']=[.002+s*(.18-.054*touch),hipY+.023-.027*touch,-.003-.033*touch];
    bones[side+"Hand"]=[.68*touch,-s*.5*touch,s*.90*touch];
  }
  return {pose:'attention',expression:'smile',intensity:.65,targets,bones};
}
