import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
import { stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { createReadStream } from 'node:fs'
import { extname, resolve } from 'node:path'
// Run with an original owner-only V11.3 stage built by stage-private-sample.
if(!process.env.ALAN_A4_STAGE)throw Error('Set ALAN_A4_STAGE to a verified owner-only stage')
const src=resolve(process.env.ALAN_A4_STAGE);
if(!(await stat(src)).isDirectory())throw Error('Stage is not a directory');
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.woff2':'font/woff2','.wasm':'application/wasm','.glb':'model/gltf-binary','.wav':'audio/wav','.png':'image/png','.json':'application/json'};
const s=createServer(async(req,res)=>{
 const pathname=new URL(req.url,'http://127.0.0.1').pathname;
 const file=resolve(src,'.'+(pathname==='/'?'/index.html':pathname));
 try{if(!file.startsWith(src+'/'))throw Error();const size=(await stat(file)).size;
 res.setHeader('Content-Type',mime[extname(file)]||'application/octet-stream');res.setHeader('Content-Length',size);createReadStream(file).pipe(res)
 }catch{res.writeHead(404).end()}
})
await new Promise((ok,fail)=>s.once('error',fail).listen(0,'127.0.0.1',ok))
const b=await chromium.launch({executablePath:process.env.ALAN_RENDER_CHROMIUM,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']})
try{
 const p=await b.newPage({viewport:{width:1366,height:768}})
 const origin='http://127.0.0.1:'+s.address().port
 await p.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort())
 await p.goto('http://127.0.0.1:'+s.address().port+'/?studio=editor&layout=alpha3&workspace=example')
 await p.locator('#alpha3Rail [data-a3-route=character]').click({timeout:90000})
 await p.locator('#characterPreview[data-rendered=true][data-bones="65"][data-arkit="52"]').waitFor({timeout:120000})
 await p.locator('[data-cs-tab=wardrobe]').click()
 const cap=p.locator('[data-cs-part=cap][data-cs-style=off]');
 const other=p.locator('[data-cs-part]:not([data-cs-part=cap])[data-cs-style=original] canvas').first()
 await other.and(p.locator('[data-rendered=true]')).waitFor({timeout:120000})
 const before=await other.getAttribute('data-frame')
 const pixels=await other.evaluate(c=>c.toDataURL())
 const handle=await other.elementHandle()
 await cap.focus();await p.keyboard.press('Enter')
 assert.equal(await cap.getAttribute('aria-pressed'),'true')
 await p.waitForFunction(el=>Number(el.dataset.frame)>1,handle,{timeout:120000})
 assert.ok(Number(await other.getAttribute('data-frame'))>Number(before))
 assert.notEqual(await other.evaluate(c=>c.toDataURL()),pixels,'companion canvas must show new rendered pixels')
 assert.ok(await cap.evaluate(el=>el===document.activeElement))
 assert.equal(await p.locator('#characterStudio').getAttribute('data-dirty'),'true')
 console.log('Private actual V11.3: 65 bones, 52 ARKit, cap off refreshes companion card in place, keyboard focus preserved and draft remains uncommitted.')
} finally {await b.close();s.close()}
