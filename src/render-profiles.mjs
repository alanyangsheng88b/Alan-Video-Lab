export const MATERIALS={
 metal:{metalness:.93,roughness:.26},plastic:{metalness:0,roughness:.48},glass:{metalness:0,roughness:.10},pcb:{metalness:0,roughness:.58},package:{metalness:0,roughness:.74},copper:{metalness:.92,roughness:.32},ceramic:{metalness:0,roughness:.26},emissive:{metalness:0,roughness:.45},solder:{metalness:.92,roughness:.36},silicon:{metalness:.55,roughness:.24},gold:{metalness:.97,roughness:.22}
};
// Bounded, hysteretic quality controller. Only sustained samples affect resolution.
export function qualityStep(state,{fps,ms,target=30,max=1/3,min=.2}){
 if(!Number.isFinite(fps)||!Number.isFinite(ms)||fps<=0)return state;
 let slow=fps<target*.84||ms>1000/target*.92,fast=fps>=target*.94&&ms<1000/target*.48;
 const bad=slow?state.bad+1:0,good=fast?state.good+1:0;
 if(bad>=2)return {scale:Math.max(min,state.scale*.82),bad:0,good:0};
 if(good>=5)return {scale:Math.min(max,state.scale*1.12),bad:0,good:0};
 return {...state,bad,good};
}
export function speechAccent(keys,t){if(!keys?.length)return 0;const near=keys.filter(k=>Math.abs(k.time-t)<.23);return Math.max(0,...near.map(k=>Math.max(0,k.value-.27)*Math.max(0,1-Math.abs(k.time-t)/.23)));}
