// Creates a NEW directory for an access-controlled owner preview. Does not host or upload.
import {readFile,writeFile,lstat,mkdir,cp,realpath,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join,relative,sep,dirname,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
import {validateScene} from '../src/scene-ir.mjs';
import {verifyManifest} from '../src/private-sample.mjs';
import {inspectModel,compareTiers} from '../tools/alan-v11/audit-tiers.mjs';

const self=fileURLToPath(import.meta.url),repo=resolve(dirname(self),'..');
const sha=b=>createHash('sha256').update(b).digest('hex');
function check(ok,error){if(!ok)throw Error(error)}
const outside=(parent,path)=>{const rel=relative(parent,path);return isAbsolute(rel)||rel.startsWith('..'+sep)};
export function checkWav(data,channels,duration){
 const eq=(i,s)=>data.toString('ascii',i,i+4)===s;
 check(data.length>=44&&eq(0,'RIFF')&&eq(8,'WAVE')&&eq(12,'fmt ')&&data.readUInt32LE(16)===16&&
  data.readUInt16LE(20)===1&&data.readUInt16LE(22)===channels&&data.readUInt32LE(24)===48000&&
  data.readUInt32LE(28)===96000*channels&&data.readUInt16LE(32)===2*channels&&data.readUInt16LE(34)===16&&
  eq(36,'data')&&data.readUInt32LE(40)===duration*96000*channels&&data.length===44+duration*96000*channels&&
  data.readUInt32LE(4)+8===data.length,'使用与工程等长的 48 kHz PCM16 标准 WAV（单声道旁白、立体声配乐）');
 check(data.subarray(44).some(v=>v!==0),'音轨静音');
}
export function checkGlb(b){
 check(b.length>=20&&b.readUInt32LE(0)===0x46546c67&&b.readUInt32LE(4)===2&&b.readUInt32LE(8)===b.length&&
  b.readUInt32LE(16)===0x4e4f534a&&b.readUInt32LE(12)<=b.length-20,'角色 GLB 格式无效');
 const model=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)),(k,v)=>{
  check(k!=='uri','请选择独立 GLB，不可引用外部资产');return v;
 });
 check(model.skins?.[0]?.joints?.length===65&&model.meshes?.length>0,'示例角色骨骼无效');
 return model;
}
export function checkTimeline(bytes,{motion=false}={}){
 const p=JSON.parse(bytes.toString('utf8'));
 check(p.fps===30&&p.ratio==='16:9'&&p.duration===30&&Array.isArray(p.clips)&&p.clips.length===(motion?20:15)&&!p.assets,
  '需要 30 秒、16:9、30 fps 的五镜头工程，无额外媒体');
 const ids=new Set(['sample-voice','sample-music']);
 for(const n of motion?[1,2,4,7]:[1,4,7]){
  const clips=p.clips.filter(c=>c.track===n);
  check(clips.length===5,'需要五个镜头、五段角色和五条字幕');
  for(const [i,c] of clips.entries()){
   check(typeof c.id==='string'&&!ids.has(c.id)&&c.start===i*6&&c.duration===6&&c.offset===0&&!c.asset,'时间轴或片段标识错误');
   ids.add(c.id);
   if(n===4)check(c.kind==='text'&&typeof c.text==='string'&&c.text.trim(),'缺少字幕');
   else{
    check(c.kind==='scene'&&c.scene==='generated','需要可编辑三维场景');
    const ir=validateScene(c.ir);
    if(n===2)check(ir.motion?.layers.some(l=>l.kind==='text'||l.type==='text'),'缺少原生可编辑标题');
    if(n===7)check(ir.presenter?.face?.speech?.length&&ir.presenter.face.visemes?.length,'缺少口型时序');
   }
  }
 }
}
async function privateBytes(name,limit){
 const [file,meta]=await Promise.all([realpath(name),lstat(name)]);
 check(outside(repo,file)&&meta.isFile()&&meta.size>0&&meta.size<=limit,'素材应为仓库外的本地普通文件，且不超过限制');
 return readFile(file);
}
const refit=g=>g.asset?.extras?.alanSculptRevision===113&&
 g.meshes?.some(m=>m.extras?.alanSculptRevision===113);
export async function stage([guard,source,output,project,voice,music,model,digest,actor,...extra]){
 check(guard==='--owner-only'&&source&&output&&project&&voice&&music&&model&&/^[a-f0-9]{64}$/.test(digest)&&/^V[1-9]\d{0,2}$/.test(actor)&&
  (['V11','V113'].includes(actor)?extra.length===4:actor==='V10'?extra.length===2:extra.length===0),
  'Usage: node server/stage-private-sample.mjs --owner-only dist NEW_PRIVATE_DIR project.json voice.wav music.wav actor.glb ACTOR_SHA256 VERSION [COMPARISON.glb REFERENCE.png [LOW.glb ULTRA.glb]]');
 const dist=await realpath(source),parent=await realpath(dirname(resolve(output))),out=resolve(output);
 check(parent===dirname(out)&&outside(repo,out)&&outside(dist,out),'请选择仓库和构建产物以外的新目录');
 for(const item of await readdir(dist,{recursive:true,withFileTypes:true})){
  check((item.isFile()||item.isDirectory())&&!['.git','sample'].includes(item.name),'只接受干净的构建产物');
 }
 const html=await readFile(join(dist,'index.html'),'utf8');
 check(html.includes('</head>')&&html.includes('id="app"')&&!html.includes('alan-private-sample'),'请使用未封装的编辑器构建');
 const bytes={project:await privateBytes(project,4<<20),actor:await privateBytes(model,20<<20),
  voice:await privateBytes(voice,8<<20),music:await privateBytes(music,12<<20)};
 check(sha(bytes.actor)===digest,'角色指纹不匹配');
 const actorDoc=checkGlb(bytes.actor);
 checkTimeline(bytes.project,{motion:process.env.ALAN_PRIVATE_MOTION_SAMPLE==='1'});checkWav(bytes.voice,1,30);checkWav(bytes.music,2,30);
 let reviewBytes={},review,geometryTiers,tierBytes;
 if(['V10','V11','V113'].includes(actor)){
  const comparison=await privateBytes(extra[0],20<<20),reference=await privateBytes(extra[1],4<<20);
  const base=checkGlb(comparison);
  if(actor==='V10'){
   check(actorDoc.asset.extras?.alanFacialRevision===10&&base.asset.extras?.alanFacialRevision!==10&&
     base.nodes?.some(n=>n.extras?.alanReconstruction===9),'对照模型必须是真实 V9，当前角色必须是 V10');
  }else{
   const marker=(g,n)=>[g.asset,...g.meshes,...g.nodes].some(item=>item?.extras?.alanCharacterRevision===n);
   if(actor==='V113')check(marker(base,11)&&!refit(base)&&refit(actorDoc),'V11.3 必须与保留的 V11.2 对照');
   else check(base.asset.extras?.alanFacialRevision===10&&!marker(base,11),'V11 必须与未标成 V11 的 V10 对照');
   tierBytes={low:await privateBytes(extra[2],20<<20),high:bytes.actor,ultra:await privateBytes(extra[3],20<<20)};
   for(const data of Object.values(tierBytes)){
    const model=checkGlb(data);
    check(marker(model,11)&&(actor!=='V113'||refit(model)),'精度档必须使用经鉴别的同一真实角色版本');
   }
   const tiers=Object.entries(tierBytes).map(([id,data])=>({id,...inspectModel(data)}));
   const {structuralMatch,problems}=compareTiers(...tiers);
   check(structuralMatch&&inspectModel(comparison).rig===tiers[1].rig,'角色、骨骼或精度档不合格：'+problems.join(', '));
   geometryTiers={version:1,default:'high',rig:tiers[1].rig,tiers:tiers.map(({id,sha256,geometry,triangles,bytes})=>({id,sha256,geometry,triangles,bytes}))};
  }
  check(reference.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),'参考图必须是 PNG');
  reviewBytes={comparison,reference};
  review=Object.fromEntries(Object.entries(reviewBytes).map(([k,b])=>[k,{bytes:b.length,sha256:sha(b)}]));
 }
 const files=Object.fromEntries(Object.entries(bytes).map(([k,b])=>[k,{bytes:b.length,sha256:sha(b)}]));
 const manifest=verifyManifest({version:1,actor,files,...(review?{review}:{}),...(geometryTiers?{geometryTiers}:{})});
 await mkdir(out,{mode:0o700});
 for(const key of await readdir(dist))await cp(join(dist,key),join(out,key),{recursive:true,force:false,errorOnExist:true});
 const outputs={project:'project.json',actor:'actor.glb',voice:'voice.wav',music:'music.wav',...(review?{comparison:'comparison.glb',reference:'reference.png'}:{})};
 for(const [k,filename] of Object.entries(outputs)){
  const folder=join(out,'sample',(files[k]??review[k]).sha256);
  await mkdir(folder,{recursive:true,mode:0o700});
  await writeFile(join(folder,filename),bytes[k]??reviewBytes[k],{mode:0o600,flag:'wx'});
 }
 if(tierBytes)for(const tier of geometryTiers.tiers.filter(t=>t.id!=='high')){
  const folder=join(out,'sample',tier.sha256);await mkdir(folder,{recursive:true,mode:0o700});
  await writeFile(join(folder,'actor.glb'),tierBytes[tier.id],{mode:0o600,flag:'wx'});
 }
 const actorOnly=process.env.ALAN_PRIVATE_ACTOR_ONLY==='1';
 const marker='<meta name="alan-private-sample"'+(actorOnly?' data-actor-only':'')+' content="'+Buffer.from(JSON.stringify(manifest)).toString('base64')+'">';
 await writeFile(join(out,'index.html'),html.replace('</head>',marker+'</head>'));
 return manifest;
}
if(process.argv[1]&&resolve(process.argv[1])===self)stage(process.argv.slice(2)).then(m=>console.log(JSON.stringify(m)))
 .catch(error=>{console.error(error.message);process.exitCode=1});
