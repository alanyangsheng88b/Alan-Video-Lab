import {test,expect} from '@playwright/test';
import {readFile,mkdtemp,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {buildFaceGlb} from '../server/alan-v11-face.mjs';

// Paired, real software-WebGL portraits of two PUBLIC assets. Exercise the
// production file importer and the same lens/clock, not route interception,
// renderer mocks or a pre-rendered face image. No owner asset may enter logs.
test('public actor and curvature study: matched native front, 45-degree and side renders',async({browser,baseURL},testInfo)=>{
 test.setTimeout(180000);
 expect(testInfo.project.name).toBe('chromium');
 expect(['127.0.0.1','localhost','[::1]']).toContain(new URL(baseURL!).hostname);
 const src=await readFile(new URL('../public/models/Alan_textured.glb',import.meta.url));
 expect(createHash('sha1').update('blob '+src.length+'\0').update(src).digest('hex')).toBe('92e39ec7df35bb588fc6a4087f9e97078ad4aeef');
 const {model,summary}=await buildFaceGlb(src,'high');
 expect(summary.source).toBe('public-study');
 expect(summary.triangles).toBeGreaterThan(summary.sourceBodyTriangles);
 const out=await mkdtemp(join(tmpdir(),'alan-character-curvature-'));
 const photos:{input:Buffer,left:number,top:number}[]=[], pixels:Buffer[]=[];
 const headings=['front','threeQuarter','profile'];
 const stats:{variant:string,angle:string,skin:number,time:string,sha256:string}[]=[];
 const errors:string[]=[];
 const diff=(a:Buffer,b:Buffer)=>{
  let n=0;
  for(let i=0;i<a.length;i+=3)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>24)n++;
  return n;
 };
 for(const [row,data] of [src,model].entries()){
  const variant=row?'high-contour-study':'original-public';
  const page=await browser.newPage({viewport:{width:1672,height:941},deviceScaleFactor:1});
  try{
   page.on('pageerror',error=>errors.push(error.message));
   page.on('console',m=>{if(/THREE.WebGLProgram: Shader Error|WebGL: CONTEXT_LOST/.test(m.text()))errors.push(m.text())});
   await page.goto(new URL('/',baseURL!).href);
   await expect(page.locator('meta[name=alan-private-sample]')).toHaveCount(0);
   await expect(page.locator('#openCharacterStudio')).toBeAttached();
   await page.locator('#facialGlb').setInputFiles({name:variant+'.glb',mimeType:'model/gltf-binary',buffer:data});
   await expect(page.locator('#app')).toHaveAttribute('data-motion-display-model','Alan · 本机模型',{timeout:45000});
   await page.locator('#openCharacterStudio').click({timeout:15000});
   const hero=page.locator('#characterPreview');
   await expect(hero).toHaveAttribute('data-rendered','true',{timeout:45000});
   await expect(hero).toHaveAttribute('data-arkit','0');
   expect(Number(await hero.getAttribute('data-bones'))).toBeGreaterThan(15);
   const fixed=await hero.getAttribute('data-time');
   for(const [col,angle] of headings.entries()){
    await page.locator('[data-cs-angle="'+angle+'"]').click();
    await expect(hero).toHaveAttribute('data-angle',angle,{timeout:18000});
    const frame=await hero.evaluate((el:HTMLCanvasElement)=>({
     png:el.toDataURL('image/png').split(',')[1],time:String(el.dataset.time),lens:el.dataset.lens
    }));
    expect(frame.time).toBe(fixed);
    expect(frame.lens).toBe('face');
    if(row)expect(frame.time).toBe(stats[col].time);
    const png=Buffer.from(frame.png,'base64');
    const rgb=await sharp(png).resize(256,256,{fit:'fill'}).removeAlpha().raw().toBuffer();
    let skin=0;
    for(let i=0;i<rgb.length;i+=3)if(rgb[i]>125&&rgb[i+1]>60&&rgb[i]>rgb[i+2]+15)skin++;
    expect(skin,variant+' '+angle+' has a visible actor').toBeGreaterThan(480);
    for(let before=0;before<col;before++)expect(diff(pixels[3*row+before],rgb)).toBeGreaterThan(800);
    if(row)expect(diff(pixels[col],rgb),angle+' must actually change').toBeGreaterThan(20);
    pixels.push(rgb);
    photos.push({input:await sharp(png).resize(400,360,{fit:'contain',background:'#0a1322'}).png().toBuffer(),left:col*400,top:row*360});
    stats.push({variant,angle,time:frame.time,skin,sha256:createHash('sha256').update(png).digest('hex')});
    await writeFile(join(out,variant+'-'+angle+'.png'),png);
   }
  }finally{await page.close()}
 }
 expect(errors).toEqual([]);
 const report={scope:'Public fixture. Top: original. Bottom: contour study. Not V10, not expression or device acceptance.',stats,summary,
   changedPixels:headings.map((angle,i)=>({angle,count:diff(pixels[i],pixels[i+3])}))};
 await writeFile(join(out,'comparison.json'),JSON.stringify(report,null,2));
 const sheet=await sharp({create:{width:1200,height:720,channels:3,background:'#0a1322'}}).composite(photos).png().toBuffer();
 await writeFile(join(out,'comparison.png'),sheet);
 await testInfo.attach('Public reference / high contour study',{body:sheet,contentType:'image/png'});
 console.log('Public geometry study (not final acceptance): '+JSON.stringify(report));
 if(process.env.GITHUB_ACTIONS==='true'){
  const small=await sharp(sheet).resize(768).jpeg({quality:76,mozjpeg:true}).toBuffer();
  if(small.length<=34000)console.log('PUBLIC_REVIEW_JPEG:contours:'+small.toString('base64'));
 }
});
