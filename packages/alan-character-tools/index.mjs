/**
 * In-process allowlisted tool broker. No server, authentication endpoint,
 * local files, callbacks from model output, or arbitrary code execution.
 * The embedding host must grant access after authenticating the caller.
 */
const levels=Object.freeze({query:0,preview:1,edit:2,publish:3});
const idPattern=/^[a-zA-Z0-9-]{1,64}$/;
const maxPending=12;
const exportFormats=Object.freeze(['project','character.glb','motion.glb','release.zip']);
const fail=(code,message)=>{throw Object.assign(new Error(message),{name:'CharacterToolError',code})};
const copy=value=>structuredClone(value);
const record=value=>value&&[Object.prototype,null].includes(Object.getPrototypeOf(value))&&!Array.isArray(value);
function exact(value, permitted, required=[]) {
 if(!record(value)||Object.keys(value).some(k=>!permitted.includes(k))||required.some(k=>!Object.hasOwn(value,k)))fail('BAD_INPUT','Unknown or missing tool argument');
}
function uuid(){if(!globalThis.crypto?.randomUUID)fail('NO_CRYPTO','A secure context is needed to issue proposal IDs');return globalThis.crypto.randomUUID();}
const schema=(properties,required=[])=>Object.freeze({type:'object',properties,required,additionalProperties:false});
const nominalId={type:'string',pattern:'^[a-zA-Z0-9-]{1,64}$'};
export const CHARACTER_TOOLS=Object.freeze([
 {name:'character.state',description:'Read the current, versioned character project.',permission:'query',inputSchema:schema({})},
 {name:'character.propose',description:'Validate typed commands and compute an uncommitted diff. No edit is yet applied.',permission:'preview',
  inputSchema:schema({commands:{type:'array',minItems:1,maxItems:256,items:{type:'object'}},expectedVersion:{type:'integer',minimum:0}},['commands','expectedVersion'])},
 {name:'character.discard',description:'Discard an uncommitted proposal.',permission:'preview',inputSchema:schema({proposalId:nominalId},['proposalId'])},
 {name:'character.apply',description:'Commit exactly one proposal already approved by the human in the host UI.',permission:'edit',inputSchema:schema({proposalId:nominalId},['proposalId'])},
 {name:'character.export',description:'Use the host exporter for a version and format already approved by the human.',permission:'publish',
  inputSchema:schema({format:{enum:exportFormats},version:{type:'integer',minimum:0}},['format','version'])}
].map(x=>Object.freeze(x)));
const byName=new Map(CHARACTER_TOOLS.map(x=>[x.name,x]));
const versionOf=s=>s?.version;
export function createCharacterToolSession(engine,{permission='query',external=false,hostAuthenticated=false,externalWrite=false,scope,exporter}={}){
 if(!engine||typeof engine.snapshot!=='function'||typeof engine.preview!=='function'||typeof engine.commit!=='function'||!Object.hasOwn(levels,permission))fail('BAD_HOST','Invalid command engine or host grant');
 if(external&&!hostAuthenticated)fail('AUTH_REQUIRED','External agents need a host-authenticated session');
 const max=Math.min(levels[permission],external&&!externalWrite?1:3);
 // Scope is supplied once by the host, never by an external command.
 const hostScope=scope===undefined?undefined:copy(scope);
 const pending=new Map(),approved=new Set();
 let approvedExport=null, closed=false, writing=false;
 function live(){if(closed)fail('SESSION_CLOSED','Tool session is closed');}
 function getProposal(proposalId){
  if(typeof proposalId!=='string'||!idPattern.test(proposalId)||!pending.has(proposalId))fail('NO_PROPOSAL','That proposal is not in this session');
  return pending.get(proposalId);
 }
 function discard(proposalId){
  const p=getProposal(proposalId);pending.delete(proposalId);approved.delete(proposalId);
  engine.reject?.(p);
 }
 async function call(name,input={}){
  live();
  const tool=byName.get(name);
  if(!tool||levels[tool.permission]>max)fail('FORBIDDEN','The host did not grant this tool');
  if(writing&&name!=='character.state')fail('BUSY','A write is already in progress');
  if(name==='character.state'){exact(input,[]);return copy(engine.snapshot());}
  if(name==='character.propose'){
   exact(input,['commands','expectedVersion'],['commands','expectedVersion']);
   if(!Array.isArray(input.commands)||input.commands.length<1||input.commands.length>256||!Number.isSafeInteger(input.expectedVersion)||input.expectedVersion<0)fail('BAD_INPUT','Expected 1–256 typed commands and an explicit version');
   if(pending.size>=maxPending)discard(pending.keys().next().value);
   const result=engine.preview(copy(input.commands),{source:'ai',scope:hostScope,expectedVersion:input.expectedVersion});
   const proposalId=uuid();pending.set(proposalId,result);
   const {diff,affected,validation,version,baseHash}=result;
   return copy({proposalId,diff,affected,validation,version,baseHash});
  }
  if(name==='character.discard'){
   exact(input,['proposalId'],['proposalId']);discard(input.proposalId);return {discarded:true};
  }
  if(name==='character.apply'){
   exact(input,['proposalId'],['proposalId']);
   const p=getProposal(input.proposalId);
   if(!approved.has(input.proposalId))fail('HUMAN_APPROVAL','Only the host human can approve this change');
   approved.delete(input.proposalId);pending.delete(input.proposalId);
   writing=true;
   try{await engine.commit(p);return copy(engine.snapshot());}finally{writing=false;}
  }
  exact(input,['format','version'],['format','version']);
  if(!exportFormats.includes(input.format)||!Number.isSafeInteger(input.version)||input.version<0)fail('BAD_INPUT','Unsupported export format or version');
  if(!approvedExport||approvedExport.format!==input.format||approvedExport.version!==input.version)fail('HUMAN_APPROVAL','Export needs an explicit matching approval');
  approvedExport=null;
  const snap=engine.snapshot();
  if(versionOf(snap)!==input.version)fail('STALE_VERSION','Project changed after export approval');
  if(typeof exporter!=='function')fail('NO_EXPORTER','Host did not supply an exporter');
  writing=true;try{return await exporter(input.format,copy(snap));}finally{writing=false;}
 }
 return Object.freeze({
  tools:Object.freeze(CHARACTER_TOOLS.filter(t=>levels[t.permission]<=max)),
  call,
  // These two functions stay with the human-facing host. Never pass the
  // session object itself to a model or an external transport.
  approveProposal(id){live();if(max<levels.edit)fail('FORBIDDEN','Project edits not granted');const p=getProposal(id);
   const now=engine.snapshot();if(p.version!==versionOf(now))fail('STALE_VERSION','Project changed since preview');
   approved.add(id);return {id,version:p.version};},
  approveExport(format,version){live();if(max<levels.publish)fail('FORBIDDEN','Exports not granted');
   if(!exportFormats.includes(format)||version!==versionOf(engine.snapshot()))fail('STALE_VERSION','Export approval needs the current version and an allowed format');
   approvedExport={format,version};},
  close(){closed=true;pending.clear();approved.clear();approvedExport=null;}
 });
}
