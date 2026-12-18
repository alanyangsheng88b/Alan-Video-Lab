// Local-only asset assembly for an owner-only deployment. The public source
// tree never contains the inputs. Input entries describe real measured output.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {basename,extname,join,resolve} from 'node:path'
import {readFile,mkdir,writeFile,stat} from 'node:fs/promises'
const [dist,dataPath]=process.argv.slice(2)
assert.ok(dist&&dataPath,'expected staging dist and authored evidence descriptor')
const data=JSON.parse(await readFile(dataPath,'utf8'))
const directory=resolve(dist,'private','blender-hybrid')
const proof=resolve(dist,'blender-evidence')
await mkdir(directory,{recursive:true})
await mkdir(proof,{recursive:true})
const sc=(s)=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])
const owners=new Set()
const allowed=new Set(['.blend','.glb','.png','.jpg','.webp','.webm','.mp4','.json','.txt'])
const catalog=[]
for(const a of data.files??[]){
 assert.ok(typeof a.alt==='string'&&a.alt.length<190)
 assert.ok(typeof a.name==='string'&&/^[a-z0-9][a-z0-9._-]{1,78}$/.test(a.name)&&basename(a.name)===a.name&&!a.name.includes('..'))
 assert.ok(!owners.has(a.name)&&allowed.has(extname(a.name)))
 assert.ok(['Blender','浏览器','工程报告'].includes(a.source))
 owners.add(a.name)
 const f=await stat(a.absolute)
 assert.ok(f.isFile()&&f.size>0&&f.size<=24*1024*1024,'artifact absent, too large, or not a regular file')
 const bytes=await readFile(a.absolute),sha256=createHash('sha256').update(bytes).digest('hex')
 await writeFile(join(directory,a.name),bytes)
 catalog.push({name:a.name,source:a.source,label:a.alt,bytes:f.size,sha256,href:'/private/blender-hybrid/'+a.name})
}
// Existing compatible originals are linked in place; never duplicate or replace
// source GLBs, and do not label Close-up as a newly sculpted Ultra asset.
if(data.includeApprovedG4){
 const m=JSON.parse(await readFile(resolve(dist,'private','manifest.json'),'utf8'))
 const labels={low:'原始 G4 · Low',medium:'原始 G4 · Medium',closeup:'原始 G4 · Close-up（非新 Ultra）'}
 for(const name of Object.keys(labels)){
  const row=m.models[name]
  assert.ok(/^\/private\/[a-f0-9]{64}\.glb$/.test(row.url)&&/^[a-f0-9]{64}$/.test(row.sha256))
  const b=await readFile(resolve(dist,'.'+row.url)), sha256=createHash('sha256').update(b).digest('hex')
  assert.equal(sha256,row.sha256)
  catalog.push({name:row.url.split('/').at(-1),source:'工程报告',label:labels[name],bytes:b.length,sha256,href:row.url})
 }
}
const commit=data.commit
assert.ok(/^[0-9a-f]{40}$/.test(commit??''),'expected exact GitHub commit')
const manifest={schema:1,commit,actor:'11.3.0-g4',assetPolicy:'Owner-only. Raw source footage and biometric landmarks excluded.',files:catalog}
await writeFile(join(directory,'asset-manifest.json'),JSON.stringify(manifest,null,2)+'\n')
const cards=catalog.map(a=>{
 const x=extname(a.name),u=sc(a.href),label=sc(a.label)
 let source=''
 if(['.png','.jpg','.webp'].includes(x))source='<img loading="lazy" src="'+u+'" alt="'+label+'">'
 else if(['.mp4','.webm'].includes(x))source='<video controls playsinline preload="metadata" src="'+u+'"></video>'
 return '<figure>'+source+'<figcaption><small>'+sc(a.source)+'</small><br><a href="'+u+'">'+label+'</a> · '+(a.bytes/1024/1024).toFixed(2)+' MiB</figcaption></figure>'
})
await writeFile(join(proof,'index.html'),`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive"><meta name="referrer" content="no-referrer"><title>Alan Blender 混合引擎验收</title><style>
:root{color-scheme:dark}body{max-width:1160px;margin:0 auto;padding:1rem;color:#e6f2fb;background:#0b1523;font:16px/1.55 system-ui}a{color:#88f5e0}h1{margin:.7em 0 .25em}p{max-width:75ch}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:12px}figure{margin:0;background:#16273a;border:1px solid #345067;border-radius:9px;overflow:hidden}figure img,figure video{display:block;width:100%;max-height:340px;object-fit:contain;background:#081322}figcaption{padding:.7rem 1rem}small{color:#a8c5dd}
</style><a href="/?studio=cloth">返回服装调试</a><h1>Blender 混合引擎验收</h1><p>${sc(data.note)}</p><p><a href="/private/blender-hybrid/asset-manifest.json">私有资产清单 · SHA-256</a></p><main>${cards.join('')}</main></html>`)
