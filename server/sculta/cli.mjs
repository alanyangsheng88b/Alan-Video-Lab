// One trusted operator command. The recipe on stdin has no filesystem options.
import {mkdir,writeFile,rm} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {readRequest,generateSculta,failure,ProviderError} from './provider.mjs';
const argv=process.argv.slice(2);
const controller=new AbortController();
for(const sig of ['SIGINT','SIGTERM'])process.once(sig,()=>controller.abort());
let created;
try{
 if(process.stdin.isTTY||argv[0]!=='generate'||argv.length!==3||argv[1]!=='--out'||!argv[2]||argv[2].startsWith('-'))
  throw new ProviderError('USAGE','node server/sculta/cli.mjs generate --out NEW_DIRECTORY < request.json');
 const dest=resolve(argv[2]);
 const request=await readRequest(process.stdin);
 const result=await generateSculta(request,{signal:controller.signal});
 try{await mkdir(dest,{mode:0o700})}
 catch{throw new ProviderError('DESTINATION','请选择不存在的新输出目录，保留已有文件')}
 created=dest;
 const put=(name,data)=>writeFile(join(dest,name),data,{flag:'wx',mode:0o600,signal:controller.signal});
 for(const f of Object.values(result.files))await put(f.name,Buffer.from(f.base64,'base64'));
 await put('model.sculta',result.source);
 await put('result.json',JSON.stringify(result));
 created=null;
 const files=Object.fromEntries(Object.entries(result.files).map(([k,v])=>[k,v.sha256]));
 console.log(JSON.stringify({engine:result.engine,template:result.model.template,files}));
}catch(error){
 if(created)await rm(created,{recursive:true,force:true});
 const {code,message}=failure(error);
 console.error(JSON.stringify({error:{code,message}}));process.exitCode=1;
}
