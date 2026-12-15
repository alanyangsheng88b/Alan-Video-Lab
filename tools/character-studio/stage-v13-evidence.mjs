// Keep actor-only PNGs in owner deployment, never in GitHub or a public CDN.
// Feed a sanitized object of cases by ID. Raw observation arrays and source
// imagery are neither expected nor copied by this packaging script.
import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises'
import {join} from 'node:path'
const [stage,dir,file]=process.argv.slice(2)
if(!stage||!dir||!file)throw Error('Expected protected root, evidence dir and sanitized report path')
const raw=JSON.parse(await readFile(file,'utf8'))
const credits={
 A:{n:'A · 单人行走',url:'https://commons.wikimedia.org/wiki/File:Walking_in_the_sands.webm',note:'海边侧后方行走和变向，未验证完整起步—停止。'},
 B:{n:'B · 面部表演',url:'https://commons.wikimedia.org/wiki/File:20140529_-_Smiling.webm',note:'真实微笑、眨眼与惊讶的两段拼接，不是同一连续镜头。'},
 B2:{n:'B2 · 补充大笑',url:'https://commons.wikimedia.org/wiki/File:A_man_Laughing.gif',note:'原动画转成短视频。不同表演者，非 B 的延续。'},
 C:{n:'C · 双手交叉',url:'https://commons.wikimedia.org/wiki/File:Armenian_Sign_Language_(ArSL)_-_ձեռքի_ժամացույց_-_watch.webm',note:'手语腕手交叠；覆盖率不是动作准确率。'},
 D:{n:'D · PCB 安装手部',url:'https://commons.wikimedia.org/wiki/File:Computer_Components.webm',note:'主板安装近景，画面无完整人物和口头讲解。'},
 combined:{n:'联合检测与导出',url:'https://commons.wikimedia.org/wiki/File:Armenian_Sign_Language_(ArSL)_-_ձեռքի_ժամացույց_-_watch.webm',note:'对同一段手语实拍同时分析身体、双手和脸部，不冒充完整 PCB 讲解。'}
}
const numbers=['samples','wallMs','pose33','face478','oneOrBothHands21','bothHands21','keys','fullFrames','fullBones','fullMorphs','documentHeapBefore','documentHeapAfter']
const data=Object.fromEntries(Object.entries(credits).flatMap(([id])=>{
  const row=raw[id];if(!row||!row.ok)return []
  const record={
    ...Object.fromEntries(numbers.filter(k=>typeof row[k]==='number'&&Number.isFinite(row[k])&&row[k]>=0).map(k=>[k,row[k]])),
    ok:true,
    screenshot:row.screenshot===true
  }
  return [[id,record]]
}))
await mkdir(join(stage,'capture-qa'),{recursive:true})
await mkdir(join(stage,'private','capture-evidence'),{recursive:true})
const section=[]
for(const [id,row] of Object.entries(data)){
 const c=credits[id]
 if(row.screenshot){
  const src=join(dir,id+'-actor.png'),img=await readFile(src)
  if(img.length<100||img.length>2_000_000||img.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')throw Error('Unexpected actor PNG')
  await copyFile(src,join(stage,'private','capture-evidence',id+'-actor.png'))
 }
 const n=(k,label)=>typeof row[k]==='number'?'<li>'+label+' '+row[k]+'/'+row.samples+' 帧</li>':''
 section.push('<figure>'+ (row.screenshot?'<img src="/private/capture-evidence/'+id+'-actor.png" alt="'+c.n+'的 Alan 角色实渲">':'')+
  '<figcaption><h2>'+c.n+'</h2><p>'+c.note+' <a href="'+c.url+'" rel="noreferrer noopener">授权来源</a></p>'+
  '<p>'+row.samples+' 采样帧'+(row.wallMs?' · 浏览器分析与等待 '+(row.wallMs/1000).toFixed(1)+' 秒':'')+'</p>'+
  '<ul>'+n('pose33','身体')+n('face478','面部')+n('oneOrBothHands21','至少一只手')+n('bothHands21','两只手')+'</ul>'+
  (row.fullFrames?'<p>完整 GLB：'+row.fullFrames+' 帧 · '+row.fullBones+' 根骨骼 · '+row.fullMorphs+' 个形变通道</p>':'')+'</figcaption></figure>')
}
await writeFile(join(stage,'private','capture-evidence','report.json'),JSON.stringify({platform:'Linux Chromium, CPU WASM and SwiftShader',physicalDevices:false,cases:data},null,2)+'\n')
await writeFile(join(stage,'capture-qa','index.html'),`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive"><meta name="referrer" content="no-referrer"><title>V1.3 视频捕捉验收</title><style>
:root{color-scheme:dark}body{max-width:1180px;margin:auto;background:#0a1622;color:#e7f5fc;padding:1rem;font:16px/1.55 system-ui}a{color:#7cf2e2}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:14px}figure{margin:0;border:1px solid #243c51;background:#142738;border-radius:10px;overflow:hidden}figure img{width:100%;height:270px;object-fit:contain;background:#091824;display:block}figcaption{padding:.75rem 1rem}h2{margin:0;font-size:1rem}h1{line-height:1.2}</style><a href="/?studio=capture">返回视频捕捉</a><h1>V1.3 视频捕捉验收</h1><p>云端 Chromium 的真实 G4 角色画面。原片已在本机双画面测试；这里只展示角色及观察统计，不附可识别真人画面或原始人脸点。机器使用 CPU WASM 与 SwiftShader，非手机或 Mac 真机。</p><p><a href="/private/capture-evidence/report.json">下载采样与导出概要</a></p><main>${section.join('')}</main></html>`)
