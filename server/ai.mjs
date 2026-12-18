import http from 'node:http';
import {instruction,validateRequest,validateIntent} from '../src/one-ai-assistant.mjs';
import {validateScene,IR_SPEC} from '../src/scene-ir.mjs';
import {FILM_SPEC,compileFilm} from '../src/film-director.mjs';
import {voiceConfig,synthesizeVoice,probeExistingVoice} from './minimax-voice.mjs';
const provider=process.env.AI_PROVIDER||'openai',key=process.env.AI_API_KEY||'';
const model=process.env.AI_MODEL||({openai:'gpt-4o-mini',compatible:'gpt-4o-mini',ollama:'qwen2.5',claude:'claude-sonnet-4-6',gemini:'gemini-2.5-flash'}[provider]);
if(!model||!['openai','compatible','ollama','claude','gemini'].includes(provider))throw Error('Unsupported AI_PROVIDER');
const endpoint=new URL(process.env.AI_ENDPOINT||({openai:'https://api.openai.com/v1/chat/completions',compatible:'https://api.openai.com/v1/chat/completions',ollama:'http://127.0.0.1:11434/v1/chat/completions',claude:'https://api.anthropic.com/v1/messages',gemini:'https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent'}[provider]));
if(endpoint.protocol!=='https:'&&!(endpoint.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(endpoint.hostname)))throw Error('AI endpoint requires HTTPS or loopback');
const aiConfigured=!!key||provider==='ollama';if(!aiConfigured&&!(voiceConfig().key&&voiceConfig().voiceId))throw Error('Set AI_API_KEY or MiniMax voice credentials on the trusted local server');
const allowed=new Set(['http://localhost:5173','http://127.0.0.1:5173','http://localhost:4173','http://127.0.0.1:4173','https://alan-video-lab.pages.dev',...(process.env.ALLOWED_ORIGINS||'').split(',').map(x=>x.trim()).filter(Boolean)]);
async function bounded(stream,max){let bytes=0;const chunks=[];for await(const c of stream){const b=Buffer.from(c);bytes+=b.length;if(bytes>max)throw Error('response or request too large');chunks.push(b)}return Buffer.concat(chunks).toString('utf8')}
async function generate(prompt,current,signal,repair='',film=null,assistant=false){
 const spec=assistant?instruction:film?FILM_SPEC:IR_SPEC;
 const user=assistant?JSON.stringify({prompt}):JSON.stringify({prompt,current,film,validationFeedback:repair||undefined});
 let body,headers={'Content-Type':'application/json'};
 if(provider==='claude'){headers['x-api-key']=key;headers['anthropic-version']='2023-06-01';body={model,max_tokens:assistant?512:12000,system:spec,messages:[{role:'user',content:user}]}}
 else if(provider==='gemini'){headers['x-goog-api-key']=key;body={system_instruction:{parts:[{text:spec}]},contents:[{parts:[{text:user}]}],generationConfig:{responseMimeType:'application/json',maxOutputTokens:assistant?512:16000}}}
 else{if(key)headers.Authorization='Bearer '+key;body={model,...(assistant?{max_tokens:512}:{}),messages:[{role:'system',content:spec},{role:'user',content:user}],response_format:{type:'json_object'}}}
 const response=await fetch(endpoint,{method:'POST',headers,body:JSON.stringify(body),signal,redirect:'error'});
 if(!response.ok)throw Error('Provider HTTP '+response.status);
 const payload=JSON.parse(await bounded(response.body,1024*1024));
 const result=provider==='claude'?payload.content?.filter(x=>x.type==='text').map(x=>x.text).join(''):provider==='gemini'?payload.candidates?.[0]?.content?.parts?.filter(x=>!x.thought).map(x=>x.text).join(''):payload.choices?.[0]?.message?.content;
 if(typeof result!=='string'||result.length>300000)throw Error('Invalid provider response');
 const raw=JSON.parse(result.trim().replace(/^\x60\x60\x60(?:json)?\s*/i,'').replace(/\s*\x60\x60\x60$/,''));return assistant?validateIntent(raw):film?compileFilm(raw,film.duration,film.ratio,film.fps):validateScene(raw);
}
let busy=false;
const send=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data))};
const server=http.createServer(async(req,res)=>{
 const origin=req.headers.origin;
 // The optional assistant must be reverse-proxied on the editor's own origin.
 // The reverse proxy authenticates the user and overwrites a private header.
 // No implicit opt-in via ALLOWED_ORIGINS, loopback or another editor mode.
 const assistant=req.url==='/api/alan/assistant';
 if(assistant){
  const target=process.env.ALAN_ASSISTANT_ORIGIN,secret=process.env.ALAN_ASSISTANT_PROXY_KEY;
  const readOnly=req.method==='GET'&&!origin&&req.headers['sec-fetch-site']==='same-origin';
  if(!aiConfigured||!target||!secret||secret.length<32||req.headers['x-alan-proxy-key']!==secret||
     !['localhost:8787','127.0.0.1:8787'].includes(req.headers.host)||
     (origin!==target&&!readOnly)||(req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin'))
   return send(res,403,{error:'Assistant unavailable'});
  if(req.method==='GET')return send(res,200,{version:1,enabled:true});
  if(req.method!=='POST')return send(res,405,{error:'Method not allowed'});
 }
 else{
 if(!allowed.has(origin)||!['localhost:8787','127.0.0.1:8787'].includes(req.headers.host)){return send(res,403,{error:'Origin or host rejected'})}
 res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Vary','Origin');res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');res.setHeader('Access-Control-Allow-Headers','Content-Type');res.setHeader('Access-Control-Allow-Private-Network','true');
 if(req.method==='OPTIONS'){res.writeHead(204).end();return}
 if(req.method!=='POST'||!['/generate','/status','/film','/voice','/voice/status'].includes(req.url))return send(res,404,{error:'Not found'});
 }
 if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return send(res,415,{error:'JSON required'});
 if(req.url==='/status')return send(res,200,{provider,model,configured:aiConfigured,voiceConfigured:!!(voiceConfig().key&&voiceConfig().voiceId),voicePaidEnabled:voiceConfig().paidEnabled});
 if(req.url==='/voice'&&!voiceConfig().paidEnabled)return send(res,403,{error:'MiniMax billing disabled'});
 if(busy)return send(res,429,{error:'One generation at a time'});
 busy=true;
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),assistant?30000:req.url==='/voice/status'?10000:90000);
 res.on('close',()=>{if(!res.writableEnded)controller.abort()});
 try{
  const p=JSON.parse(await bounded(req,assistant||req.url==='/voice/status'?4096:350000));
  if(req.url==='/voice/status'){
   if(!p||Array.isArray(p)||typeof p!=='object'||Object.keys(p).length)return send(res,400,{error:'Empty object required'});
   const status=await probeExistingVoice(voiceConfig(),controller.signal);
   if(!res.destroyed)send(res,200,status);
   return;
  }
  if(req.url==='/voice'&&p?.confirmPaid!==true)return send(res,403,{error:'Explicit paid confirmation required'});
  if(assistant){
   try{validateRequest(p)}catch{return send(res,400,{error:'Invalid assistant request'})}
   const command=await generate(p.prompt,null,controller.signal,'',null,true);
   return send(res,200,{requestId:p.requestId,command});
  }
  if(req.url==='/voice'){const result=await synthesizeVoice(p.text,voiceConfig(),controller.signal);if(!res.destroyed){res.writeHead(200,{'Content-Type':'audio/mpeg','Cache-Control':'no-store'});res.end(result.audio)}return}if(!aiConfigured)throw Error('AI model not configured');if(typeof p.prompt!=='string'||!p.prompt.trim()||p.prompt.length>4000)throw Error('Invalid prompt');
 const film=req.url==='/film'?{duration:p.duration,ratio:p.ratio,fps:p.fps}:null;if(film&&(!Number.isFinite(film.duration)||film.duration<1||film.duration>60||!['4:3','16:9','9:16','1:1'].includes(film.ratio)||![30,60].includes(film.fps)))throw Error('Invalid film settings');const current=p.current==null?null:validateScene(p.current);let scene;try{scene=await generate(p.prompt,current,controller.signal,'',film)}catch(e){if(!(e instanceof SyntaxError)&&!e.message.startsWith('Scene IR:')&&!e.message.startsWith('Film IR:'))throw e;scene=await generate(p.prompt,current,controller.signal,'Previous response was invalid. Return complete corrected JSON. '+String(e.message).slice(0,200),film)}send(res,200,scene);
 }catch(e){if(!res.destroyed)send(res,502,{error:/^(Scene IR|Film IR):/.test(e.message)?e.message:'Provider request or scene validation failed'});
 }finally{clearTimeout(timer);busy=false}
});
server.requestTimeout=100000;server.listen(8787,'127.0.0.1',()=>console.log('ALAN local AI provider ready: '+provider+' / '+model));
