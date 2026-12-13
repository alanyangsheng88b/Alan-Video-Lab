import dynamicsSource from './dynamics.mjs?raw';
import runtimeSource from './generated-runtime.js?raw';
import inkSource from './ink-render.js?raw';

function excerpt(source, needle, count) {
 const lines=source.split('\n');
 const first=Math.max(0,lines.findIndex(line=>line.includes(needle)));
 return lines.slice(first,first+count).map((line,i)=>String(first+i+1).padStart(3,' ')+' '+line).join('\n');
}

export const sourceExcerpts=Object.freeze({
 runtime:excerpt(runtimeSource,'function seek(',7),
 twoBone:excerpt(dynamicsSource,'function twoBone',8),
 fabrik:excerpt(dynamicsSource,'function fabrik',8),
 physics:excerpt(dynamicsSource,'function physicsAt',8),
 ink:'src/ink-render.js\n'+excerpt(inkSource,'float boundary',8)
});
