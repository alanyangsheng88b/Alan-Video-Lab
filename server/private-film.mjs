// Isolated local 16:9 recipe. Deliberately not an HTTP upload handler.
import {createHash,randomUUID} from 'node:crypto';
import {readFile,writeFile,mkdir,rename,lstat,realpath,readdir} from 'node:fs/promises';
import {join,resolve,relative,isAbsolute,sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const self=fileURLToPath(import.meta.url),root=resolve(self,'../..');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const check=(ok,message)=>{if(!ok)throw Error(message)};

export function checkActor(bytes){
  check(bytes.length>=20&&bytes.readUInt32LE(0)===0x46546c67&&bytes.readUInt32LE(4)===2&&
    bytes.readUInt32LE(8)===bytes.length&&bytes.readUInt32LE(16)===0x4e4f534a,'Invalid GLB header');
  const end=20+bytes.readUInt32LE(12);
  check(end<=bytes.length,'Truncated GLB');
  const model=JSON.parse(bytes.toString('utf8',20,end),(key,value)=>{
    check(key!=='uri','Use a self-contained GLB with embedded buffers and textures');
    return value;
  });
  const joints=model.skins?.[0]?.joints?.length;
  check(joints>0&&model.meshes?.length>0,'Expected a skinned GLB');
  return {joints,meshes:model.meshes.length};
}

export function frameCount(project){
  check(project?.ratio==='16:9'&&project.fps===30,'Only 16:9 at 30 fps is supported');
  const clips=project.clips;
  check(Array.isArray(clips)&&clips.length<=100&&clips.some(c=>c.ir?.presenter)&&
    clips.every(c=>['scene','text'].includes(c.kind)&&Number.isFinite(c.start)&&c.start>=0&&
      Number.isFinite(c.duration)&&c.duration>0),'Expected an actor and scene/text clips only; mix the stems separately');
  const duration=Math.max(...clips.map(c=>c.start+c.duration));
  check(duration>0&&duration<=60,'Unsupported project duration');
  return Math.ceil(duration*30);
}

async function outside(path){
  const name=await realpath(path),suffix=relative(root,name);
  check(isAbsolute(suffix)||suffix.startsWith('..'+sep),'Keep all private files outside the checkout');
  return name;
}
async function input(path,suffix,limit){
  check(!/^(?:[a-z]+:\/\/|[\\/]{2})/i.test(path)&&path.toLowerCase().endsWith(suffix),'Use a local '+suffix+' file');
  const file=await outside(path),stat=await lstat(path);
  check(stat.isFile()&&stat.size>0&&stat.size<=limit*1024*1024,'Invalid or oversized '+suffix+' file');
  return readFile(file);
}
async function sourceRevision(){
  const paths=(await readdir(join(root,'src'),{recursive:true,withFileTypes:true}))
    .filter(entry=>entry.isFile()).map(entry=>join(entry.parentPath,entry.name)).sort();
  const hash=createHash('sha256');
  for(const file of [self,join(root,'index.html'),join(root,'package.json'),...paths]){
    hash.update(relative(root,file));hash.update(await readFile(file));
  }
  return hash.digest('hex');
}
async function atomicWrite(file,data){
  const temp=file+'.'+randomUUID()+'.tmp';
  await writeFile(temp,data,{flag:'wx',mode:0o600});
  await rename(temp,file);
}
async function verified(file){
  try{
    const meta=await lstat(file),hash=await lstat(file+'.sha256');
    check(meta.isFile()&&hash.isFile()&&meta.size<16777216&&hash.size===64,'Unexpected file in the render directory');
    return sha(await readFile(file))===await readFile(file+'.sha256','utf8');
  }catch(e){if(e.code==='ENOENT')return false;throw e}
}

export async function renderPrivate([projectFile,actorFile,output,...extra]){
  check(projectFile&&actorFile&&output&&!extra.length,'Usage: node server/private-film.mjs project.json actor.glb output-folder');
  const source=await input(projectFile,'.json',8),actor=await input(actorFile,'.glb',20);
  const project=JSON.parse(source),count=frameCount(project),rig=checkActor(actor);
  const parent=await outside(resolve(output,'..')),folder=resolve(output);
  check(parent===resolve(folder,'..'),'Choose a local directory, not an alias');
  const ticket=JSON.stringify({version:1,source:await sourceRevision(),project:sha(source),actor:sha(actor),count});
  const manifest=join(folder,'private-render.json');
  try{
    await mkdir(folder,{mode:0o700});
    await writeFile(manifest,ticket,{flag:'wx',mode:0o600});
  }catch(e){
    if(e.code!=='EEXIST')throw e;
    check((await lstat(folder)).isDirectory()&&await outside(folder)===folder&&
      (await lstat(manifest)).isFile()&&await readFile(manifest,'utf8')===ticket,
      'Input or source changed. Use a fresh output directory');
  }
  const name=i=>join(folder,'f'+String(i).padStart(4,'0')+'.png');
  const missing=[];
  for(let i=0;i<count;i++)if(!await verified(name(i)))missing.push(i);
  console.log('Verified pictures: '+(count-missing.length)+'/'+count);
  if(!missing.length)return;
  const {createServer}=await import('vite'),{chromium}=await import('@playwright/test');
  const server=await createServer({configFile:false,root,logLevel:'error',
    server:{host:'127.0.0.1',port:0,open:false,hmr:false,fs:{strict:true,allow:[root]}}});
  let browser;
  try{
    await server.listen();
    const origin='http://127.0.0.1:'+server.httpServer.address().port;
    browser=await chromium.launch({headless:true,args:process.platform==='linux'?
      ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]});
    const page=await browser.newPage();
    let loaded=false,blocked=false;
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.origin===origin&&!url.pathname.startsWith('/@fs/')&&!(loaded&&url.pathname.endsWith('.glb')))return route.continue();
      if(url.protocol!=='blob:'&&url.protocol!=='data:')blocked=true;
      return route.abort();
    });
    await page.goto(origin+'/?alan-render=1');
    await page.waitForFunction(()=>!!window.__alanRender);
    const meta=await page.evaluate(data=>window.__alanRender.prepare(data),project);
    check(meta.fps===30&&meta.ratio==='16:9'&&Math.ceil(meta.duration*30)===count,'Editor timeline mismatch');
    await page.evaluate(()=>{
      const input=document.createElement('input');
      input.type='file';input.id='privateActor';input.hidden=true;document.body.appendChild(input);
    });
    await page.locator('#privateActor').setInputFiles({name:'actor.glb',mimeType:'model/gltf-binary',buffer:actor});
    const proof=await page.evaluate(async()=>{
      const {usePresenterAsset,loadAlan,presenterAssetRevision}=await import('/src/presenter.js');
      const input=document.getElementById('privateActor');
      const caps=await usePresenterAsset(input.files[0]);input.remove();
      const model=(await loadAlan('original')).parser.json;
      return {joints:model.skins[0].joints.length,meshes:model.meshes.length,revision:presenterAssetRevision(),
        mouth:caps.visemeCount,channels:caps.arkitCount};
    });
    check(proof.joints===rig.joints&&proof.meshes===rig.meshes&&proof.revision===1&&!blocked,'Private actor not confirmed');
    loaded=true;console.log('Local rig:',proof);
    let done=count-missing.length;
    for(const i of missing){
      const data=Buffer.from(await page.evaluate(i=>window.__alanRender.frame(i/30,1920,1080),i),'base64');
      check(!blocked&&data.readUInt32BE(16)===1920&&data.readUInt32BE(20)===1080,'Frame or private asset mismatch');
      await atomicWrite(name(i),data);
      await atomicWrite(name(i)+'.sha256',sha(data));
      if(++done%30===0||done===count)console.log('Frames '+done+'/'+count);
    }
  }finally{await browser?.close();await server.close()}
}

if(process.argv[1]&&resolve(process.argv[1])===self){
  try{await renderPrivate(process.argv.slice(2))}catch(e){console.error(e.message);process.exitCode=1}
}
