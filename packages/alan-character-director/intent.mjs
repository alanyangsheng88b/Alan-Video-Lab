import {EXPRESSIONS, MOTIONS, POSES} from '../alan-character-core/index.mjs';
import {promptText} from './provider.mjs';

export const PROMPTS=Object.freeze({
  A:'让 Alan 右手拿起 PCB，左手指向板上的芯片，头部略微低下，眼睛看着芯片，身体自然前倾。',
  B:'Alan 先疑惑地看着芯片，然后突然理解原理，露出自然开心的笑容。',
  C:'保持右手不变，让左手靠近 PCB，身体稍微转向镜头，表情自然一点。',
  D:'10 秒：0–2 秒自然站立观察 PCB，2–4 秒右手拿起 PCB，4–6 秒左手指向芯片，6–8 秒疑惑转为开心，8–10 秒面向镜头展示 PCB。'
});
const markers=/(\d+(?:\.\d+)?)\s*(?:秒|s)?\s*[-~至到]\s*(\d+(?:\.\d+)?)\s*(?:秒|s)/gi;
const unitWords={'零':0,'一':1,'二':2,'两':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9,'十':10};
const numerals=s=>s.replace(/[零一二三四五六七八九十两]{1,3}(?=\s*秒)/g,n=>{
  if(n.length===1)return unitWords[n];
  const [t,o]=n.split('十');
  if(n.includes('十'))return (t?unitWords[t]:1)*10+(o?unitWords[o]:0);
  return n;
});
const board=/PCB|线路板|电路板|板子|板卡|板上/i;
const chip=/芯片|\bIC\b|晶片/i;
const probe=/探头|探棒|表笔|测量笔|探针/;
function prop(s,fallback){
  return probe.test(s)?'probe':board.test(s)&&!(/板上/.test(s)&&chip.test(s))?'pcb':chip.test(s)?'chip':fallback;
}
const whichSide=s=>s==='左'?'left':s==='右'?'right':'both';
const other=s=>s==='left'?'right':'left';
const gesture=/拿起|握住|握着|手持|握持|拿着|托起|接住|拿住|提起|捏起|抓住|抓起|拿|抓握|指向|指着|指出|指到|靠近|移近|伸向|靠拢|贴近|松开|放下|放开|释放|握拳|攥紧|张开|摊开|举起|抬起|抬高|抬手|放低/g;
function action(word){
  if(/指/.test(word))return 'point';
  if(/近|靠拢|伸向/.test(word))return 'near';
  if(/放下|放开|释放|松开/.test(word))return 'release';
  if(/握拳|攥紧/.test(word))return 'fist';
  if(/张开|摊开/.test(word))return 'open';
  if(/举|抬/.test(word))return 'raise';
  if(/放低/.test(word))return 'lower';
  return 'take';
}

function handsOf(text,ctx,protectedHands) {
  const hands=[];
  const clauses=text
    .replace(/(左|右|双|两)(?:边的)?手/g,'，$1手')
    .split(/[，。；、,;。\n]/).filter(Boolean);
  let subject,holder;
  const selected=ctx.selection?.bone;
  for(const clause of clauses){
    const side=clause.match(/([左右双两])手/);
    if(side)subject=whichSide(side[1]);
    if(/保持|不变|别动|锁定|不要动|固定住/.test(clause))continue;
    if(/头|眉|肩/.test(clause)&&!side&&!/拿起|指向|靠近/.test(clause))continue;
    for(const found of clause.matchAll(gesture)) {
      const kind=action(found[0]);
      const target=prop(clause.slice(found.index),prop(clause,ctx.selection?.object??'pcb'));
      let hand=side?subject:/另一只手|另一手/.test(clause)&&holder?other(holder):
        kind==='point'&&holder?other(holder):selected?.startsWith('LeftHand')?'left':selected?.startsWith('RightHand')?'right':
        subject??(kind==='point'||protectedHands.includes('right')?'left':'right');
      if(kind==='take')holder=hand;
      if(hand==='both'&&kind==='point')throw Error('请指定指向的手：左手或右手。');
      if(protectedHands.some(h=>h===hand||hand==='both'))throw Error('同一只手不能同时锁定和修改。请指定另一只手。');
      const item={kind,hand,target};
      if(!hands.some(x=>x.kind===kind&&x.hand===hand&&x.target===target))hands.push(item);
    }
  }
  if(hands.length>6)throw Error('单个阶段动作过多，请按时间段拆开。');
  const take=hands.find(x=>x.kind==='take');
  if(take&&hands.some(x=>x.kind==='point'&&(x.hand===take.hand||take.hand==='both')))
    throw Error('一只手不能在同一阶段同时拿取和指向。请改用另一只手或拆分时间段。');
  return hands;
}
function parseProtection(s){
  const held=[];
  for(const c of s.split(/[，。；、,;。\n]/)){
    const match=c.match(/(?:保持|别动|锁定|不要动|不要移动|固定|保留|别碰|不改|不动|请勿修改)([左右双两])手|([左右双两])手.{0,7}(?:不动|不变|锁定|固定|别动|不改)/);
    if(match){
      const side=whichSide(match[1]??match[2]);
      held.push(...(side==='both'?['left','right']:[side]));
    }
  }
  return [...new Set(held)];
}
function offsetOf(text,ctx) {
  const match=text.match(/(?:向|往|朝)(左|右|上|下|前|后)(?:移动|平移|移|挪动|挪|推|拉)?(\d+(?:\.\d+)?)(毫米|厘米|公分|米|mm|cm|m)/i);
  if(!match)return;
  const [,direction,n,unit]=match;
  const distance=Number(n)*({毫米:.001,mm:.001,厘米:.01,公分:.01,cm:.01,米:1,m:1})[unit.toLowerCase()];
  if(!(distance>0&&distance<=.3))throw RangeError('局部移动请指定 0–30 厘米范围内的正数。');
  const offset={左:[-1,0,0],右:[1,0,0],上:[0,1,0],下:[0,-1,0],前:[0,0,1],后:[0,0,-1]}[direction].map(x=>x*distance);
  const name=text.match(/(左|右)(手|脚)/);
  const bone=name?(name[1]==='左'?'Left':'Right')+(name[2]==='手'?'Hand':'Foot'):ctx.selection?.bone;
  const object=prop(text,/道具|物体|器件/.test(text)?ctx.selection?.object:null);
  if(!name&&object)return {object,offset};
  if(!/^(Left|Right)(Hand|Foot)$/.test(bone))throw Error('请先选择手、脚或器件，再描述移动方向和距离。');
  return {bone,offset};
}
function act(s,ctx) {
  const text=s.replace(/\s+/g,'');
  const protectedHands=parseProtection(text);
  if(/(?:不要|禁止|切勿|别让|不许)(?!动[左右双两]手|移动[左右双两]手)/.test(text))
    throw Error('本机规则不推断否定目标。可先锁定不修改的关节，再描述需要的动作。');
  const offset=offsetOf(text,ctx);
  if(offset?.bone&&protectedHands.some(h=>offset.bone.toLowerCase().startsWith(h)))throw Error('不能移动要求保留的关节。');
  const hands=offset?[]:handsOf(text,ctx,protectedHands);
  const look=text.match(/(?:看着|观察|注视|看向|盯住|凝视|望向|看一眼|看|瞄准|视线转向)([^，。；,;\n]{0,14})/);
  const object=prop(text,ctx.selection?.object??'pcb');
  const at=look?(/镜头|观众|前方/.test(look[1])?'lens':prop(look[1],object)):null;
  const reveal=/疑惑|不解|困惑|纳闷|皱眉|疑问/.test(text)&&/明白|理解|恍然|开心|欢笑|笑容|高兴|微笑|大悟|想通/.test(text);
  const emotion=EXPRESSIONS.find(e=>text.includes(e.label))?.id??
    (/高兴|喜悦/.test(text)?'happy':/笑容|笑着|笑一笑/.test(text)?'smile':
      /好奇|困惑|不解|纳闷/.test(text)?'curious':/愤怒/.test(text)?'angry':
        /伤心/.test(text)?'sad':/放松|自然表情|表情自然|柔和/.test(text)?'soften':null);
  const holdSeconds=Number(text.match(/(?:皱眉|疑惑|保持|停顿)(\d+(?:\.\d+)?)秒/)?.[1])||undefined;
  const headDown=/低头|低下|俯视|垂下|低一点/.test(text);
  const turn=/转向镜头|转向观众|正对镜头|面向镜头|面向观众/.test(text);
  const lean=/前倾|俯身|探身|弯腰/.test(text);
  const region=/仅|只[改调动]|局部/.test(text)?
    /眉/.test(text)?'brows':/眼/.test(text)?'eyes':/嘴|唇|颌/.test(text)?'mouth':/颊/.test(text)?'cheeks':'all':'all';
  const fullBody=hands.length===0&&!reveal&&!at&&!turn;
  const direct=fullBody&&MOTIONS.find(k=>text.includes(k.label))?.id;
  const clip=direct||(fullBody?[
    [/挥手|打招呼/,'greet'],[/走路|行走|散步/,'walk'],[/小跑|跑步/,'run'],[/讲解|解说/,'explain'],
    [/转身/,'pivot'],[/点头/,'affirm'],[/摇头/,'deny'],[/鞠躬/,'finish'],[/思考/,'reason']
  ].find(([regex])=>regex.test(text))?.[1]:null);
  const pose=!clip&&!hands.length?(POSES.find(k=>text.includes(k.label))?.id??(/自然站立|立正/.test(text)?'attention':null)):null;
  const pct=text.match(/(?:强度|力度|幅度)(\d{1,3})%/);
  if(pct&&+pct[1]>100)throw Error('强度应在 0–100% 之间。');
  const gain=pct?Number(pct[1])/100:/轻微|一点点|微微/.test(text)?.65:1;
  return {hands,offset,protectedHands,reveal,emotion,holdSeconds,headDown,look:at,turn,lean,region,clip:clip||null,pose,gain,
    blink:/眨眼|眨一下/.test(text),furrow:/皱眉/.test(text),show:/展示|呈现/.test(text)};
}

function timedParts(text){
  const marks=[...text.matchAll(markers)];
  if(marks.length>12)throw Error('每次最多编排 12 个阶段。');
  return marks.map((m,i)=>{
    const start=Number(m[1]),end=Number(m[2]);
    if(!(start>=0&&end<=30&&end-start>=.2)||i&&start<Number(marks[i-1][2]))
      throw RangeError('各段时间必须递增、互不重叠，每段最少 0.2 秒，总长不超过 30 秒。');
    return {start,end,label:text.slice(m.index+m[0].length,marks[i+1]?.index??text.length).replace(/^[：:\s]+|[，。；,;\s-]+$/g,'').trim()};
  });
}
export function parseIntent(input,ctx={}) {
  let text=numerals(promptText(input).normalize('NFKC').replace(/[–—−～]/g,'-'));
  const dialogue=[];
  text=text.replace(/(?:台词|配音|旁白|说出|说)[：:\s]*[“「"]([^”」"]+)[”」"]/g,(_,v)=>{dialogue.push(v);return ''});
  if(dialogue.length>1)throw Error('先逐段生成台词，以保留可编辑的口型时间。');
  if(/[<>{}]|(?:javascript|https?|data):/i.test(text))
    throw Error('本机规则只接收动作描述。结构化命令请使用 JSON 导入。');
  const parts=timedParts(text);
  const spans=parts.length?parts.map(b=>({...b,goal:act(b.label,ctx)})):[{goal:act(text,ctx)}];
  const demo=parts.length===5&&spans[0].goal.look==='pcb'&&
    spans[1].goal.hands.some(h=>h.hand==='right'&&h.kind==='take'&&h.target==='pcb')&&
    spans[2].goal.hands.some(h=>h.hand==='left'&&h.kind==='point')&&
    spans[3].goal.reveal&&spans[4].goal.turn&&spans[4].goal.show;
  const requested=parts.length?parts.at(-1).end:
    Number(text.match(/(?:时长|总长|持续|动画|生成|^)(\d+(?:\.\d+)?)\s*秒/)?.[1])||undefined;
  if(requested!==undefined&&(requested<.2||requested>30))throw Error('单次编排应在 0.2–30 秒之间。');
  return {dialogue:dialogue[0],spans,requested,demo,loop:/循环播放|循环演示/.test(text)};
}
