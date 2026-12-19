// Generates tokens.css from design-tokens.json and inlines it into the prototype.
// Usage: node design/claude-v2/tools/build-tokens.mjs
import {readFile,writeFile} from 'node:fs/promises';
const root=new URL('../',import.meta.url);
const tokens=JSON.parse(await readFile(new URL('04-design-system/design-tokens.json',root),'utf8'));
const lines=[];
(function walk(node,path){
 for(const [k,v] of Object.entries(node)){
  if(k.startsWith('$'))continue;
  if(v&&typeof v==='object'&&'$value' in v)lines.push(`  --avl-${[...path,k].join('-')}: ${v.$value};`);
  else if(v&&typeof v==='object')walk(v,[...path,k]);
 }
})(tokens,[]);
const css=`/* Generated from design-tokens.json. Do not edit by hand. */\n:root{\n${lines.join('\n')}\n}\n`;
await writeFile(new URL('04-design-system/tokens.css',root),css);
const file=new URL('03-prototype/editor.html',root);
try{
 const html=await readFile(file,'utf8');
 const next=html.replace(/\/\*TOKENS:START\*\/[\s\S]*?\/\*TOKENS:END\*\//,`/*TOKENS:START*/\n${css}/*TOKENS:END*/`);
 if(next===html&&!html.includes(css))throw Error('token markers missing in editor.html');
 await writeFile(file,next);
}catch(e){if(e.code!=='ENOENT')throw e}
console.log(lines.length+' tokens written');
