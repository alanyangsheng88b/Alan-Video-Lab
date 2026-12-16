// Trusted local broker only. Never put this configuration into SceneIR or a browser bundle.
export function voiceConfig(env=process.env){
  return {
    key:env.MINIMAX_API_KEY?.trim()||'',
    voiceId:env.MINIMAX_VOICE_ID?.trim()||'',
    model:env.MINIMAX_SPEECH_MODEL||'speech-2.8-hd',
    region:env.MINIMAX_REGION,
    paidEnabled:env.ALAN_MINIMAX_ALLOW_PAID==='1'
  };
}

function origin(config){
  // The same key must never be tried in a different jurisdiction on failure.
  if(config.region==='cn')return 'https://api.minimax.cn';
  if(config.region==='global')return 'https://api.minimax.io';
  return null;
}

function post(config,body,signal){
  return {method:'POST',redirect:'error',cache:'no-store',credentials:'omit',signal,
    headers:{Authorization:'Bearer '+config.key,'Content-Type':'application/json'},
    body:JSON.stringify(body)};
}

async function jsonWithin(response,limit){
  const chunks=[];
  let size=0;
  for await(const chunk of response.body){
    size+=chunk.byteLength;
    if(size>limit)throw Error('Response too large');
    chunks.push(Buffer.from(chunk));
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

// Only the query type goes on the wire. No candidate ID, reference recording,
// narration, inventory contents, remote errors, or access tokens are returned.
export async function probeExistingVoice(config=voiceConfig(),signal=AbortSignal.timeout(10000),request=fetch){
  const status=(state,listed=null)=>({state,listed,paidEnabled:config.paidEnabled===true});
  if(!config.key||!config.voiceId)return status('not_configured');
  const base=origin(config);
  if(!base)return status('region_required');
  try{
    const r=await request(base+'/v1/get_voice',post(config,{voice_type:'all'},signal));
    if(!r.ok){
      await r.body?.cancel();
      return status(r.status===401||r.status===403?'auth_failed':'unavailable');
    }
    const p=await jsonWithin(r,2*1024*1024);
    const code=p?.base_resp?.status_code;
    // In particular, a missing API key can give HTTP 200 with status_code 1004.
    if(code!==0)return status(code===1004?'auth_failed':'unavailable');
    const groups=[p.system_voice,p.voice_cloning,p.voice_generation].filter(rows=>rows!=null);
    if(!groups.length||groups.some(rows=>!Array.isArray(rows)||
      rows.some(row=>!row||typeof row.voice_id!=='string')))return status('unavailable');
    const listed=groups.some(rows=>rows.some(row=>row.voice_id===config.voiceId));
    // A newly cloned or generated voice may not be listed until formal synthesis.
    // Never activate/re-enroll one to disambiguate absence.
    return status(listed?'listed':'not_listed',listed);
  }catch{
    return status('unavailable');
  }
}

export function assertVoiceBilling(config){
  if(!config.key||!config.voiceId)throw Error('Configure MINIMAX_API_KEY and MINIMAX_VOICE_ID on local server');
  if(config.paidEnabled!==true)throw Error('MiniMax billing disabled');
  if(!origin(config))throw Error('Select a MiniMax region on the trusted local server');
}

export async function synthesizeVoice(text,config=voiceConfig(),signal=AbortSignal.timeout(90000),request=fetch){
  assertVoiceBilling(config);
  if(typeof text!=='string'||!text.trim()||text.length>3000)throw Error('Invalid narration text');
  const check=await probeExistingVoice(config,AbortSignal.any([signal,AbortSignal.timeout(10000)]),request);
  if(check.listed!==true||signal.aborted)throw Error('MiniMax existing voice not verified');
  const payload={
    model:config.model,text,stream:false,language_boost:'auto',output_format:'hex',
    voice_setting:{voice_id:config.voiceId,speed:1,vol:1,pitch:0},
    audio_setting:{sample_rate:32000,bitrate:128000,format:'mp3',channel:1},
    subtitle_enable:true,subtitle_type:'word'
  };
  // Never auto-retry a billable request, including ambiguous network timeouts.
  // Raw provider errors and JSON parse failures may contain private material.
  try{
    const r=await request(origin(config)+'/v1/t2a_v2',post(config,payload,signal));
    if(!r.ok){
      await r.body?.cancel();
      throw Error('Provider unavailable');
    }
    const p=await jsonWithin(r,24*1024*1024),hex=p.data?.audio;
    if(p.base_resp?.status_code!==0||typeof hex!=='string'||!hex.length||hex.length%2||!/^[0-9a-f]+$/i.test(hex))
      throw Error('Invalid voice response');
    return {
      audio:Buffer.from(hex,'hex'),duration:Number(p.extra_info?.audio_length)/1000||null,
      subtitleAvailable:typeof p.data?.subtitle_file==='string'||typeof p.subtitle_file==='string'
    };
  }catch{
    throw Error('MiniMax synthesis unavailable');
  }
}
