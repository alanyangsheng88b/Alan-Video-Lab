// Real opt-in, self-authored synthetic actor only, not routine CI. Run from Video Lab root with existing npm cache and exact Library GLB. No private model, provider, external requests, or sandbox disable.
import {chromium} from "playwright";
import {expect} from "@playwright/test";
import {spawn} from "node:child_process";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {presenterScene} from "../src/presenter-scene.mjs";
import path from "node:path";
const port=4187,base="http://127.0.0.1:"+port;
const glb=process.env.ALAN_SYNTHETIC_GLB,chrome=process.env.ALAN_QA_CHROME;
if(!glb||!path.isAbsolute(glb)||!chrome||!path.isAbsolute(chrome))throw Error("Explicit authorized synthetic GLB and existing Chrome executable paths required");
const bytes=await readFile(glb),digest=createHash("sha256").update(bytes).digest("hex");
if(digest!=="8dc17c071046aef57ce16ce97a98e8be2342811e466743d1e5e2ada2aadc7151")throw Error("Exact Library asset mismatch");
const server=spawn(process.execPath,["node_modules/vite/bin/vite.js","preview","--host","127.0.0.1","--port",String(port),"--strictPort"],{stdio:["ignore","pipe","pipe"]});
let serverLog="",browser;
server.stdout.on("data",d=>serverLog+=d);server.stderr.on("data",d=>serverLog+=d);
const errors=[],external=[];
const start=performance.now();
const check=async page=>{
 await page.route("**/*",route=>{const u=new URL(route.request().url());if(u.origin===base||["blob:","data:"].includes(u.protocol))return route.continue();external.push(u.origin);return route.abort();});
 page.on("pageerror",e=>errors.push(e.message));
};
const face=async page=>JSON.parse(await page.locator("#irEditor").inputValue()).presenter.face;
const pose=async page=>JSON.parse(await page.locator("#screen").getAttribute("data-face-pose")??"{}");
const jaw=page=>page.locator('[data-face-channel="jawOpen"]');
const thumbHash=async page=>page.locator("#faceLiveThumb").evaluate(async c=>{
 const p=c.getContext("2d").getImageData(0,0,c.width,c.height).data;
 const h=await crypto.subtle.digest("SHA-256",p);
 return Array.from(new Uint8Array(h),x=>x.toString(16).padStart(2,"0")).join("");
});
const put=async(page,val)=>{
 await jaw(page).fill(String(val));await expect(jaw(page)).toHaveAttribute("aria-valuetext",new RegExp("实际 "+Math.round(val*100)+"%"),{timeout:15000});
};
const seek=async(page,val)=>{
 await page.locator("#seek").fill(String(val));await page.locator("#seek").dispatchEvent("input");
 await expect.poll(async()=>Number(await page.locator("#screen").getAttribute("data-painted-time")),{timeout:15000}).toBeCloseTo(val,2);
};
async function importActor(page){
 await page.locator("#faceAssets").click();
 await page.locator("#facialGlb").setInputFiles(glb);
 await expect(page.locator("#notice")).toContainText("模型已在当前会话载入",{timeout:30000});
 await expect(page.locator("#app")).toHaveAttribute("data-actor-source","imported");
 await page.locator("#faceExpressions").click();
 await expect(jaw(page)).toBeEnabled({timeout:30000});
 await expect.poll(async()=>(await pose(page)).arkitCount,{timeout:30000}).toBe(52);
 await expect(page.locator("#faceLiveThumb")).toHaveAttribute("data-actor","visible");
}
try{
 let ready=false;for(let i=0;i<100;i++){try{if((await fetch(base)).ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,100));}
 if(!ready)throw Error("Local preview not ready:"+serverLog.slice(-300));
 browser=await chromium.launch({executablePath:chrome,headless:true,chromiumSandbox:true});
 const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});await check(page);
 await page.goto(base+"/");await expect(page.locator("#status")).toHaveText("实时预览",{timeout:45000});
 const ir=presenterScene("point");ir.title="Independent synthetic actor silent 2s";ir.captions=[];ir.review=["Self-authored local independent test actor; no owner G4 identity claim."];
 ir.presenter.face={blink:false,gaze:0,expression:"neutral",speech:[{time:0,value:0},{time:10,value:0}],mouthSpeech:[{time:0,value:0},{time:10,value:0}]};
 const ownProject={ratio:"16:9",fps:30,clips:[{id:"synthetic-actor-handoff-001",kind:"scene",scene:"generated",track:7,name:"Synthetic independent actor",start:0,duration:2,offset:0,ir}]};
 await page.locator("#jsonFile").setInputFiles({name:"silent-actor-2s.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(ownProject))});
 await expect(page.locator("#notice")).toContainText("JSON 已打开",{timeout:15000});
 await page.locator(".clip[data-clip-id=synthetic-actor-handoff-001]").click();await page.locator("#faceStudioJump").click();
 await expect(page.locator("#faceLiveThumb")).toHaveAttribute("data-actor","visible",{timeout:30000});
 await importActor(page);
 const capabilities=await pose(page);const t0=Number(await page.locator("#seek").inputValue());
 await put(page,.15);await expect.poll(async()=>(await face(page)).controls.jawOpen[0].value).toBeCloseTo(.15);
 const hash0=await thumbHash(page);
 await put(page,.75);await expect.poll(async()=>await thumbHash(page),{timeout:15000}).not.toBe(hash0);
 const hash1=await thumbHash(page);
 await put(page,.15);await seek(page,t0+1);await put(page,.75);
 const keys=(await face(page)).controls.jawOpen;
 expect(keys.length).toBe(2);expect(keys[0].value).toBeCloseTo(.15);expect(keys[1].value).toBeCloseTo(.75);
 await seek(page,t0+.5);await expect.poll(async()=>Number(await jaw(page).inputValue())).toBeCloseTo(.45,2);
 const midpoint=await jaw(page).getAttribute("aria-valuetext");
 console.log("MIDPOINT_WITNESS "+JSON.stringify({midpoint,keys,capabilities,facePixelChange:hash0!==hash1}));
 const actorId=await page.locator("#lanes .clip[aria-pressed=true]").getAttribute("data-clip-id");
 const download=page.waitForEvent("download");await page.locator("#jsonOut").evaluate(el=>el.click());
 const saved=await download;const projectBytes=await readFile(await saved.path());const project=JSON.parse(projectBytes);
 const clip=project.clips.find(c=>c.id===actorId);expect(clip.ir.presenter.face.controls.jawOpen).toEqual(keys);
 const savedDigest=createHash("sha256").update(projectBytes).digest("hex");
 // Reopen actual exported editable project in a new session. Generic local actor
 // is session-only by current contract: reselect exact GLB, not a hidden auto-link.
 const page2=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});await check(page2);
 await page2.goto(base+"/");await expect(page2.locator("#status")).toHaveText("实时预览",{timeout:45000});
 await page2.locator("#jsonFile").setInputFiles({name:"actor-handoff.json",mimeType:"application/json",buffer:projectBytes});
 await expect(page2.locator("#notice")).toContainText("JSON 已打开",{timeout:15000});
 const beforeReimport=await page2.locator("#app").getAttribute("data-actor-source");
 expect(beforeReimport).not.toBe("imported");
 await page2.locator('.clip[data-clip-id="'+actorId+'"]').click();
 await page2.locator("#faceStudioJump").click();
 await importActor(page2);await seek(page2,t0+.5);
 await expect.poll(async()=>Number(await jaw(page2).inputValue())).toBeCloseTo(.45,2);
 const reopenMidpoint=await jaw(page2).getAttribute("aria-valuetext");
 expect((await face(page2)).controls.jawOpen).toEqual(keys);
 const secondPose=await pose(page2);
 console.log("VIDEO_ACTOR_HANDOFF "+JSON.stringify({source:"f9ab7106bdcc5d3d611113f3559da2c7f184c8cc",sourceReconstruction:true,librarySha:digest,
 chrome:browser.version(),chromiumSandbox:true,capabilities,keys,actualMidpoint:midpoint,reopenMidpoint,independentSampleExact:/实际 45%/.test(midpoint??"")&&/实际 45%/.test(reopenMidpoint??""),differentFacePixels:hash0!==hash1,
 sameFrameFaceHashes:[hash0,hash1],projectBytes:projectBytes.length,projectSha:savedDigest,actorBeforeReimport:beforeReimport,
 reimportCapabilities:secondPose,reopenKeysMatch:true,externalRequestsBlocked:external.length,pageErrors:errors,elapsedMs:performance.now()-start,
 videoPlaybackTested:false,productionQualified:false}));
 expect(errors).toEqual([]);
}finally{await browser?.close();server.kill("SIGTERM");}
