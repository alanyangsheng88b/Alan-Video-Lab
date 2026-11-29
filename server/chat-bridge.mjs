// Explicit local file exchange only. No remote endpoints, client automation or execution.
import {mkdir,readFile,writeFile,stat,watch,realpath} from 'node:fs/promises';
import {resolve,join,basename,dirname} from 'node:path';
import {randomUUID} from 'node:crypto';
import {validateScene} from '../src/scene-ir.mjs';
import {taskText} from '../src/procedural.mjs';
const [command,rootArg='workspace',arg,output]=process.argv.slice(2);
const root=resolve(rootArg);
const dirs=['requests','scenes','scripts','assets','storyboards','outputs','revisions'];
async function init(){await mkdir(root,{recursive:true});for(const d of dirs){const p=join(root,d);await mkdir(p,{recursive:true});if(await realpath(p)!==join(await realpath(root),d))throw Error('Workspace subfolder must not be a symlink: '+d)}}
async function validateFile(path){const f=await stat(path);if(!f.isFile()||f.size>1000000)throw Error('Expected JSON file <= 1 MB');return validateScene(JSON.parse(await readFile(path,'utf8')))}
async function convert(path){const ir=await validateFile(path);const id=randomUUID(),file=join(root,'outputs',id+'.project.json');await writeFile(file,JSON.stringify({ratio:'16:9',clips:[{id,kind:'scene',track:1,scene:'generated',name:ir.title,start:0,duration:ir.duration,offset:0,ir}]},null,2),{flag:'wx'});await writeFile(join(root,'revisions',id+'.scene.json'),JSON.stringify(ir,null,2),{flag:'wx'});console.log('Validated project (scientific review still required): '+file);return file}
try{
 await init();
 if(command==='init')console.log('Workspace: '+root);
 else if(command==='request'){if(!arg||arg.length>4000)throw Error('Pass a prompt (1..4000 chars)');const context=output?await validateFile(resolve(output)):null;const file=join(root,'requests',randomUUID()+'.txt');await writeFile(file,taskText(arg,context),{flag:'wx'});console.log(file)}
 else if(command==='import'){if(!arg)throw Error('Pass scene JSON path');await convert(resolve(arg))}
 else if(command==='watch'){console.log('Watching '+join(root,'scenes')+' for new/changed JSON; Ctrl+C stops. No scripts are executed.');const last=new Map();for await(const e of watch(join(root,'scenes'))){const name=e.filename;if(!name||basename(name)!==name||!name.endsWith('.json'))continue;const path=join(root,'scenes',name);try{await new Promise(r=>setTimeout(r,250));if(await realpath(path)!==join(await realpath(root),'scenes',name))throw Error('Symlink rejected');const f=await stat(path);const sig=f.size+':'+f.mtimeMs;if(last.get(name)===sig)continue;await convert(path);last.set(name,sig)}catch(err){console.error(name+': '+err.message)}}}
 else throw Error('Usage: node server/chat-bridge.mjs init|request|import|watch workspace [prompt or JSON path] [optional current scene JSON]');
}catch(e){console.error(e.message);process.exitCode=1}
