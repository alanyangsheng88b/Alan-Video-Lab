// Official non-streaming MiniMax T2A; credentials stay on the trusted local server.
export function voiceConfig(env=process.env){return {key:env.MINIMAX_API_KEY||'',voiceId:env.MINIMAX_VOICE_ID||'',model:env.MINIMAX_SPEECH_MODEL||'speech-2.8-hd',region:env.MINIMAX_REGION==='cn'?'cn':'global'}}
export async function synthesizeVoice(text,config=voiceConfig(),signal=AbortSignal.timeout(90000),request=fetch){
 if(!config.key||!config.voiceId)throw Error('Configure MINIMAX_API_KEY and MINIMAX_VOICE_ID on local server');
 if(typeof text!=='string'||!text.trim()||text.length>3000)throw Error('Invalid narration text');
 const endpoint=config.region==='cn'?'https://api.minimaxi.com/v1/t2a_v2':'https://api.minimax.io/v1/t2a_v2';
 const r=await request(endpoint,{method:'POST',redirect:'error',signal,headers:{Authorization:'Bearer '+config.key,'Content-Type':'application/json'},body:JSON.stringify({model:config.model,text,stream:false,language_boost:'auto',output_format:'hex',voice_setting:{voice_id:config.voiceId,speed:1,vol:1,pitch:0},audio_setting:{sample_rate:32000,bitrate:128000,format:'mp3',channel:1},subtitle_enable:true,subtitle_type:'word'})});
 if(!r.ok)throw Error('MiniMax HTTP '+r.status);let size=0;const chunks=[];for await(const c of r.body){size+=c.length;if(size>24*1024*1024)throw Error('Voice response too large');chunks.push(Buffer.from(c))}const p=JSON.parse(Buffer.concat(chunks).toString('utf8')),hex=p.data?.audio;
 if(p.base_resp?.status_code!==0||typeof hex!=='string'||hex.length===0||hex.length%2||!/^[0-9a-f]+$/i.test(hex))throw Error('MiniMax voice generation failed: '+String(p.base_resp?.status_code??'invalid audio'));
 return {audio:Buffer.from(hex,'hex'),duration:Number(p.extra_info?.audio_length)/1000||null,subtitleAvailable:typeof p.data?.subtitle_file==='string'||typeof p.subtitle_file==='string'};
}
