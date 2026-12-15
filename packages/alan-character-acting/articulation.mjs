// Ordered exactly as on the six authored V11.3 facial surfaces. Mandarin
// /l/ and /s/, unknown labels and imported custom keys retain ARKit fallback.
const names=['aa','ee','oh','ou','mbp','fv'];
const gain=[.68,.57,.65,.69,.76,.55];
export const sampleVisemes=(a,b,t)=>names.map(name=>
  (a.viseme===name?a.intensity*(1-t):0)+(b.viseme===name?b.intensity*t:0));

// Final bounded crossfade on real oral geometry. The original solver already
// enforces the jaw + smile budget and antagonist constraints. Reserve part
// of that same budget for the sculpt, never add two full jaw displacements.
// Called AFTER a fresh solve and BEFORE a whole-actor crossfade. It is not
// part of the preset cache: two keys with identical ARKit data may sound
// different and must carry different surfaces through scrubbing and GLB bake.
export function createArticulator(nodes){
  const bindings=[];
  for(const node of nodes){
    if(!node.morphTargetInfluences)continue;
    for(const [name,i] of Object.entries(node.morphTargetDictionary)){
      if(!/^(jaw|mouth|tongueOut|viseme_)/.test(name))continue;
      bindings.push({weights:node.morphTargetInfluences,i,slot:name.startsWith('viseme_')?names.indexOf(name.slice(7)):-1});
    }
  }
  return values=>{
    if(!values)return;
    const mix=values.map((n,i)=>n*gain[i]);
    const influence=mix.reduce((a,b)=>a+b,0);
    if(!influence)return;
    for(const {weights,i,slot} of bindings)weights[i]=weights[i]*(1-influence)+(mix[slot]??0);
  };
}
