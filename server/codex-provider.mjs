// User-initiated official CLI only; no HTTP endpoint, no private web API, no generated code execution.
import {spawn,spawnSync} from 'node:child_process';
import {mkdir,mkdtemp,readFile,writeFile,rename,rm,realpath,stat} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {validateScene} from '../src/scene-ir.mjs';
import {taskText} from '../src/procedural.mjs';
const [command,workspace='workspace',prompt,currentPath]=process.argv.slice(2);
const env={...process.env};for(const k of ['OPENAI_API_KEY','CODEX_API_KEY','AI_API_KEY','OPENAI_BASE_URL','OPENAI_API_BASE'])delete env[k];
function loginStatus(){
 const s=spawnSync('codex',['login','status'],{encoding:'utf8',timeout:15000,maxBuffer:65536,env});
 if(s.error)throw Error('Codex CLI unavailable: '+s.error.code);
 const result=(s.stdout??'')+' '+(s.stderr??'');
 if(s.status!==0||!/logged in using chatgpt/i.test(result)||/api key/i.test(result))throw Error('ChatGPT login not confirmed. Run codex login and codex login status manually; API-key mode not accepted.');
 return 'ChatGPT account login detected (not a model call or a guarantee of remaining allowance).';
}
let temp;
try{
 if(!['status','generate'].includes(command))throw Error('Usage: npm run ai:codex -- status | generate workspace "prompt" [current.scene.json]');
 console.log(loginStatus());if(command==='generate'){
  if(!prompt?.trim()||prompt.length>4000)throw Error('Prompt required, max 4000 characters');
  const root=resolve(workspace);await mkdir(root,{recursive:true});const actual=await realpath(root),sceneDir=join(actual,'scenes');await mkdir(sceneDir,{recursive:true});if(await realpath(sceneDir)!==sceneDir)throw Error('Workspace scenes symlink rejected');
  let current=null;if(currentPath){const s=await stat(currentPath);if(!s.isFile()||s.size>1000000)throw Error('Current scene must be JSON <=1MB');current=validateScene(JSON.parse(await readFile(currentPath,'utf8')))}
  temp=await mkdtemp(join(tmpdir(),'alan-codex-'));const answer=join(temp,'answer.json');
  console.log('Starting explicit Codex task. ChatGPT plan allowance/authorized credits may apply. No paid API fallback.');
  const text=taskText(prompt,current)+'\nReturn JSON only. Do not run scripts, read local files, use network tools or request elevated permissions.';
  await new Promise((ok,bad)=>{const child=spawn('codex',['-a','never','exec','--sandbox','read-only','--skip-git-repo-check','--output-last-message',answer,'-'],{cwd:temp,env,stdio:['pipe','ignore','ignore'],signal:AbortSignal.timeout(240000)});child.on('error',bad);child.stdin.on('error',bad);child.on('close',code=>code===0?ok():bad(Error('Codex exited '+code+'; check account limits and CLI version in terminal.')));child.stdin.end(text)});
  const size=await stat(answer);if(size.size>1000000)throw Error('Response too large');
  const raw=(await readFile(answer,'utf8')).trim();const scene=validateScene(JSON.parse(raw.replace(/^\x60\x60\x60(?:json)?\s*/i,'').replace(/\s*\x60\x60\x60$/,'')));
  const name=randomUUID(),pending=join(sceneDir,'.'+name+'.tmp'),output=join(sceneDir,name+'.json');await writeFile(pending,JSON.stringify(scene,null,2),{flag:'wx'});await rename(pending,output);console.log('Validated generated scene: '+output+' (scientific review required).');
 }
}catch(e){console.error(e.message);process.exitCode=1}finally{if(temp)await rm(temp,{recursive:true,force:true})}
