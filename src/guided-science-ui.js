import {guideSeconds,planGuidedFilm,reviseGuidedFilm} from './guided-science.mjs';
import {ELECTRONICS} from './electronics-library.mjs';
import './guided-science.css';

const gestures={wave:'挥手开场',point:'指向器件',explain:'讲解',show:'展示',think:'思考'};
const id=name=>document.getElementById('guide'+name);

export function installGuidedScience(host,{context,insert,notice}){
  const start=document.createElement('button');
  start.id='guideStart';
  start.setAttribute('aria-haspopup','dialog');
  start.innerHTML='<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="5" width="18" height="15" rx="3"/><path d="M3 10h18M7 5l3 5m3-5 3 5m-6 3 4 2-4 2z"/></svg>一句话做科普片';
  // The quick-start row is created by the responsive shell after this initializer.
  queueMicrotask(()=> (document.querySelector('.studio-quick .studio-section-heading')??host).append(start));
  const dialog=document.createElement('dialog');
  dialog.id='guideDialog';
  dialog.setAttribute('aria-labelledby','guideTitle');
  dialog.innerHTML=`
    <div class="guide-top"><strong id="guideTitle">一句话做科普片</strong>
      <button id="guideClose" aria-label="关闭向导">×</button></div>
    <ol class="guide-steps"><li>1　选题</li><li>2　分镜与旁白</li><li>3　预览与导出</li></ol>
    <div id="guideBody">
      <section id="guideTopic">
        <label for="guidePrompt">想讲什么？</label>
        <textarea id="guidePrompt" rows="2" maxlength="240" placeholder="例如：用十二秒讲清氮化镓的工作原理"></textarea>
        <p>本地模板会识别题材和时长，不调用在线 AI。也可以直接选题：</p>
        <div id="guideExamples"></div>
        <label class="guide-duration">影片时长（秒）<input id="guideSeconds" type="number" min="6" max="60" step="1" inputmode="numeric"></label>
        <p id="guideInfo"></p>
      </section>
      <section id="guideReview" hidden>
        <strong id="guideHeading"></strong>
        <p>每段文字都会成为字幕，可直接修改。口型按文字估算，不会自动配音。</p>
        <div id="guideScript"></div>
        <label for="guideRecording">旁白（可选）· 导入自己录好的音频</label>
        <button id="guideAudioPick">选择本地录音</button>
        <input type="file" accept="audio/*" id="guideRecording" hidden>
        <p id="guideAudioStatus" role="status"></p>
        <button id="guideAudioClear" hidden>移除录音</button>
      </section>
      <section id="guideDone" hidden>
        <strong>已写入时间轴</strong><p id="guideSummary"></p>
        <p>导出包含整个工程。MP4 需要 H.264，有声音时还需要 AAC。不支持时，可在兼容浏览器中选择 WebM（VP9 或 VP8 + Opus）。工程 JSON 不包含音频文件，请保留原录音。</p>
        <button id="guideProject">下载工程 JSON</button>
      </section>
    </div>
    <div id="guideStatus" role="alert"></div>
    <div class="guide-actions">
      <button id="guidePlan" class="primary">生成分镜脚本 →</button>
      <button id="guideBack" hidden>返回选题</button>
      <button id="guideCommit" class="primary" hidden>写入时间轴 →</button>
      <button id="guidePreview" class="primary" hidden>播放新片段</button>
      <button id="guideVideo" hidden>导出完整 MP4</button>
    </div>`;
  document.body.append(dialog);
  const prompt=id('Prompt'),seconds=id('Seconds'),recording=id('Recording'),commit=id('Commit');
  let current,draft,audio,probe;
  const error=e=>{id('Status').textContent=e.message};
  const show=step=>{
    ['Topic','Review','Done'].forEach((name,i)=>{
      id(name).hidden=i!==step;
      const marker=dialog.querySelectorAll('li')[i];
      if(i===step)marker.setAttribute('aria-current','step');else marker.removeAttribute('aria-current');
    });
    id('Plan').hidden=step!==0;commit.hidden=id('Back').hidden=step!==1;
    id('Preview').hidden=id('Video').hidden=step!==2;
    id('Status').textContent='';id('Body').scrollTop=0;
  };
  const clearAudio=()=>{
    if(probe){
      probe.onloadedmetadata=probe.onerror=null;
      URL.revokeObjectURL(probe.src);probe.removeAttribute('src');probe.load();probe=null;
    }
    audio=null;recording.value='';id('AudioPick').textContent='选择本地录音';commit.disabled=false;id('AudioClear').hidden=true;
    id('AudioStatus').textContent='不导入录音就只生成画面和字幕。';
  };
  dialog.addEventListener('keydown',event=>event.stopPropagation());
  dialog.addEventListener('close',()=>{clearAudio();draft=null;id('Script').replaceChildren()});
  id('Close').onclick=()=>dialog.close();
  start.onclick=()=>{
    try{current=context()}catch(e){notice(e.message);return}
    const remaining=Math.max(0,Math.floor(60-current.at));
    seconds.value=String(Math.max(6,Math.min(15,remaining)));
    prompt.value='';
    id('Info').textContent=current.ratio+' · '+current.fps+' fps · '+(current.at?
      '从片尾 '+current.at.toFixed(2)+' 秒开始追加，向导还可添加 '+remaining+' 秒。':'可制作 6 至 60 秒的短片。');
    clearAudio();show(0);dialog.showModal();prompt.focus();
  };
  prompt.oninput=()=>{
    const value=guideSeconds(prompt.value);
    if(value!==null)seconds.value=Number.isFinite(value)?String(value):'';
  };
  for(const [,name] of ELECTRONICS){
    const button=document.createElement('button');
    button.textContent=name;button.onclick=()=>{prompt.value='介绍'+name+'的工作原理';seconds.focus()};
    id('Examples').append(button);
  }
  id('Plan').onclick=()=>{
    try{
      draft=planGuidedFilm(prompt.value,seconds.value,current);
      id('Heading').textContent=draft.title+' · '+draft.duration+' 秒 · '+draft.narration.length+' 镜';
      const actors=draft.clips.filter(c=>c.track===7);
      id('Script').replaceChildren(...draft.narration.map((cue,i)=>{
        const label=document.createElement('label'),line=document.createElement('textarea'),meter=document.createElement('small');
        const motion=actors[i].ir.presenter.take[0].mode;
        label.textContent=(i+1)+'　'+cue.start+'–'+cue.end+' 秒　·　大A'+(gestures[motion]??'讲解');
        line.rows=2;line.value=cue.text;line.maxLength=180;
        line.oninput=()=>{meter.textContent=line.value.length>(cue.end-cue.start)*6?'文字较密，建议缩短这段字幕。':''};
        label.append(line,meter);return label;
      }));
      show(1);id('Back').focus({preventScroll:true});
    }catch(e){error(e)}
  };
  id('Back').onclick=()=>{clearAudio();show(0);prompt.focus()};
  id('AudioClear').onclick=clearAudio;
  id('AudioPick').onclick=()=>recording.click();
  recording.onchange=()=>{
    const file=recording.files[0];
    clearAudio();
    if(!file)return;
    id('AudioClear').hidden=false;id('AudioPick').textContent='更换录音';
    commit.disabled=true;
    const report=message=>{id('AudioStatus').textContent=file.name+' · '+message};
    if(!file.type.startsWith('audio/')||file.size>32*1024*1024){
      report('请选择不超过 32 MB 的音频文件，或移除录音。');return;
    }
    report('正在读取录音…');
    probe=new Audio();probe.preload='metadata';
    probe.onerror=()=>{audio=null;commit.disabled=true;report('无法读取，请换用可播放的音频或移除录音。')};
    probe.onloadedmetadata=()=>{
      const duration=probe.duration;
      if(!Number.isFinite(duration)||duration<=0||duration>draft.duration){
        report('录音需在 '+draft.duration+' 秒以内，请更换或移除录音。');return;
      }
      audio={file,duration};
      report(duration.toFixed(2)+' 秒 · 从本片段开头播放，不自动对齐口型。');
      commit.disabled=false;
    };
    probe.src=URL.createObjectURL(file);
  };
  commit.onclick=()=>{
    try{
      const film=reviseGuidedFilm(draft,[...id('Script').querySelectorAll('textarea')].map(line=>line.value));
      insert(current,film,audio);
      id('Summary').textContent=film.duration+' 秒 · 1 个科学场景 · '+film.narration.length+
        ' 段角色与字幕 · '+(audio?'旁白：'+audio.file.name:'无旁白');
      show(2);id('Preview').focus();
    }catch(e){error(e)}
  };
  id('Project').onclick=()=>document.getElementById('jsonOut').click();
  const finish=action=>{
    dialog.close();
    document.querySelector('main').scrollIntoView({block:'start'});
    const control=document.getElementById(action);
    control.focus({preventScroll:true});control.click();
  };
  id('Preview').onclick=()=>finish('play');
  id('Video').onclick=()=>finish('export');
}
