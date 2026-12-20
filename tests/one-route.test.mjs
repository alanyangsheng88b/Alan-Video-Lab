import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'vite';

// Load the same module graph as the browser, including stylesheet imports.
const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,hmr:false,watch:null},appType:'custom'});
let editorRoute,draftPlacement;
try{
 ({editorRoute,draftPlacement}=await server.ssrLoadModule('/src/one-workspace.js'));
}finally{
 await server.close();
}
test('single native entry covers direct and old production links without a route jump',()=>{
 for(const q of ['?studio=editor','?studio=production','?studio=editor&workspace=local'])assert.equal(editorRoute(q),'native');
 assert.equal(editorRoute('?',true),'native');
 assert.equal(editorRoute('?studio=face',true),'other');
 assert.equal(editorRoute('?studio=motions',true),'other');
 assert.equal(editorRoute('?studio=legacy-production',true),'legacy');
});
test('existing projects default to append rather than destructive replace',()=>{
 assert.deepEqual(draftPlacement(0,{}),{placement:'replace',ratio:'16:9',fps:30});
 assert.deepEqual(draftPlacement(17,{ratio:'9:16',fps:60}),{placement:'append',ratio:'9:16',fps:60});
});
