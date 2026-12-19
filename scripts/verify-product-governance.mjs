import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const canonical = fileURLToPath(new URL('..', import.meta.url));
const validStatus = new Set(['normal','degraded','missing','hidden','broken','experimental','unverified']);
const fullSha = s => typeof s === 'string' && /^[0-9a-f]{40}$/.test(s);
const githubEvidence = s => typeof s === 'string' && /^https:\/\/github\.com\/alanyangsheng88b\/Alan-Video-Lab\/(?:actions\/runs\/\d+(?:\/[^\s]*)?|pull\/\d+(?:#[^\s]+)?|commit\/[a-f0-9]{40})$/.test(s);

export function readContract(root=canonical) {
  const file = path => readFileSync(resolve(root,path),'utf8');
  const g = 'docs/governance/';
  const json = name => JSON.parse(file(g+name+'.json'));
  for (const doc of ['AGENTS.md','docs/PROJECT_STATE.md',...['PRODUCT_SPEC','UI_CONTRACT','MASTER_TASKS','CHECKPOINT'].map(n=>g+n+'.md')]) {
    if (!file(doc).trim()) throw Error('empty governing document: '+doc);
  }
  const docNames=['PRODUCT_SPEC','UI_CONTRACT','ASSET_MANAGEMENT'];
  return {registry:json('FEATURE_REGISTRY'), matrix:json('ACCEPTANCE_MATRIX'),
    sourceDocs:Object.fromEntries(docNames.map(n=>[n,file(g+n+'.md')])),
    lock:json('FROZEN_INDEX'), historical:json('HISTORICAL_AUDIT'), backlog:file(g+'MASTER_TASKS.md')};
}

const stable = x => Array.isArray(x)?x.map(stable):x&&typeof x==='object'
  ?Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])])):x;
const digest = x => createHash('sha256').update(JSON.stringify(stable(x))).digest('hex');

export function freezeContract({registry,matrix,historical,sourceDocs}) {
 return {
   sourceDocs:Object.fromEntries(Object.entries(sourceDocs??{}).map(([name,value])=>[name,digest(value)])),
   historyRefs:Object.fromEntries((historical?.refs??[]).map(x=>[x.ref,digest([x.ref,x.sha])])),
   historyPRs:Object.fromEntries((historical?.pullRequests??[]).map(x=>[x.pr,digest([x.pr,x.head])])),
   historyModules:Object.fromEntries((historical?.approvedModules??[]).map(x=>[x.id,digest([x.id,x.name])])),
   historyFeatures:Object.fromEntries((historical?.historicalFeatures??[]).map(x=>[x.id,digest([x.id,x.historicalSource])])),
   requirements:Object.fromEntries(matrix.requirements.map(x=>[x.id,digest(x)])),
   protectedFeatures:Object.fromEntries(registry.features.filter(x=>x.frozen).map(x=>{
     const {currentStatus,acceptanceEvidence,candidateObservation,...contract}=x;
     return [x.id,digest(contract)];
   })),
   tests:Object.fromEntries(matrix.tests.map(({status,evidence,...x})=>[x.id,digest(x)])),
   designs:Object.fromEntries(matrix.designs.map(x=>[x.id,digest(x)])),
   releaseGates:Object.fromEntries(matrix.releaseGates.map(({status,evidence,...x})=>[x.id,digest(x)]))
 };
}

export function validate({registry,matrix,lock,historical,sourceDocs,backlog}, {release=false,sha,priorLock,priorMatrix,priorSourceDocs,githubVerdict}={}) {
  const errors=[];
  function fail(msg){errors.push(msg);}
  function index(rows,label) {
    const map=new Map();
    for(const r of rows??[]) {
      if(!r.id||map.has(r.id)) fail(label+': missing/duplicate ID '+r.id);
      map.set(r.id,r);
    }
    return map;
  }
  const f=index(registry.features,'features'), q=index(matrix.requirements,'requirements');
  const t=index(matrix.tests,'tests'), g=index(matrix.releaseGates,'releaseGates'), d=index(matrix.designs,'designs');
  const currentSemantics=freezeContract({registry,matrix,historical,sourceDocs});
  const covered=new Set(), tests=new Set(), work=new Set();
  if(!Array.isArray(historical?.refs)||historical.refs.length!==historical.counts?.branches||
     historical.baseline?.sha!==registry.baselineCommit||
     new Set(historical.refs.map(r=>r.ref)).size!==historical.refs.length||
     historical.refs.some(r=>!fullSha(r.sha)))fail('historical reference index missing or inconsistent');
  if(!fullSha(registry.baselineCommit)||!fullSha(registry.baselineTree)) fail('missing exact initial baseline');
  for(const l of [lock,priorLock].filter(Boolean)){
    for(const id of l.requirementIds) if(!q.has(id)) fail('missing frozen requirement '+id);
    for(const id of l.features) if(f.get(id)?.frozen!==true||f.get(id)?.currentStatus==='experimental') fail('missing/demoted frozen feature '+id);
    for(const id of l.gates) if(!g.has(id)) fail('missing frozen gate '+id);
    for(const [group,original] of Object.entries(l.semantics??{}))
      for(const [id,hash] of Object.entries(original)) {
        if(currentSemantics[group]?.[id]===hash)continue;
        // A documented owner scope addition can append a new Markdown section;
        // the old content must be byte-identical and match the prior Git digest.
        if(l===priorLock&&group==='sourceDocs'&&id==='PRODUCT_SPEC') {
          const before=priorSourceDocs?.[id], now=sourceDocs?.[id];
          if(typeof before==='string'&&digest(before)===hash&&now?.startsWith(before)
             &&/^\n## REQ-\d+ · /.test(now.slice(before.length))) continue;
        }
        // A later candidate may add cases. Its previous test definition must still
        // be byte-identical after dropping the newly appended cases.
        if(l===priorLock&&group==='tests') {
          const old=priorMatrix?.tests?.find(x=>x.id===id), cur=t.get(id);
          if(old?.cases?.length&&cur?.cases?.length>=old.cases.length) {
            const {status,evidence,...contract}=cur;
            if(digest({...contract,cases:cur.cases.slice(0,old.cases.length)})===hash)continue;
          }
        }
        fail('protected specification changed without audited migration '+group+' / '+id);
      }
  }
  for(const [id,r] of q){
    if(!r.description?.trim()||!r.mappings?.length) fail('requirement has no scope '+id);
    if(r.parent) {
      const parent=q.get(r.parent);
      if(!parent||parent.parent||!r.mappings.every(m=>parent.mappings.some(orig=>digest(orig)===digest(m))))
        fail('atomic requirement is not a traceable part of parent '+id);
    }
    for(const m of r.mappings??[]){
      const item=f.get(m.feature);
      if(!item||m.design!=='D-'+m.feature||d.get(m.design)?.feature!==m.feature||item.restoreTask!==m.task||t.get(m.test)?.feature!==m.feature)
        fail('broken requirement mapping '+id+' / '+m.feature);
      if(!backlog.includes('`'+m.task+'`')) fail('task absent from backlog '+m.task);
      covered.add(m.feature);tests.add(m.test);work.add(m.task);
    }
  }
  function evidence(list,atSha,source) {
    return Array.isArray(list)&&list.some(e=>fullSha(e.commit)&&(!atSha||e.commit===atSha)
      &&githubEvidence(e.receipt)&&e.result==='pass'&&e.mode===source&&String(e.summary??'').trim().length>=12);
  }
  for (const [id,r] of f) {
    if(!covered.has(id)||!work.has(r.restoreTask)||!validStatus.has(r.currentStatus)) fail('untracked or invalid feature '+id);
    for(const k of ['name','module','historySource','historyImplementation','entry','componentsInterfacesAssets','dependencies','restoreTask','testEvidenceHistory'])
      if(!r[k]?.trim()) fail('feature missing '+k+': '+id);
    if(!Array.isArray(r.acceptanceEvidence)) fail('invalid feature evidence field '+id);
  }
  for(const [id,x] of d) if(!f.has(x.feature)||!x.documentAnchors?.length||(x.designState==='claude-reference'&&!x.regions?.length))
    fail('design lacks a traceable contract '+id);
  const modes=new Set(['audit','real-browser','real-device','real-render']);
  for(const [id,r] of t){
    if(!tests.has(id)||!r.procedure?.trim()||!modes.has(r.mode)||!r.cases?.length||new Set(r.cases.map(c=>c.id)).size!==r.cases.length) fail('unmapped or invalid test '+id);
    if(!['pending','blocked','failed','passed'].includes(r.status)) fail('invalid test status '+id);
    if(r.status==='passed'&&!evidence(r.evidence,undefined,r.mode)) fail('test passes without matching evidence '+id);
    const passingEvidence = (r.evidence??[]).filter(e=>evidence([e],sha,r.mode));
    const caseProved = c=> {
      const forCase=passingEvidence.filter(e=>e.caseIds?.includes(c.id));
      if(!forCase.length)return false;
      if(!c.proofRoles)return true;
      const proofs=forCase.flatMap(e=>e.proofs??[]).filter(p=>p.caseId===c.id&&
        githubEvidence(p.receipt)&&/^[a-f0-9]{64}$/.test(p.sha256??''));
      return c.proofRoles.every(role=>proofs.some(p=>p.role===role))&&
        new Set(proofs.filter(p=>c.proofRoles.includes(p.role)).map(p=>p.sha256)).size>=c.proofRoles.length;
    };
    if(release&&(f.get(r.feature)?.frozen||f.get(r.feature)?.currentStatus!=='experimental')&&
       (r.status!=='passed'||!r.cases?.every(caseProved)))
      fail('release not proven at exact commit: '+id);
  }
  const reasons={'G-01':'independent','G-02':'history','G-03':'real-browser','G-04':'visual','G-05':'required-ci','G-06':'independent','G-07':'real-render','G-08':'alan'};
  for(const [id,r] of g){
    if(!reasons[id]||!r.name?.trim()||!['pending','blocked','failed','passed'].includes(r.status))fail('invalid release gate '+id);
    if(r.status==='passed'&&!evidence(r.evidence,undefined,reasons[id]))fail('gate passes without appropriate evidence '+id);
    if(release&&(r.status!=='passed'||!evidence(r.evidence,sha,reasons[id])))fail('release blocked: '+id+' '+r.name);
  }
  if(release&&!fullSha(sha))fail('release requires --sha FULL_HEAD_SHA');
  if(release&&(!githubVerdict||githubVerdict.sha!==sha||githubVerdict.requiredChecks!==true||githubVerdict.alanReview!==true))
    fail('release requires live GitHub confirmation for required checks and Alan review at exact head');
  return {errors,requirements:q.size,features:f.size,tests:t.size,gates:g.size};
}

if(pathToFileURL(process.argv[1]??'').href===import.meta.url){
 const args=process.argv.slice(2);
 const flag=k=>args.includes(k)?args[args.indexOf(k)+1]:undefined;
 let priorLock,priorMatrix,priorSourceDocs;const base=flag('--base');
 if(base){
   if(!fullSha(base))throw Error('expected exact --base SHA');
   const shown=spawnSync('git',['show',base+':docs/governance/FROZEN_INDEX.json'],{cwd:canonical,encoding:'utf8'});
   if(shown.status===0) {
     priorLock=JSON.parse(shown.stdout);
     const matrix=spawnSync('git',['show',base+':docs/governance/ACCEPTANCE_MATRIX.json'],{cwd:canonical,encoding:'utf8'});
     if(matrix.status!==0)throw Error('cannot read acceptance matrix at previous frozen commit');
     priorMatrix=JSON.parse(matrix.stdout);
     priorSourceDocs=Object.fromEntries(Object.keys(priorLock.semantics?.sourceDocs??{}).map(name=>{
       if(!/^[A-Z_]+$/.test(name))throw Error('invalid frozen document name');
       const file=spawnSync('git',['show',base+':docs/governance/'+name+'.md'],{cwd:canonical,encoding:'utf8'});
       if(file.status!==0)throw Error('cannot read previous frozen document '+name);
       return [name,file.stdout];
     }));
   }
   else {
     const p=spawnSync('git',['rev-parse','--verify',base+'^{commit}'],{cwd:canonical,encoding:'utf8'});
     if(p.status!==0)throw Error('cannot read exact base commit');
   }
 }
 const result=validate(readContract(),{release:args.includes('--release'),sha:flag('--sha'),priorLock,priorMatrix,priorSourceDocs});
 console.log(`${result.requirements} requirements / ${result.features} features / ${result.tests} tests / ${result.gates} release gates`);
 if(result.errors.length){console.error(result.errors.join('\n'));process.exitCode=1;}
 else console.log(args.includes('--release')?'Registered release evidence structurally valid; final external CI and owner approvals must be independently read back.':'Structure valid; release NOT implied.');
}
