import {writeFile} from 'node:fs/promises';
import {ganScene} from '../src/procedural.mjs';
const target=process.argv[2];if(!target)throw Error('Usage: node server/gan-project.mjs output.json');
const ir=ganScene();await writeFile(target,JSON.stringify({ratio:'16:9',clips:[{id:'gan30',kind:'scene',track:1,scene:'generated',name:ir.title,start:0,duration:ir.duration,offset:0,ir}]},null,2),{flag:'wx'});
