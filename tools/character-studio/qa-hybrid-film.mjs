// Run after qa-hybrid-browser.mjs --film: node tools/character-studio/qa-hybrid-film.mjs ABS_OUT
// Composes real WebGL screenshots with the per-frame numbers from the same
// draw receipts. Input camera controls were hidden, character pixels untouched.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {readFile,stat,realpath,writeFile} from 'node:fs/promises'
import {join,isAbsolute,relative,sep} from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import sharp from 'sharp'
const dst=await realpath(process.argv[2])
const repo=await realpath(fileURLToPath(new URL('../../',import.meta.url)))
const outside=relative(repo,dst)
assert.ok(isAbsolute(process.argv[2])&&(outside.startsWith('..'+sep)||isAbsolute(outside)))
assert.ok(!((await stat(dst)).mode&0o077),'destination must be owner-only')
const file=name=>join(dst,name)
const {ok,frames,quality,step}=JSON.parse(await readFile(file('film-frames.json')))
assert.ok(ok&&[1,2,3,4].includes(step)&&['low','medium','high'].includes(quality))
const tiers={high:'高精度',medium:'标准',low:'轻量'}
const labels=['A   原始蒙皮','B   单次接触投影','C   XPBD 布料仿真']
const colors=['#e7eef3','#a0c4ff','#5ce3cd']
const W=1680,H=680
const modes=['a','b','c']
const overlay=(frame,samples)=>{
  const pct=frame/96
  const parts=[`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg"><g font-family="Noto Sans CJK SC, sans-serif">
   <text x="30" y="47" font-weight="bold" font-size="30" fill="#f0f5f7">Alan 3D  /  G4   ·   手腕与短裤接触</text>
   <text x="1650" y="47" text-anchor="end" font-size="23" fill="#b5c7d5">合成屈膝按压   /   ${tiers[quality]}物理   /   同一骨骼动作   /   ${(frame/24).toFixed(2)} s</text>`]
  for(let i=0;i<3;i++){
    const x=24+i*548,y=537,mm=samples[i].maxWristPenetrationMm
    assert.ok([mm,samples[i].maxDisplacementMm].every(Number.isFinite))
    parts.push(`<text x="${x+2}" y="100" font-weight="bold" font-size="24" fill="${colors[i]}">${labels[i]}</text>
      <text x="${x+2}" y="${y+23}" font-size="23" fill="#d8e3ea">腕部穿入</text>
      <text x="${x+530}" y="${y+23}" font-size="29" text-anchor="end" font-weight="bold" fill="${mm>2?'#ffbd6a':colors[i]}">${mm.toFixed(2)} mm</text>
      <text x="${x+2}" y="${y+60}" font-size="20" fill="#a7c1d1">衣片最大位移</text>
      <text x="${x+530}" y="${y+60}" font-size="20" text-anchor="end" fill="#d2e3ee">${samples[i].maxDisplacementMm.toFixed(2)} mm</text>`)
  }
  parts.push(`<rect x="24" y="616" width="1632" height="4" fill="#2b485f"/><rect x="24" y="616" width="${Math.max(1,pct*1632)}" height="4" fill="#56dbc6"/>
  <text x="24" y="656" font-size="19" fill="#a7c1d1">腕部：18 mm 半径的关节球体与衣片三角面相交深度，不代表全身穿模。云端浏览器逐帧实渲染，非真人动捕。</text>
  <text x="1652" y="656" text-anchor="end" font-size="19" fill="#a7c1d1">24 Hz 采样  ·  ${24/step} fps 视频</text>
  </g></svg>`)
  return Buffer.from(parts.join(''))
}
const out=file('g4-cloth-comparison.mp4')
const proc=spawn('ffmpeg',['-nostdin','-loglevel','error','-n','-f','rawvideo','-pixel_format','rgb24',
  '-video_size',W+'x'+H,'-framerate',String(24/step),'-i','pipe:0','-c:v','libx264','-threads','2','-pix_fmt','yuv420p',
  '-crf','15','-preset','veryfast','-movflags','+faststart',out],{stdio:['pipe','inherit','inherit']})
const done=once(proc,'exit')
try{
  for(let frame=0;frame<96;frame+=step){
    const samples=modes.map(mode=>frames[mode][frame/step])
    const images=await Promise.all(samples.map(async ({label,frame:f},i)=>{
      assert.equal(f,frame)
      assert.equal(label,modes[i]+String(f).padStart(3,'0'))
      const input=await sharp(file(label+'.png')).resize(536,396,{fit:'contain',background:'#0b1727'}).png().toBuffer()
      return {input,top:118,left:24+i*548}
    }))
    const input=overlay(frame,samples.map(s=>s.metrics))
    const raw=await sharp({create:{width:W,height:H,channels:3,background:'#0b1727'}})
      .composite([...images,{input}]).removeAlpha().raw().toBuffer()
    assert.equal(raw.length,W*H*3)
    if(frame===48)await writeFile(file('g4-contact-48.png'),await sharp(raw,{raw:{width:W,height:H,channels:3}}).png().toBuffer(),{mode:0o600})
    if(!proc.stdin.write(raw))await once(proc.stdin,'drain')
  }
} finally { proc.stdin.end() }
assert.equal((await done)[0],0)
const {size}=await stat(out)
assert.ok(size>0&&size<20*1024*1024)
console.log('G4 contact comparison',size,'bytes,',96/step,'frames')
