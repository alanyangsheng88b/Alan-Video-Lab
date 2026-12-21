// No network, browser, or filesystem dependencies. Exact reviewed 3D files only.
const deepFreeze=o=>{if(o&&typeof o==='object'&&!Object.isFrozen(o)){for(const v of Object.values(o))deepFreeze(v);Object.freeze(o)}return o};
const artifact=(source,input,bytes,sha256)=>({source,input,bytes,sha256});
const still=['still','turn'];
const T='electronics.mosfet.si.n-channel.to220ab.wirebond';
const C='electronics.capacitor.mlcc.0603.grm188r71e104ka01';
const R='electronics.resistor.metal-film.axial.mrs25-example';
const F='electronics.resistor.thick-film.0603.rk73-example';
const H='electronics.mosfet.si.trench.n-channel.example';
const P='electronics.capacitor.film.pet.metallized.wima-mks2-100nf250v-example';
const version='0.1.0-review';
const noteMos='TO-220AB 封装与键合示意；不能判断具体功率晶胞、布线工艺或器件额定值。';
const noteMlcc='厂家标称外形；内部剖面是典型教学结构，层数、比例、颜色不代表实际工艺。';
const noteMRS='MRS25 外形范围内的示例，非厂商 CAD；膜厚、刻槽参数与色环仅作教学。';
const Mref=['https://www.infineon.com/dgdl/Infineon-IRF540N-DataSheet-v01_01-EN.pdf?fileId=5546d462533600a4015355e39f0d19a1#page=8','https://fscdn.rohm.com/en/techdata_basic/transistor/inner_structure/TO220AB_Inner_Structure-e.pdf#page=1'];
const Cref=['https://www.murata.com/en-eu/api/pdfdownloadapi?cate=luCeramicCapacitorsSMD&partno=GRM188R71E104KA01%23#page=2','https://article.murata.com/en-global/article/basics-of-capacitors-3'];
const Rref=['https://www.vishay.com/docs/28724/mrs16m25.pdf'];
const Mmeta=artifact('to220','part-catalog.json',2964,'6e07a3f526cf16d39e26d25c650a463d9c833e6a3619ffa1dfb1dbc310d258b9');
const Cmeta=artifact('mlcc','parts.json',7629,'8270691091ad15c00e1b00400b0292a835b3079a0711d5df7c9e74a19c33fae3');
const Rmeta=artifact('mrs25','parts.json',3062,'80fac110d12b3b077d9136b3e99798e923d1ef657bc945cc920f6edac39c8ce3');
const Ccharge=artifact('charge','charge-contract.json',2981,'a1b442af927b9ff347a058e8c57f1521913bfa7388f00fa42d4c62db48e5bab2');
const thickFilmNodes=["substrate", "resistive-film", "protective-layer", "left-inner", "left-end", "left-base", "left-top", "right-inner", "right-end", "right-base", "right-top"];
const filmPartIds=deepFreeze({"exterior":["housing","seal","terminal.a","terminal.b","marking"],"section":["housing","seal","terminal.a","terminal.b","winding.core","film.a","electrode.a","film.b","electrode.b","contact.a","contact.b"]});
const variants=[
 {id:T,stem:'silicon-power-nmos-to220ab',version,label:'硅功率 NMOS · TO‑220AB',labelEn:'Silicon power NMOS · TO-220AB',note:noteMos,
  defaultVariant:'package',metadata:Mmeta,sources:Mref,sourceBlendSHA256:'e6cd863d262b3bda4574cb24fffb12cb46c4b8fe091cdff9c0c5ad83c3a3d505',variants:{
   package:{label:'封装与键合线',modes:[...still,'reveal'],
    model:artifact('to220','to220ab-power-mosfet.glb',429372,'cea37f55f105db21cee1e164c1754354243f4e2ce09fbb58b4b3ec2ca760716f'),
    thumb:artifact('to220','01-assembled.png',1007147,'2f0d40a7cb0d044293a4e76c8d8e2fa7c12bdf0949e3cc8751ed90be2e919278'),
    clips:[{mode:'reveal',name:'Reveal and Reassemble Shell',from:1/24,to:121/24,channels:[{node:14,path:'translation'}]}]}}},
 {id:C,stem:'mlcc-0603-grm188r71e104ka01',version,label:'MLCC 陶瓷电容 · 0603',labelEn:'MLCC ceramic capacitor · 0603',note:noteMlcc,
  defaultVariant:'exterior',metadata:Cmeta,sources:Cref,sourceBlendSHA256:'21a92b13de9c75cf1b5403dd85ac68d50f0ce0fe4622df067b7cb12d1160fbb6',variants:{
   exterior:{label:'标称外观',modes:still,clips:[],group:'exterior',
    model:artifact('mlcc','exterior.glb',8164,'c188727852d4f05f3a856aa5996755c214208570058151c3a1b63a5158f17f61'),
    thumb:artifact('mlcc','exterior.png',671596,'555aa2eab9a208e76995fd0aa0ab88b6494f8bc2bb2daecc253aafb941ce99f0')},
   section:{label:'典型内部剖面',modes:still,clips:[],group:'section',
    model:artifact('mlcc','section.glb',57496,'b223f0ef210000e7ce0c2d00b9ec85f92206793104cdab2f298f2e3a0e58a92a'),
    thumb:artifact('mlcc','section.png',670580,'0e5109ca4e1376a840ca95142ab65c711077f090cbf98483f7feb855e360008a')},
   charge:{label:'充放电动画（定性）',modes:[...still,'charge'],group:'section',
    clips:[{name:'charge-discharge-qualitative',mode:'charge',from:0,to:6,channels:[{node:1,path:'scale'},{node:4,path:'scale'}]}],
    model:artifact('charge','mlcc-0603-charge-single-clip.glb',71316,'f93ec855b1ff24c205b5a4e8188d7c7abe440dffc92299dfee741ba7c2f6d883'),
    thumb:artifact('charge','charged.png',702408,'b1d232cc86911f34975b4f0234caffcccbb214f3a5280106b26365f89a999db2'),
    animationMetadata:Ccharge,
    animationSourceBlendSHA256:'29ad5d5c9153f8ecf42c0ed265620b707de6fb079ca4316e27e89ef825d9d8cc'}}},
 {id:R,stem:'metal-film-axial-mrs25-example',version,label:'轴向金属膜电阻 · MRS25 示例',labelEn:'Axial metal-film resistor · MRS25 example',note:noteMRS,
  defaultVariant:'exterior',metadata:Rmeta,sources:Rref,sourceBlendSHA256:'3d06dee3eede646ec50035450c2b81acfd53ec0e30b8e9d284dc3e8f275aa337',variants:{
   exterior:{label:'标称外观和色环示例',modes:still,clips:[],group:'exterior',fitPart:'lacquer.body',
    model:artifact('mrs25','exterior.glb',169520,'3f93669ab8ed4ed58dcc3347d937e6b6c8568642b5e836c34ff41d6b057a01f8'),
    thumb:artifact('mrs25','exterior.png',635899,'1a5e0b12108756a4a4bfb6e270c80c67f264f7c78602ae91d2a97fa2c4ff6300')},
   exposed:{label:'去涂层与真实几何刻槽',modes:still,clips:[],group:'exposed',fitPart:'film.helical-region',
    model:artifact('mrs25','exposed.glb',461388,'12ae1756c9d843745fad0b7c4ec8fde28b4ff472640066a27d36d2167643d6b5'),
    thumb:artifact('mrs25','exposed.png',664370,'571a67c466a3ad9414f5f6cf6d8c6f55ccbe279bab8c98a5dcf81e33059f223d')}}},
 {id:F,stem:'thick-film-0603-rk73-example',version,label:'厚膜贴片电阻 · 0603 示例',labelEn:'Thick-film chip resistor · 0603 example',
  note:'依据 KOA RK73 1J 系列代表性外形；内部结构及膜厚为教学示意，不对应具体料号、修调形状、阻值或实测样品。',
  visualBoundsMm:[1.6,0.8,0.4545],defaultVariant:'exterior',metadata:artifact('thickfilm','parts.json',3305,'3f45e8bdfca2508572db42492bd60db2523763eef732a1b9e6723bc82b4339f0'),
  sources:['https://www.koaspeer.com/products/resistors/general-purpose/rk73h/','https://www.koaspeer.com/pdfs/RK73-FT.pdf#page=1'],
  sourceBlendSHA256:'749d7fe88f875e30d3c7171622fe06e07a029fcbabcfb01d3e92919385a2c8ca',variants:{
   exterior:{label:'外观与可选部件',modes:still,clips:[],group:'exterior',
    model:artifact('thickfilm','thickfilm-0603.glb',222048,'ef2b2929628f17737fe13b6a882edc1002d47d6ff6f058a10703758a0e16832c'),thumb:artifact('thickfilm','thickfilm-0603.png',564588,'3ed942b6942919cfbe7bd528a103bddfdaa26e15045cefc51b264cbec355d063')}}},
 {id:H,stem:'silicon-trench-nmos-teaching',version,label:'沟槽型硅功率 NMOS · 教学剖面',labelEn:'Silicon trench-gate NMOS · teaching section',
  note:'典型开启态教学剖面，非工艺比例、阈值或电流仿真；示意电子向背面漏极漂移，常规电流方向相反。',
  defaultVariant:'section',metadata:artifact('trench','parts.json',6600,'37e7573a372f2f035fa9596e9c951d0932ac7658b650687e26c25e5e374c4434'),
  sources:['https://toshiba.semicon-storage.com/us/semiconductor/knowledge/faq/mosfet/what-types-of-structures-are-there-in-mosfets.html'],
  sourceBlendSHA256:'0c8cdfb768396190e91d39387912f0d27d083f56c723a2de4d48589f92ecb4fd',variants:{
   section:{label:'竖直沟道 · 定性电子路径',modes:[...still,'conduction'],group:'section',
    clips:[{name:'trench-silicon-qualitative-conduction',mode:'conduction',from:1/24,to:115/24,channels:[20,21,22,23].map(node=>({node,path:'translation'}))}],
    model:artifact('trench','trench-silicon-conduction.glb',378804,'fa99fecbc34d1f52e3a2368161c52ca61d6ea657d6d39878594635c93b7369ca'),
    thumb:artifact('trench','trench-silicon.png',364280,'7bab680c5ed7dd099a0dfc4511aea01a722027e9cba407a36aa52ac5a13d1bac')}}},
 {id:P,stem:'wima-mks2-pet-film-100nf250v-example',version,label:'金属化 PET 薄膜电容 · WIMA MKS 2',labelEn:'Metallized PET film capacitor · WIMA MKS 2',
  note:'WIMA MKS 2（100 nF / 250 VDC）厂家标称封装；内部卷绕、膜厚、层数、颜色与丝印位置均为教学示意，非特定批次实物或数值仿真。',
  nominalBodyMm:[7.2,4.5,9.5],nominalPinPitchMm:5,defaultVariant:'exterior',metadata:artifact('film','parts.json',6710,'f9b5d82d77d7d9ed19fb78802bda9031538f1561bdd26886f165d0379ef5e275'),
  sources:["https://wima.de/wp-content/uploads/media/e_WIMA_MKS_2.pdf#page=2","https://www.wima.de/en/our-product-range/metallized-capacitors/","https://www.wima.de/wp-content/uploads/media/WIMA-Filmcapacitors.pdf#page=4","https://www.wima.de/en/service/knowledge-base/special-technical-subjects/"],sourceBlendSHA256:'e79178e1e5f9f7087bcea3bc4538b14dd05a91b0c197056c8eefd252bd416e9b',variants:{
   exterior:{label:'厂家标称封装与引线',modes:still,clips:[],group:'exterior',model:artifact('film','mks2-exterior.glb',218888,'7e444983bec6f7a99a21d87b823420a54521c532978cca4ceed16a81304f2718'),thumb:artifact('film','mks2-exterior.png',530592,'e6f5977af3a12f91edceeeb546516d7622e34cadf224751e7c2df09330cbd9ca')},
   section:{label:'典型金属化薄膜卷绕剖面',modes:still,clips:[],group:'section',model:artifact('film','mks2-section.glb',594768,'9a3ca2ecc92bf63ca465f00077c24a3b2d30d581e40274501008278a401ad136'),thumb:artifact('film','mks2-section.png',553618,'88ab249511f9de47cd5c10eb74006fd53d0045a7abc0d3c161822ac27f6ac632')}}},
];
export const VARIANT_ASSETS=deepFreeze(variants);
export const variantCatalogSchema='electronics-asset-catalog/variant-review-v1';
export const variantCatalogPath='/electronics/standard/variants/manifest.json';
export function variantDeclaration(id,version,variant){
 const base=VARIANT_ASSETS.find(a=>a.id===id&&a.version===version);
 if(!base||typeof variant!=='string'||!Object.hasOwn(base.variants,variant))throw Error('未知或不可回退的电子资产版本与视图');
 const {variants,...common}=base;
 return Object.freeze({...common,...variants[variant],variant});
}
export function resolveVariantPin(pin){
 if(!pin||typeof pin!=='object')throw Error('电子资产引用无效');
 const {id,version,variant,motion,sha256}=pin;
 const d=variantDeclaration(id,version,variant);
 if(sha256!==d.model.sha256||!d.modes.includes(motion))throw Error('电子资产 SHA 或动画能力不匹配');
 return d;
}
export function sampleVariantClip(pin,seconds,duration){
 const d=resolveVariantPin(pin),clip=d.clips.find(x=>x.mode===pin.motion);
 if(!clip)return d.clips[0]?.from??null; // fixed frame only, no fabricated animation
 if(!Number.isFinite(seconds)||!Number.isFinite(duration)||duration<=0)throw Error('电子资产动画时间无效');
 return clip.from+(clip.to-clip.from)*Math.max(0,Math.min(1,seconds/duration));
}
const toc=deepFreeze([
 ['encapsulant','塑封体','Mold compound',[14]],
 ['drain_tab','漏极散热片','Drain tab',[3]],
 ['gate_terminal','栅极端子 G','Gate terminal G',[17]],
 ['drain_terminal','漏极端子 D','Drain terminal D',[4]],
 ['source_terminal','源极端子 S','Source terminal S',[28]],
 ['die_attach','导电固晶层','Conductive die attach',[0]],
 ['die','硅芯片','Silicon die',[23]],
 ['gate_bond','栅极键合线','Gate bond wire',[15]],
 ['source_bonds','源极键合线组','Source bond wires',[24,25,26]],
 ['gate_finger','栅极引线框架','Gate leadframe finger',[16]],
 ['drain_neck','漏极引线框架','Drain leadframe neck',[1]],
 ['drain_paddle','漏极固晶载片','Drain die paddle',[2]],
 ['source_finger','源极引线框架','Source leadframe finger',[27]],
 ['top_gate_pad','栅极焊盘','Top gate pad',[29]],
 ['top_source_metallization','源极金属化层','Top source metallization',[30]],
 ['passivated_die_top','芯片钝化表面','Passivated die top',[18]],
]);
const tocNames={0:'conductive_die_attach',1:'drain_leadframe_neck',2:'drain_paddle_exposed_copper',3:'drain_tab_and_die_paddle',4:'drain_terminal',14:'encapsulant',15:'gate_aluminum_bond',16:'gate_leadframe_finger',17:'gate_terminal',18:'passivated_die_top',23:'silicon_power_die',24:'source_aluminum_bond_1',25:'source_aluminum_bond_2',26:'source_aluminum_bond_3',27:'source_leadframe_finger',28:'source_terminal',29:'top_gate_pad',30:'top_source_metallization'};
function readGlb(bytes){
 if(!ArrayBuffer.isView(bytes)||bytes.byteLength<24)throw Error('电子资产 GLB 头部无效');
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const header=view.getUint32(0,true),version=view.getUint32(4,true),total=view.getUint32(8,true),jsonLength=view.getUint32(12,true);
 if(header!==0x46546c67||version!==2||total!==view.byteLength||jsonLength<4||jsonLength%4||jsonLength+28>total||view.getUint32(16,true)!==0x4e4f534a)throw Error('电子资产 GLB 格式无效');
 const offset=20+jsonLength;
 if(view.getUint32(offset,true)!==total-offset-8||view.getUint32(offset+4,true)!==0x004e4942)throw Error('电子资产 GLB 数据块无效');
 const g=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(new Uint8Array(bytes.buffer,bytes.byteOffset+20,jsonLength)));
 if(!Array.isArray(g.nodes)||g.nodes.length>128||g.buffers?.length!==1||g.buffers[0]?.uri!==undefined||g.images?.some(i=>i.uri!==undefined))throw Error('电子资产仅接受封闭 GLB 数据');
 return g;
}
const physical=/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/;
export function inspectVariantGLTF(d,bytes){
 if(d.model.bytes!==bytes.byteLength)throw Error('电子资产长度不匹配');
 const g=readGlb(bytes),found=(g.animations??[]);
 if(found.length!==d.clips.length)throw Error('电子资产动画数量不匹配');
 const clips=d.clips.map(want=>{
  const [a]=found.filter(a=>a.name===want.name);
  if(!a||a.channels.length!==want.channels.length||a.samplers.length!==want.channels.length)throw Error('电子资产动画声明不匹配');
  const seen=new Set();
  for(const c of a.channels){
   const key=c.target.node+'/'+c.target.path;
   if(seen.has(key)||!want.channels.some(x=>key===x.node+'/'+x.path))throw Error('电子资产动画目标无效');
   seen.add(key);const sm=a.samplers[c.sampler],t=g.accessors[sm?.input],v=g.accessors[sm?.output];
   if(!t||!v||!Number.isInteger(t.count)||t.count<2||v.count!==t.count||t.componentType!==5126||t.type!=='SCALAR'||v.type!=='VEC3'||
     !Number.isFinite(t.min?.[0])||!Number.isFinite(t.max?.[0])||Math.abs(t.min[0]-want.from)>1e-6||Math.abs(t.max[0]-want.to)>1e-6)throw Error('电子资产动画时钟无效');
  }
  return {name:want.name,mode:want.mode,from:want.from,to:want.to,duration:want.to-want.from};
 });
 let parts=[],ignoreNodes=[];const seen=new Set();
 if(d.id===T){
  parts=toc.map(([id,label,labelEn,nodeIndices])=>{
   if(nodeIndices.some(i=>g.nodes[i]?.name!==tocNames[i]))throw Error('封装部件节点不匹配');
   return {id,selectionId:id,label,labelEn,parentId:null,nodeIndices:[...nodeIndices]};
  });
 }else if(d.id===F){
  if(g.nodes.length!==thickFilmNodes.length)throw Error('厚膜电阻部件数量不匹配');
  parts=thickFilmNodes.map((id,i)=>{
   if(g.nodes[i]?.name!==id||g.nodes[i].mesh===undefined||typeof g.nodes[i].extras?.label_zh!=='string')throw Error('厚膜电阻部件节点不匹配');
   return {id,selectionId:id,parentId:null,nodeIndices:[i],nodeName:id};
  });
 }else if(d.id===P){
  const expected=filmPartIds[d.variant];
  if(!expected||g.scenes?.length!==1||g.nodes.length!==expected.length)throw Error('薄膜电容必须仅包含当前视图的物理部件');
  parts=expected.map(id=>{
   const index=g.nodes.findIndex(n=>n.extras?.partId===id),n=g.nodes[index];
   if(index<0||n.name!==d.variant+'.'+id||n.mesh===undefined||n.extras.overlayId||typeof n.extras?.label_zh!=='string'||typeof n.extras?.label_en!=='string')throw Error('薄膜电容部件节点不匹配');
   return {id,selectionId:id,parentId:null,nodeIndices:[index],nodeName:n.name};
  });
 }else{
  g.nodes.forEach((n,i)=>{
   if(n.extras?.overlayId){
    const label=String(n.extras.overlayId), expected=d.id===H?['overlay.channel.left','overlay.channel.right','overlay.electron.0','overlay.electron.1','overlay.electron.2','overlay.electron.3'][i-18]:null;
    if(n.extras.partId||(d.id===H?(label!==expected||n.name!==expected):(d.variant!=='charge'||!label.startsWith('overlay.charge.'))))throw Error('教学叠层不属于此资产');
    ignoreNodes.push(i);return;
   }
   if(n.mesh===undefined)return;
   const id=n.extras?.partId;
   if(!physical.test(id??'')||seen.has(id))throw Error('电子资产缺少稳定部件 ID');
   seen.add(id);parts.push({id,selectionId:id,parentId:null,nodeIndices:[i],nodeName:n.name});
  });
  const expected=d.id===H?18:d.id===C?(d.variant==='exterior'?3:30):(d.variant==='exterior'?3:6);
  if(parts.length!==expected||ignoreNodes.length!==(d.id===H?6:d.variant==='charge'?5:0))throw Error('电子资产的物理部件数量不匹配');
 }
 return {parts,ignoreNodes,clips};
}
