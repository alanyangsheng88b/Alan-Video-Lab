import http from 'node:http';
import {validateScene,IR_SPEC} from '../src/scene-ir.mjs';
const provider=process.env.AI_PROVIDER||'openai',key=process.env.AI_API_KEY||'';
const model=process.env.AI_MODEL||({openai:'gpt-4o-mini',compatible:'gpt-4o-mini',ollama:'qwen2.5',claude:'claude-sonnet-4-6',gemini:'gemini-2.5-flash'}[provider]);
if(!model||!['openai','compatible','ollama','claude','gemini'].includes(provider))throw Error('Unsupported AI_PROVIDER');
const endpoint=new URL(process.env.AI_ENDPOINT||({openai:'https://api.openai.com/v1/chat/completions',compatible:'https://api.openai.com/v1/chat/completions',ollama:'http://127.0.0.1:11434/v1/chat/completions',claude:'https://api.anthropic.com/v1/messages',gemini:'https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent'}[provider]));
if(endpoint.protocol!=='https:'&&!(endpoint.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(endpoint.hostname)))throw Error('AI endpoint requires HTTPS or loopback');
if(!key&&provider!=='ollama')throw Error('Set AI_API_KEY on the trusted local server');
const allowed=new Set(['http://localhost:5173','http://127.0.0.1:5173','http://localhost:4173','http://127.0.0.1:4173','https://alan-video-lab.pages.dev',...(process.env.ALLOWED_ORIGINS||'').split(',').map(x=>x.trim()).filter(Boolean)]);
async function bounded(stream,max){let bytes=0;const chunks=[];for await(const c of stream){const b=Buffer.from(c);bytes+=b.length;if(bytes>max)throw Error('response or request too large');chunks.push(b)}return Buffer.concat(chunks).toString('utf8')}
async function generate(prompt,current,signal,repair=''){
 const user=JSON.stringify({prompt,current,validationFeedback:repair||undefined});
 let body,headers={'Content-Type':'application/json'};
 if(provider==='claude'){headers['x-api-key']=key;headers['anthropic-version']='2023-06-01';body={model,max_tokens:12000,system:IR_SPEC,messages:[{role:'user',content:user}]}}
 else if(provider==='gemini'){headers['x-goog-api-key']=key;body={system_instruction:{parts:[{text:IR_SPEC}]},contents:[{parts:[{text:user}]}],generationConfig:{responseMimeType:'application/json',maxOutputTokens:16000}}}
 else{if(key)headers.Authorization='Bearer '+key;body={model,messages:[{role:'system',content:IR_SPEC},{role:'user',content:user}],response_format:{type:'json_object'}}}
 const response=await fetch(endpoint,{method:'POST',headers,body:JSON.stringify(body),signal,redirect:'error'});
 if(!response.ok)throw Error('Provider HTTP '+response.status);
 const payload=JSON.parse(await bounded(response.body,1024*1024));
 const result=provider==='claude'?payload.content?.filter(x=>x.type==='text').map(x=>x.text).join(''):provider==='gemini'?payload.candidates?.[0]?.content?.parts?.filter(x=>!x.thought).map(x=>x.text).join(''):payload.choices?.[0]?.message?.content;
 if(typeof result!=='string'||result.length>300000)throw Error('Invalid provider response');
 return validateScene(JSON.parse(result.trim().replace(/^\x60\x60\x60(?:json)?\s*/i,'').replace(/\s*\x60\x60\x60$/,'')));
}
let busy=false;
const send=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data))};
const server=http.createServer(async(req,res)=>{
 const origin=req.headers.origin;
 if(!allowed.has(origin)||!['localhost:8787','127.0.0.1:8787'].includes(req.headers.host)){return send(res,403,{error:'Origin or host rejected'})}
 res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Vary','Origin');res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');res.setHeader('Access-Control-Allow-Headers','Content-Type');res.setHeader('Access-Control-Allow-Private-Network','true');
 if(req.method==='OPTIONS'){res.writeHead(204).end();return}
 if(req.method!=='POST'||!['/generate','/status'].includes(req.url))return send(res,404,{error:'Not found'});
 if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return send(res,415,{error:'JSON required'});
 if(req.url==='/status')return send(res,200,{provider,model,configured:true});
 if(busy)return send(res,429,{error:'One generation at a time'});
 busy=true;
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),90000);
 res.on('close',()=>{if(!res.writableEnded)controller.abort()});
 try{const p=JSON.parse(await bounded(req,350000));if(typeof p.prompt!=='string'||!p.prompt.trim()||p.prompt.length>4000)throw Error('Invalid prompt');
 const current=p.current==null?null:validateScene(p.current);let scene;try{scene=await generate(p.prompt,current,controller.signal)}catch(e){if(!(e instanceof SyntaxError)&&!e.message.startsWith('Scene IR:'))throw e;scene=await generate(p.prompt,current,controller.signal,'Previous response was invalid. Return complete corrected JSON. '+String(e.message).slice(0,200))}send(res,200,scene);
 }catch(e){if(!res.destroyed)send(res,502,{error:e.message.startsWith('Scene IR:')?e.message:'Provider request or scene validation failed'});
 }finally{clearTimeout(timer);busy=false}
});
server.requestTimeout=100000;server.listen(8787,'127.0.0.1',()=>console.log('ALAN local AI provider ready: '+provider+' / '+model));
