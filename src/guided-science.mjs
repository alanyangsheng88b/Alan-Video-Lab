import {createScienceFilm,speechEnvelope} from './science-film.mjs';
import {visemeTimeline} from './facial-rig.mjs';
import {validateScene} from './scene-ir.mjs';

// Only parse an explicitly timed phrase. "2DEG" and part numbers are not durations.
export function guideSeconds(prompt){
  const match=String(prompt).normalize('NFKC').match(/(-?\d+(?:\.\d+)?|半|[零〇一二两三四五六七八九十百]+)\s*(秒|分钟|s\b)/i);
  if(!match)return null;
  const token=match[1].replaceAll('两','二').replaceAll('〇','零');
  const digit=s=>'零一二三四五六七八九'.indexOf(s);
  let amount=Number(token);
  if(token==='半')amount=.5;
  else if(/^[一二三四五六七八九]?十[一二三四五六七八九]?$/.test(token)){
    const [tens,ones]=token.split('十');
    amount=(tens?digit(tens):1)*10+(ones?digit(ones):0);
  }else if(/^[零一二三四五六七八九]$/.test(token))amount=digit(token);
  return amount*(match[2]==='分钟'?60:1);
}

export function planGuidedFilm(prompt,seconds,{at=0,ratio='16:9',fps=30}={}){
  const duration=Number(seconds);
  if(!Number.isInteger(duration)||duration<6||duration>60)throw Error('时长请填 6 到 60 的整数秒。');
  if(at+duration>60)throw Error('自动分镜生成与追加暂限总时长 60 秒。当前工程还可加 '+Math.max(0,Math.floor(60-at))+' 秒，请缩短时长或另建工程。');
  return createScienceFilm(prompt,{duration,ratio,fps});
}

// A draft is never the live project. Keep geometry, targets and timing untouched.
export function reviseGuidedFilm(draft,lines){
  if(lines.length!==draft.narration.length)throw Error('分镜已变更，请返回重新生成。');
  const film=structuredClone(draft);
  const captions=film.clips.filter(c=>c.track===4),actors=film.clips.filter(c=>c.track===7);
  for(const [i,line] of lines.entries()){
    const text=line.trim();
    if(!text||text.length>180)throw Error('第 '+(i+1)+' 段需填写 1 到 180 个字符。');
    if(text===film.narration[i].text)continue;
    film.narration[i].text=captions[i].text=text;
    const actor=actors[i],face=actor.ir.presenter.face;
    face.speech=speechEnvelope(text,actor.duration);
    face.visemes=visemeTimeline(text,actor.duration);
    actor.ir=validateScene(actor.ir);
  }
  return film;
}
