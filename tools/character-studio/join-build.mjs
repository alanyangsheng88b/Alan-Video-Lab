// Called after the editor build. No copies of private assets, models or credentials.
import {readFile,writeFile,rename,appendFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {buildCharacter} from './build.mjs';

const run=(...args)=>execFileSync(process.execPath,args,{stdio:'inherit'});
const dir='dist/character-studio';
await buildCharacter({dir,combined:true});
// These entry documents all use the same hashed /character-studio/assets/ tree.
for(const name of ['avatar','portable','examples','capture-samples']){
 await rename(dir+'/'+name,'dist/'+name);
}
async function patch(name,edits){
 let s=await readFile(name,'utf8');
 for(const [from,to] of edits){
  if(!s.includes(from))throw Error('Missing release link in '+name);
  s=s.replaceAll(from,to);
 }
 await writeFile(name,s);
}
await patch('dist/examples/index.html',[['href="/" class="brand"','href="/character-studio/" class="brand"']]);
await patch('dist/portable/index.html',[
 ['<a download href="/private/release/Alan-1.2.0.zip">下载六轨示例 ZIP</a>','<a href="/?studio=editor">返回视频剪辑</a>']
]);
run('tools/character-studio/stage-identity-demo.mjs','dist','--synthetic-only');
run('apps/alan-v4-studio/bundle.mjs','dist/reconstruction');
await patch('dist/reconstruction/index.html',[
 ['https://alan-character-studio-v25.alanyangsheng88b.chatgpt.site/avatar/','/avatar/'],
 ['class="brand" href="/avatar/" aria-label="Alan 3D 人物工作室首页"','class="brand" href="/?studio=editor" aria-label="返回视频剪辑"'],
 ['<small>人物工作室</small>','<small>← 视频剪辑</small>']
]);
// An opt-in cache is verified byte-for-byte by the original MediaPipe stager.
// Never silently fetch models or publish private reference videos in a public build.
if(process.env.ALAN_VISION_CACHE)
 run('packages/alan-character-capture/vision-stage.mjs','dist',process.env.ALAN_VISION_CACHE);
await appendFile('dist/_headers','\n/private/*\n  Cache-Control: private, no-store\n/v1/*\n  Cache-Control: private, no-store\n/character-studio/build-info.json\n  Cache-Control: no-store\n');
