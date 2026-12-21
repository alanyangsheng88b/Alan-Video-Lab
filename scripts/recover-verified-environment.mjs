// Guarded environment recovery for the existing AVLab project, not a credential
// store or production deployer. Default is read-only. No secret is read/logged.
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync, statfsSync } from 'node:fs';
import { resolve, relative, sep, isAbsolute } from 'node:path';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
const repoURL = 'https://github.com/alanyangsheng88b/Alan-Video-Lab.git';
const hex = (s,n) => typeof s==='string' && s.length===n && /^[0-9a-f]+$/.test(s);
const fail = m => {throw new Error(m)};
const sha = p => createHash('sha256').update(readFileSync(p)).digest('hex');
const allowed = new Set(['workspace','source','commit','tree','lock-sha256','assets','manifest','manifest-sha256','gate','gate-sha256','cache']);
const flags = new Set(['clone','install-deps','self-test']);
function parse(argv){
 const o=Object.create(null);
 for(let i=0;i<argv.length;i++){
  const k=argv[i].slice(2); if(!argv[i].startsWith('--')||(!allowed.has(k)&&!flags.has(k))||Object.hasOwn(o,k))fail('unknown or duplicate argument');
  if(flags.has(k))o[k]=true;else{const v=argv[++i];if(!v||v.startsWith('--'))fail('missing argument '+k);o[k]=v}
 }
 return o;
}
function within(base,p){const r=relative(base,p);return r!==''&&!r.startsWith('..'+sep)&&r!=='..'&&!isAbsolute(r)}
function cleanRel(s){
 if(typeof s!=='string'||!s||s.startsWith('/')||s.includes('\\')||s.includes('\0')||s.split('/').some(p=>p===''||p==='.'||p==='..'))fail('unsafe manifest relative path');
 return s;
}
function safe(base,p,{absent=false}={}){
 if(!isAbsolute(p)||resolve(p)!==p||!within(base,p))fail('path must be canonical within workspace');
 let cur=base;
 for(const c of relative(base,p).split(sep)){
  cur=resolve(cur,c);
  if(!existsSync(cur)){if(absent&&cur===p)return p;fail('required path absent')}
  if(lstatSync(cur).isSymbolicLink())fail('symlink rejected in authorized scope');
 }
 if(realpathSync(p)!==p)fail('canonical path mismatch');return p;
}
function execute(cmd,args,opts={}){
 return execFileSync(cmd,args,{encoding:'utf8',timeout:180000,maxBuffer:4*1024*1024,env:{...process.env,GIT_TERMINAL_PROMPT:'0',GIT_OPTIONAL_LOCKS:'0'},...opts}).trim();
}
function files(dir){
 const found=[];
 function visit(path,prefix=''){
  for(const name of readdirSync(path).sort()){
   const rel=prefix+name,full=resolve(path,name),s=lstatSync(full);cleanRel(rel);
   if(s.isSymbolicLink())fail('asset symlink refused');
   if(s.isDirectory())visit(full,rel+'/');else if(s.isFile())found.push(rel);else fail('nonregular asset member');
  }
 }
 visit(dir);return found.sort();
}
function verifyManifest(root,path,want){
 if(!hex(want,64)||sha(path)!==want)fail('manifest fingerprint mismatch');
 const entries=new Map();
 for(const line of readFileSync(path,'utf8').split('\n').filter(Boolean)){
  const m=line.match(/^([a-f0-9]{64})  (?:\.\/)?(.+)$/);if(!m)fail('invalid manifest line');
  const rel=cleanRel(m[2]);if(entries.has(rel))fail('duplicate manifest member');entries.set(rel,m[1]);
 }
 if(!entries.size||entries.size>20000)fail('manifest member bound');
 assert.deepEqual(files(root),[...entries.keys()].sort(),'asset membership mismatch');
 let bytes=0;for(const [rel,digest] of entries){const p=safe(root,resolve(root,rel));const s=lstatSync(p);assert(s.isFile()&&!s.isSymbolicLink());bytes+=s.size;assert.equal(sha(p),digest,'asset fingerprint mismatch')}
 return {entries,bytes,manifestSha256:want};
}
function gateVerify(path,expected,manifest,root,commit){
 if(!hex(expected,64)||sha(path)!==expected)fail('gate receipt fingerprint mismatch');
 const g=JSON.parse(readFileSync(path,'utf8'));assert(g.pass===true&&g.trustedCompilationCompared===true&&g.commit===commit&&Array.isArray(g.verified)&&g.verified.length>0);
 const seen=new Set();
 for(const row of g.verified){const k=cleanRel(row.path.replace(/^\//,''));if(seen.has(k))fail('duplicate gate path');seen.add(k);assert.equal(manifest.entries.get(k),row.sha256);const f=safe(root,resolve(root,k));assert.equal(lstatSync(f).size,row.bytes)}
 return {verified:seen.size,receiptSha256:expected,recordedCommit:g.commit};
}
function version(c){
 try{return {available:true,version:execute(c,[['ffmpeg','ffprobe'].includes(c)?'-version':'--version'],{timeout:10000}).split('\n')[0]}}catch{return {available:false,version:null}}
}
async function main(){
 const o=parse(process.argv.slice(2));
 if(o['self-test']){
  assert.throws(()=>parse(['--source','a','--source','b']));assert.throws(()=>parse(['--bad']));
  for(const p of ['../x','/a','safe/../x','a//b','a\\b'])assert.throws(()=>cleanRel(p));
  assert.equal(cleanRel('a/b.glb'),'a/b.glb');assert.equal(within('/x','/x2/y'),false);assert.equal(within('/x','/x/a'),true);
  console.log(JSON.stringify({selfTest:true,cases:9}));return;
 }
 for(const k of ['workspace','source','commit','tree','lock-sha256'])if(!o[k])fail('required --'+k);
 if(!hex(o.commit,40)||!hex(o.tree,40)||!hex(o['lock-sha256'],64))fail('exact commit/tree/lock SHA required');
 const base=realpathSync(o.workspace);if(!isAbsolute(o.workspace)||base!==o.workspace)fail('canonical authorized workspace required');
 if(o.clone){safe(base,o.source,{absent:true});if(existsSync(o.source))fail('clone destination must be fresh');execute('git',['clone','--no-checkout','--filter=blob:none',repoURL,o.source]);execute('git',['-C',o.source,'fetch','--no-tags','origin',o.commit]);execute('git',['-C',o.source,'checkout','--detach',o.commit]);}
 const source=safe(base,o.source);
 assert.equal(execute('git',['-C',source,'rev-parse','HEAD']),o.commit);assert.equal(execute('git',['-C',source,'rev-parse','HEAD^{tree}']),o.tree);
 assert.equal(execute('git',['-C',source,'status','--porcelain','--untracked-files=no']),'','tracked source must be clean');
 assert.equal(sha(safe(source,resolve(source,'package-lock.json'))),o['lock-sha256']);
 const tools=Object.fromEntries(['node','npm','git','python','ffmpeg','ffprobe','blender'].map(x=>[x,version(x)]));
 if(o['install-deps']){
  if(!o.cache)fail('explicit existing isolated cache required');const cache=safe(base,o.cache);
  assert(tools.npm.available&&tools.node.available);
  // install pinned dependency graph only; do not silently approve lifecycle scripts.
  execute('npm',['ci','--ignore-scripts','--cache',cache,'--no-audit','--no-fund'],{cwd:source,timeout:240000});
  assert.equal(execute('git',['-C',source,'status','--porcelain','--untracked-files=no']),'');
 }
 let assets=null,recordedGate=null;
 if(o.assets||o.manifest||o['manifest-sha256']){
  if(!o.assets||!o.manifest||!o['manifest-sha256'])fail('all manifest parameters required');
  const ar=safe(base,o.assets);const manifest=verifyManifest(ar,safe(base,o.manifest),o['manifest-sha256']);assets={files:manifest.entries.size,bytes:manifest.bytes,sha256:manifest.manifestSha256};
  if(o.gate||o['gate-sha256']){if(!o.gate||!o['gate-sha256'])fail('both gate parameters required');recordedGate=gateVerify(safe(base,o.gate),o['gate-sha256'],manifest,ar,o.commit);}
 }else if(o.gate||o['gate-sha256'])fail('gate requires full asset manifest');
 const st=statfsSync(base,{bigint:true});
 console.log(JSON.stringify({commit:o.commit,tree:o.tree,lockSHA256:o['lock-sha256'],tools,disk:{bytes:String(st.blocks*st.bsize),available:String(st.bavail*st.bsize)},sourceVerified:true,assets,recordedGate,dependencyInstall:o['install-deps']?'npm ci ignore-scripts completed; build not asserted':'not requested',scope:'file and environment verification only; no auth, render, deploy, cross-reset or provider proof'},null,2));
}
main().catch(e=>{console.error(String(e.message).slice(0,500));process.exitCode=1});
