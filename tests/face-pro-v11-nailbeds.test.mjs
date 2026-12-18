import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {attachAlanNails} from '../src/alan-nailbeds.mjs';
import {createPresenter} from '../src/presenter.js';
import {characterTake} from '../src/character-take.mjs';

// Use the real GLB, bind matrices, triangle indices and weights on Node.
// Removing only texture references avoids a dependency on a DOM decoder.
async function fixture() {
  const bytes=readFileSync(new URL('../public/models/Alan_textured.glb', import.meta.url));
  const n=bytes.readUInt32LE(12), g=JSON.parse(bytes.subarray(20,20+n));
  delete g.images;
  delete g.textures;
  for (const m of g.materials) {
    delete m.pbrMetallicRoughness.baseColorTexture;
    delete m.normalTexture;
  }
  const json=Buffer.from(JSON.stringify(g));
  assert.ok(json.length<=n);
  bytes.fill(32,20,20+n);
  json.copy(bytes,20);
  return (await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')).scene;
}

// This is an isolated authoring prototype, not a default runtime feature.
// Force the contour marker only on the original public hand test fixture.
test('ten nail charts on real Alan fingertips stay attached across independent curl and full fist',async t=>{
  const actor=createPresenter({scene:await fixture()});
  t.after(()=>actor.dispose());
  const body=actor.skins.find(mesh=>mesh.material.name==='tripo_mat_af9a3f0f');
  assert.equal(attachAlanNails(body),null);
  body.userData.alanContourRevision=11;
  const cut=attachAlanNails(body);
  assert.ok(cut);
  const g=cut.nails.geometry, index=g.index.array, verts=g.attributes.position;
  const edges=new Map(), parent=Array.from({length:verts.count},(_,i)=>i);
  function rep(i){while(i!==parent[i])i=parent[i];return i}
  for (let i=0;i<index.length;i+=3) for (let k=0;k<3;k++) {
    const a=index[i+k],b=index[i+(k+1)%3];
    const key=Math.min(a,b)+':'+Math.max(a,b);
    edges.set(key,(edges.get(key)??0)+1);
    parent[rep(a)]=rep(b);
  }
  assert.equal(new Set(parent.map((_,i)=>rep(i))).size,10);
  assert.equal(verts.count-edges.size+index.length/3,10,'ten connected disks');
  assert.ok([...edges.values()].every(count=>count===1||count===2));
  const border=new Set([...edges].filter(([,n])=>n===1).flatMap(([k])=>k.split(':').map(Number)));
  const cfg=characterTake({duration:4,speed:1,expression:'laugh',intensity:1,wardrobe:{},shot:'wide'});
  const target=cfg.objects.find(o=>o.id===cfg.presenter.target)?.position??[0,0,0];
  const original=body.geometry, pos=original.attributes.position, idx=original.index.array;
  // Independently sample the actual posed dorsal triangles. Do not reuse
  // stored source barycentric anchors or nominal rest offsets to prove contact.
  const refs=new Map(), surfaces=[];
  function point(id) {
    if(!refs.has(id)) refs.set(id,new T.Vector3());
    return refs.get(id);
  }
  for(let i=0;i<idx.length;i+=3){
    const [a,b,c]=idx.subarray(i,i+3);
    if(Math.max(Math.abs(pos.getX(a)),Math.abs(pos.getX(b)),Math.abs(pos.getX(c)))<.36)continue;
    const tri=new T.Triangle(...[a,b,c].map(j=>new T.Vector3().fromBufferAttribute(pos,j)));
    if(tri.getNormal(new T.Vector3()).z<0)surfaces.push(new T.Triangle(point(a),point(b),point(c)));
  }
  const q=new T.Vector3(),closest=new T.Vector3(),n=new T.Vector3();
  const previous=[];
  for(const f of [0,.25,.5,.8,1]){
    const right=[f,f,f,f,f],left=f===.8?[.15,.65,.88,.55,.2]:right;
    cfg.presenter.handPose={Left:{style:'fist',weight:1,digits:left},Right:{style:'fist',weight:1,digits:right}};
    actor.pose(cfg.presenter,.5,target);
    actor.root.updateMatrixWorld(true);
    cut.update();
    assert.equal(body.geometry,original);
    assert.ok(verts.array.every(Number.isFinite));
    for(const [id,v] of refs)body.getVertexPosition(id,v);
    const raised=new Set(),moved=new Set();
    let maxDistance=0, highestEdge=-Infinity;
    for(let i=0;i<verts.count;i++){
      q.fromBufferAttribute(verts,i);
      if(previous[i]&&q.distanceTo(previous[i])>.00001)moved.add(rep(i));
      previous[i]=q.clone();
      let nearest=Infinity,signed=0;
      for(const face of surfaces){
        face.closestPointToPoint(q,closest);
        const d=q.distanceToSquared(closest);
        if(d<nearest) {
          nearest=d;
          signed=closest.sub(q).dot(face.getNormal(n))*-1;
        }
      }
      maxDistance=Math.max(maxDistance,Math.sqrt(nearest));
      if(border.has(i))highestEdge=Math.max(highestEdge,signed);
      else if(signed>.00025)raised.add(rep(i));
    }
    assert.equal(raised.size,10,'each fingertip needs a raised nail surface');
    if(f>0)assert.equal(moved.size,10);
    assert.ok(maxDistance<.00055,'detachment '+maxDistance);
    assert.ok(highestEdge<0,'lifted edge '+highestEdge);
  }
  cut.dispose();
  assert.equal(cut.nails.parent,null);
  assert.equal(body.geometry,original);
});
