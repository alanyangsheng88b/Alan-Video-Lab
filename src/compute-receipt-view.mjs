// Read-only presentation. Only the routing module can determine route readiness.
// An imported capability receipt is an observation, not an execution authorization.
import { COMPUTE_TASKS, CAPABILITY_MAX_AGE_MS, normalizeCapabilityReceipt, parseCapabilityJSON } from './compute-routing.mjs';

const taskLabels = Object.freeze({
 'media-smoke':'媒体编码检测',
 'motion-render':'动效渲染',
 'scene-render':'三维场景渲染',
 'cad-export':'CAD 导出',
 'voice-render':'人声生成',
 'image-reconstruct':'图像三维重建'
});
const labels = Object.freeze({
 ready:'检测通过（仅回执）',
 dependency_missing:'依赖缺失',
 tool_check_failed:'工具检测失败',
 unimplemented:'尚未实现',
 provider_unavailable:'提供方不可用（回执报告）',
 unreported:'回执未报告',
 expired:'回执已过期，能力待重新检测',
 invalid:'回执无效，能力未验证',
 unverified:'尚未验证（未导入近期回执）'
});
const observedTasks = COMPUTE_TASKS.filter(task => Object.hasOwn(taskLabels,task));

function isExpired(raw, now) {
 // Validate the receipt structurally at its capture instant solely to distinguish
 // expired from malformed. This does not make an expired receipt usable.
 return raw && Number.isSafeInteger(now) &&
  Number.isSafeInteger(raw.capturedAt) &&
  raw.capturedAt < now-CAPABILITY_MAX_AGE_MS &&
  normalizeCapabilityReceipt(raw,{now:raw.capturedAt}) !== null;
}

export function readComputeReceipt(text,{now=Date.now()}={}) {
 const receipt = parseCapabilityJSON(text,{now});
 if (receipt) return {status:'reported',receipt};
 if (typeof text !== 'string' || text.length > 8192) return {status:'invalid',receipt:null};
 try {
  return {status:isExpired(JSON.parse(text),now)?'expired':'invalid',receipt:null};
 } catch { return {status:'invalid',receipt:null}; }
}

export function computeReceiptView(raw,provider,{now=Date.now()}={}) {
 const receipt = normalizeCapabilityReceipt(raw,{now});
 const status = raw == null ? 'unverified' :
  raw.provider !== provider ? 'invalid' :
   receipt ? 'reported' : isExpired(raw,now) ? 'expired' : 'invalid';
 const observed = status === 'reported' ? receipt : null;
 return {
  status,
  expiresAt: observed ? observed.capturedAt+CAPABILITY_MAX_AGE_MS+1 : null,
  rows: observedTasks.map(task => {
   const op = observed?.operations.find(item => item.task === task);
   const reason = observed ? op?.reason ?? 'unreported' : status;
   return {task,title:taskLabels[task],reason,label:labels[reason]};
  })
 };
}
