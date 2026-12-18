// Owner-local publication. GLBs interoperate with ordinary players; offline
// editing uses the verified source and typed recipe, not arbitrary glTF input.
import {zipSync} from 'three/addons/libs/fflate.module.js';
import {RIG, MANIFEST_SHA256, inspectGLB, sha256, openLocalCatalog, closeLocalCatalog}
  from '../alan-character-assets/index.mjs';
import {check,read} from './codec.mjs';
import {sourceDelta,recoverSource} from './delta.mjs';
import {unzipStored} from './zip.mjs';

const instructions = `# Alan Character Studio · 个人离线包 2
仅限资产所有者及另行获授权的应用。本包未加密，可还原所选档位的原始模型；
请勿上传公共仓库或开放 CDN。SHA-256 检查损坏，不是发布者签名。

- 在全新的应用中用 Alan SDK 1.1 的 loadCharacterPackage(buffer,{scene}) 加载整个 ZIP。
  执行 player.play()，逐帧 player.update(deltaSeconds)，最后 player.dispose()。
  只包含所选档位。无需原站、登录状态或浏览器缓存。不要重新压缩或修改文件。
- character.glb：完整网格、蒙皮、形变及当前动作。第三方查看器中以 1× 播放，
  服装和材质固定在导出时刻，着色器以标准 PBR 近似；需要动态换装请使用 ZIP + SDK。
- motion.glb：独立骨骼动作，不含网格或标准面部权重。可在完整角色上播放。
- release.json：发布记录、两个 GLB 的校验值、来源与各档位锁定摘要。
- catalog.json 和 source.delta：用于离线还原原始授权档位。没有网络授权凭据。
- 包含交互道具时请用 SDK 1.2 及以上版本；道具动画也烘焙到了完整 GLB。
- 不含音频文件、灯光、镜头、撤销历史或其他工程素材。
  如需继续制作，请另存可编辑工程并保留原始音频。
`;
const encoder=new TextEncoder(), decoder=new TextDecoder('utf-8',{fatal:true});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const legacy='alan-character-publication/1', current='alan-character-publication/2';

export function validateVersion(version){
  // Stable SemVer releases only; no implicit coercion/leading zeroes.
  check(typeof version==='string' && /^(?:0|[1-9]\d{0,8})(?:\.(?:0|[1-9]\d{0,8})){2}$/.test(version),
    '请输入三段发布版本号，例如 1.1.0');
  return version;
}

function basicManifest(full,a,b){
  check(a.kind==='character' && b.kind==='animation' && a.fps===b.fps && a.frames===b.frames &&
    a.sourceSha256===b.sourceSha256 && same(a.state,b.state),'角色与动作来自不同方案，请暂停后重新导出');
  const info=inspectGLB(full), {json}=read(full);
  const file=(name,receipt)=>({name,sha256:receipt.sha256,bytes:receipt.bytes,
    kind:receipt.kind,clips:receipt.clips,animatedJoints:receipt.animatedJoints});
  return {
    format:legacy,scope:'owner-only',redistribution:false,sourceSha256:a.sourceSha256,
    assetVersion:a.state.quality==='v112'?'11.2.0':'11.3.0',
    compatibility:{sdk:'1.x',three:'0.170.0',gltf:'2.0'},
    coordinates:{unit:'meter',up:'+Y',front:'+Z',handedness:'right',rotation:'radians',time:'seconds'},
    rig:{sha256:RIG,joints:info.joints},channels:info.channels,
    triangles:info.triangles,materials:json.materials.map(m=>m.name),
    textures:json.textures.map(t=>({image:t.source,mimeType:json.images[t.source].mimeType})),
    clip:{name:json.animations[0].name,seconds:a.state.duration/a.state.speed,frames:a.frames,fps:a.fps},
    state:a.state,...(a.sceneData?{sceneData:a.sceneData}:{}),files:[file('character.glb',a),file('motion.glb',b)]
  };
}

async function publication(basic,full,catalog,entries,version){
  const tier=basic.state.quality, {json}=read(full);
  check(catalog.models[tier]?.sha256===basic.sourceSha256 &&
    same(catalog.rig.joints,basic.rig.joints) && same(catalog.channels,basic.channels),'角色绑定或来源不符');
  const models=Object.fromEntries(Object.entries(catalog.models).map(([id,model])=>{
    const {version,purpose,sha256,bytes,triangles}=model;
    return [id,{version,purpose,sha256,bytes,triangles,included:id===tier}];
  }));
  const files=[...basic.files];
  for(const name of ['catalog.json','source.delta','README.zh.md']){
    const bytes=entries.get(name);
    files.push({name,sha256:await sha256(bytes),bytes:bytes.byteLength});
  }
  return {
    ...basic,format:current,characterId:catalog.id,version:validateVersion(version),
    source:{...catalog.source,release:catalog.version,revision:catalog.revision,
      catalogSha256:MANIFEST_SHA256,selected:tier},models,
    compatibility:{...basic.compatibility,sdk:basic.sceneData?'>=1.2.0 <2.0.0':'>=1.1.0 <2.0.0'},
    coordinates:catalog.space,rig:catalog.rig,
    wardrobe:{...catalog.wardrobe,reservedSlots:['handheld','eyewear','headset']},
    presets:{expressions:catalog.expressions,poses:catalog.motion.poses,motions:catalog.motion.actions},
    dependencies:json.materials.map(m=>({name:m.name,
      baseColorTexture:m.pbrMetallicRoughness?.baseColorTexture?.index??null,
      normalTexture:m.normalTexture?.index??null,metallicRoughnessTexture:m.pbrMetallicRoughness?.metallicRoughnessTexture?.index??null})),
    playback:{snapshotSeconds:basic.state.time,glbWardrobe:'snapshot',sdkWardrobe:'timeline',
      audioIncluded:false,sourceRecovery:'ALD1'},files
  };
}

export async function archive(full,clip,a,b,source,catalog,version){
  const basic=basicManifest(full,a,b);
  const manifestBytes=encoder.encode(JSON.stringify(catalog)+'\n');
  check(await sha256(manifestBytes)===MANIFEST_SHA256 && await sha256(source)===a.sourceSha256,
    '导出期间模型或清单已改变，请重新载入');
  const delta=sourceDelta(source,full);
  check(await sha256(recoverSource(delta,full))===a.sourceSha256,'发布前原始模型还原失败');
  const entries=new Map([
    ['character.glb',new Uint8Array(full)], ['motion.glb',new Uint8Array(clip)],
    ['catalog.json',manifestBytes], ['source.delta',new Uint8Array(delta)],
    ['README.zh.md',encoder.encode(instructions)]
  ]);
  const receipt=await publication(basic,full,catalog,entries,version);
  const text=encoder.encode(JSON.stringify(receipt)+'\n');
  check(text.byteLength<=2*1024*1024,'发布清单过长，请缩短片段');
  entries.set('release.json',text);
  // Fixed timestamp keeps the binary digest reproducible for a frozen take.
  return zipSync(Object.fromEntries(entries),{level:0,mtime:new Date(2000,0,1)}).buffer;
}

export async function openPackage(buffer,inspectRelease,{expectedSha256,signal}={}){
  signal?.throwIfAborted();
  const entries=unzipStored(buffer), digest=await sha256(buffer);
  check(expectedSha256===undefined || expectedSha256===digest,'ZIP SHA-256 与指定版本不符');
  const character=entries.get('character.glb'), motion=entries.get('motion.glb');
  const doc=JSON.parse(decoder.decode(entries.get('release.json')));
  const old=doc?.format===legacy && entries.size===4;
  check(old || (doc?.format===current && entries.size===6),'不兼容的角色发布格式');
  const full=await inspectRelease(character), animation=await inspectRelease(motion);
  const basic=basicManifest(character,full,animation);
  if(old){
    check(!basic.sceneData,'不兼容的道具清单');
    // Preserve V1 imports even when the current normalizer adds default fields.
    const state=read(character).json.asset.extras.alanRelease.state;
    check(same(doc,{...basic,state}),'旧版清单与 GLB 不匹配');
    return {manifest:{...basic,characterId:'alan',version:'1.0.0'},character,motion,sha256:digest};
  }
  signal?.throwIfAborted();
  const source=recoverSource(entries.get('source.delta'),character);
  const catalog=await openLocalCatalog(entries.get('catalog.json'),basic.state.quality,source);
  try{
    const manifest=await publication(basic,character,catalog,entries,doc.version);
    check(same(doc,manifest),'发布清单与文件不匹配，已拒绝加载');
    signal?.throwIfAborted();
    return {manifest,character,motion,sha256:digest,catalog};
  }catch(error){
    closeLocalCatalog(catalog);
    throw error;
  }
}
