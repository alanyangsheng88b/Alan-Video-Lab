// An owner-local, unencrypted ZIP. It carries the actual derived take,
// not a URL, token, duplicate canonical source or browser state.
import {zipSync} from 'three/addons/libs/fflate.module.js';
import {RIG,inspectGLB} from '../alan-character-assets/index.mjs';
import {check,read} from './codec.mjs';

const instructions = `# Alan Character Release 1

仅限资产所有者或另行获授权的应用。ZIP 未加密，请勿上传至公共仓库或开放 CDN。
解压后比对 release.json 中每个文件的 SHA-256。摘要只能检测误改，不能证明签发者。

- character.glb：完整角色、当前服装、蒙皮、形变、当前帧和一条可播放的动画。
- motion.glb：同名骨骼和 Armature 的独立动作，不含网格、纹理或标准形变目标。
- release.json：版本、源资产、坐标系、接口约定、动画参数及文件清单。
- 在工作室导入任一 GLB 可恢复关联方案（需相应源模型的访问权限）。
  动作导入保留接收方的服装、档位、材质及场景位姿；表情由 SDK 依据内嵌参数重建。
- 在原生 Three.js 使用 GLTFLoader.loadAsync('character.glb')，将 scene 加入场景，
  用 new AnimationMixer(scene) 播放 animations[0]，每帧 update(deltaSeconds)。
  需要独立动作时加载 motion.glb，改在完整角色的 mixer 上播放其 animations[0]。
- 片长已按实际速度烘焙，播放倍率设为 1。摄影机、环境和临时动作淡入不随包发布。
  自定义皮肤与织物着色器在通用查看器中使用 glTF PBR 近似；精确材质需 Alan SDK。

请只在身份和资源权限均受保护的地址上托管私有文件。
`;

export function archive(full,clip,a,b){
  check(a.kind==='character' && b.kind==='animation' &&
    a.sourceSha256===b.sourceSha256 && JSON.stringify(a.state)===JSON.stringify(b.state),
    '导出期间方案已改变，请暂停后重试');
  const inspection=inspectGLB(full), {json}=read(full);
  const file=(name,receipt)=>({name,sha256:receipt.sha256,bytes:receipt.bytes,
    kind:receipt.kind,clips:receipt.clips,animatedJoints:receipt.animatedJoints});
  const manifest={
    format:'alan-character-publication/1',
    scope:'owner-only',redistribution:false,sourceSha256:a.sourceSha256,
    assetVersion:a.state.quality==='v112'?'11.2.0':'11.3.0',
    compatibility:{sdk:'1.x',three:'0.170.0',gltf:'2.0'},
    coordinates:{unit:'meter',up:'+Y',front:'+Z',handedness:'right',rotation:'radians',time:'seconds'},
    rig:{sha256:RIG,joints:inspection.joints},channels:inspection.channels,
    triangles:inspection.triangles,materials:json.materials.map(m=>m.name),
    textures:json.textures.map(t=>({image:t.source,mimeType:json.images[t.source].mimeType})),
    clip:{name:json.animations[0].name,seconds:a.state.duration/a.state.speed,frames:a.frames,fps:a.fps},
    state:a.state,files:[file('character.glb',a),file('motion.glb',b)]
  };
  const text=new TextEncoder();
  // Mesh streams already hold compressed PNG/JPEG and sparse shape data.
  // STORE avoids blocking mobile UIs on another long deflate pass.
  return zipSync({
    'character.glb':new Uint8Array(full),
    'motion.glb':new Uint8Array(clip),
    'release.json':text.encode(JSON.stringify(manifest,null,2)+'\n'),
    'README.zh.md':text.encode(instructions)
  },{level:0}).buffer;
}
