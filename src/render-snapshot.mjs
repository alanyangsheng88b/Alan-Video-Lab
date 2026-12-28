// Shared, detached render accounting, not a task/asset authorization.
// The browser and portable local-media planner use one frame/sample clock.
// The caller owns media handles; this snapshot never reads, copies or pins bytes.
import {renderFrameCount,frameSamples} from './browser-export-plan.mjs';
const require=(ok,message)=>{if(!ok)throw Error(message)};

export function captureRenderSnapshot({revision=null,duration,fps,ratio,format=null,clips,muted=[]}){
 require(revision===null||typeof revision==='string'&&revision.length>0,'Invalid render revision');
 require(Number.isFinite(duration)&&duration>0&&[30,60].includes(fps),'Invalid render duration or fps');
 require(['16:9','4:3','9:16','1:1'].includes(ratio),'Invalid render ratio');
 require(format===null||['mp4','webm'].includes(format),'Invalid render format');
 require(Array.isArray(clips)&&(Array.isArray(muted)||muted instanceof Set),'Invalid render timeline');
 const mutedTracks=Object.freeze([...new Set(muted)]);
 require(mutedTracks.every(t=>Number.isInteger(t)&&t>=0&&t<=7),'Invalid muted tracks');
 // One detached copy of clip data for this attempt, no media Blob duplication.
 // Existing scene renderer may use its own per-frame working state; freeze the
 // plan/container, not the renderer's internal object graph.
 const capturedClips=Object.freeze(structuredClone(clips));
 const enabledClips=Object.freeze(capturedClips.filter(c=>!mutedTracks.includes(c.track)));
 const frames=renderFrameCount(duration,fps),totalSamples=frameSamples(duration,fps);
 require(Number.isSafeInteger(frames)&&Number.isSafeInteger(totalSamples),'Invalid render clock');
 return Object.freeze({revision,duration,fps,ratio,format,clips:capturedClips,enabledClips,mutedTracks,frames,totalSamples});
}
export function assertRenderSnapshotCurrent(snapshot,currentRevision){
 require(snapshot?.revision!==null&&typeof snapshot?.revision==='string'&&snapshot.revision===currentRevision,'工程已变化，请重新导出。');
}
// Structural readiness only: a declared hash is not actual verification,
// asset permission, or dispatch authority. Never infer a pin from size/name.
export function portableMediaPinReadiness(ref){
 if(!ref||typeof ref.sha256!=='string'||!/^[a-f0-9]{64}$/.test(ref.sha256))return Object.freeze({status:'HOLD',reason:'MISSING_MEDIA_SHA256'});
 if(!Number.isSafeInteger(ref.bytes)||ref.bytes<=0)return Object.freeze({status:'HOLD',reason:'INVALID_MEDIA_SIZE'});
 return Object.freeze({status:'PIN_PRESENT_ONLY',reason:null});
}
