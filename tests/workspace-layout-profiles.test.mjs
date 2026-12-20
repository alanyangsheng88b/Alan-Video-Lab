import assert from 'node:assert/strict';
import test from 'node:test';
import {readWorkspaceLayouts,workspaceLayout} from '../src/workspace-layout-v3.mjs';
const old='{"v":1,"left":282,"right":331,"timeline":290,"trackHeader":196,"collapsed":["right","incorrect"],"bogus":2}';
test('legacy fallback works before touching or overwriting older layout storage',()=>{
 const ps=readWorkspaceLayouts(null,old);
 assert.deepEqual(ps.profiles,{});
 assert.deepEqual(workspaceLayout(ps,'editing'),{left:282,right:331,timeline:290,trackHeader:196,collapsed:['right']});
 assert.deepEqual(workspaceLayout(ps,'assets'),workspaceLayout(ps,'editing'));
 assert.deepEqual(readWorkspaceLayouts('bad json',old),ps);
});
test('stable module registry, bounded preferences and independent empty reset',()=>{
 const ps=readWorkspaceLayouts('{"v":2,"fallback":{"left":282},"profiles":{"editing":{"left":312},"assets":{},"scene":{"right":99999,"collapsed":["timeline","timeline"]},"project":null,"__proto__":{"left":399},"invented":{"left":420}}}');
 assert.deepEqual(ps.profiles,{editing:{left:312},assets:{},scene:{collapsed:['timeline']}});
 assert.deepEqual(workspaceLayout(ps,'editing'),{left:312,collapsed:[]});
 assert.deepEqual(workspaceLayout(ps,'assets'),{collapsed:[]});
 assert.deepEqual(workspaceLayout(ps,'three'),{left:282,collapsed:[]});
 assert.deepEqual(workspaceLayout(ps,'__proto__'),workspaceLayout(ps,'three'));
 const draft=workspaceLayout(ps,'scene');draft.collapsed.push('left');assert.deepEqual(ps.profiles.scene.collapsed,['timeline']);
});
