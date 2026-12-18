// Original teaching solids. No manufacturer drawings, measured data or pinout claims.
// Coordinates in mm, viewer Y up, Z toward the user. All geometry is affine in
// the inputs so the same checked model generates editable Sculta-Pipe source.
const black='#283443', gold='#DBA751', silver='#B3C3D0', copper='#D78045';
const box=(x,y,z,w,h,d)=>({op:'add',shape:'box',center:[x,y,z],size:[w,h,d]});
const tube=(axis,x,y,z,diameter,height)=>({op:'add',shape:'cylinder',axis,center:[x,y,z],diameter,height});
const part=(id,name,color,metallic,first,...cuts)=>({
  id,name,color,metallic,visible:true,kind:cuts.length?'boolean':first.shape,
  primitives:[first,...cuts.map(c=>({...c,op:'cut'}))]
});
const metal=(id,name,shape,color=silver)=>part(id,name,color,.72,shape);
const field=(label,min,max,value,targets=['body'],step=.1)=>({label,min,max,default:value,targets,step});
const leads=(min,max,value,targets)=>field('引脚长度',min,max,value,targets);
const pitch=(min,max,value,targets)=>field('引脚间距',min,max,value,targets,.01);
const diameter=(min,max,value)=>field('本体直径',min,max,value);
const hole=(targets)=>field('安装孔直径',2,4,3.2,targets);
const pair=['anode','cathode'];
const pinIDs=Array.from({length:8},(_,i)=>'pin'+(i+1));

// The input validator and compiler use these same dimensions. Do not branch
// on a numeric parameter: the compiler also evaluates the affine 0/1 basis.
const designs={
  gan:{
    name:'GaN HEMT · 底部焊盘',category:'功率器件',keywords:'氮化镓 功率管 无引脚 横向 HEMT',
    description:'低矮无引脚封装示意。分离顶盖可见芯片凹位，背面为散热焊盘。非实际电极布局。',
    parameters:{bodyWidth:field('塑封体宽度',6,12,8),bodyHeight:field('塑封体高度',5,10,6),bodyDepth:field('塑封体厚度',1.2,2.6,1.6)},
    build({bodyWidth:w,bodyHeight:h,bodyDepth:d}){
      const contact=(n,x,y)=>metal('pad'+n,'边缘焊盘 '+n,box(x,y,-d/2-.15,1.25,1,.3),gold);
      return [
        part('body','薄型塑封体','#243F57',.05,box(0,0,0,w,h,d),box(0,0,d/2-.24,w-3,h-2,.92)),
        part('die','GaN 芯片','#2CB9CC',.22,box(0,0,d/2-.50,w-3,h-2,.4)),
        metal('clip','顶部金属片',box(0,0,d/2-.15,w-3,h-2,.3),copper),
        metal('thermal','散热焊盘',box(0,0,-d/2-.15,w-3,h-1,.3),silver),
        contact(1,-w/2+.3,h/4),contact(2,-w/2+.3,-h/4),
        contact(3,w/2-.3,h/4),contact(4,w/2-.3,-h/4)
      ];
    }
  },
  igbt:{
    name:'IGBT · 功率模块',category:'功率器件',keywords:'绝缘栅双极型晶体管 续流二极管 模块',
    description:'双芯片与绝缘基板置于有盖壳体中。引出端仅示意位置，不表示电路连接。',
    parameters:{bodyWidth:field('壳体宽度',24,42,32),bodyHeight:field('壳体高度',17,28,21),holeDiameter:hole(['base'])},
    build({bodyWidth:w,bodyHeight:h,holeDiameter:b}){
      const bore=x=>tube('z',x,0,-4,b,2.6);
      const terminal=(n,x)=>metal('post'+n,'功率端子 '+n,box(x,h/2-2.5,4.5,3,2.5,3),gold);
      return [
        part('body','绝缘壳体',black,.04,box(0,0,0,w,h,6),box(0,-1.5,1.6,w-5,h-8,3.2)),
        part('base','双孔底板',silver,.78,box(0,0,-4,w+12,h,2),bore(-w/2-3),bore(w/2+3)),
        part('ceramic','绝缘陶瓷','#EAEADB',.02,box(0,-1.5,.35,w-5,h-8,.7)),
        part('die','IGBT 芯片','#357AAE',.22,box(-w*.18,-1.5,1.05,w*.31,h*.30,.7)),
        part('freewheel','二极管芯片','#7257AA',.22,box(w*.19,-1.5,1.05,w*.22,h*.25,.7)),
        part('cover','模块盖板','#889AAD',.12,box(0,-1.5,2.5,w-5,h-8,1)),
        terminal(1,-w*.27), terminal(2,0), terminal(3,w*.27)
      ];
    }
  },
  diode:{
    name:'二极管 · 轴向引线',category:'分立器件',keywords:'整流 阴极 色环 diode',
    description:'浅色环标记示意阴极一侧。引线和外壳为独立实体，不表示内部结结构。',
    parameters:{bodyWidth:field('管体长度',5,12,7),diameter:diameter(2.5,6,4),leadLength:leads(4,14,8,pair)},
    build({bodyWidth:w,diameter:d,leadLength:l}){
      const band=w/2-1.4;
      return [
        part('body','轴向管体',black,.04,tube('x',0,0,0,d,w)),
        part('band','阴极标记环','#E7E6D7',.08,tube('x',band,0,0,d+.36,.9),tube('x',band,0,0,d,1.4)),
        metal('anode','阳极引线',tube('x',-(w+l)/2,0,0,.6,l)),
        metal('cathode','阴极引线',tube('x',(w+l)/2,0,0,.6,l))
      ];
    }
  },
  resistor:{
    name:'电阻 · 厚膜贴片',category:'无源器件',keywords:'SMD 片式 电阻膜 激光调阻 resistor',
    description:'陶瓷基体、两端电极与带修调槽的电阻膜。层厚经过放大，不能据此推算阻值。',
    parameters:{bodyWidth:field('陶瓷宽度',4,9,6),bodyHeight:field('陶瓷高度',2.5,5,3.2),bodyDepth:field('陶瓷厚度',.6,2,1)},
    build({bodyWidth:w,bodyHeight:h,bodyDepth:d}){
      return [
        part('body','陶瓷基体','#EEE7CE',.02,box(0,0,0,w,h,d)),
        part('film','带槽电阻膜','#354047',.06,box(0,0,d/2+.15,w,h-.8,.3),box(.25,h/4,d/2+.15,.45,h/2+.4,.9)),
        metal('left','左端电极',box(-w/2-.55,0,.15,1.1,h,d+.3)),
        metal('right','右端电极',box(w/2+.55,0,.15,1.1,h,d+.3))
      ];
    }
  },
  capacitor:{
    name:'电容 · 径向铝电解',category:'无源器件',keywords:'圆柱 罐体 防爆槽 capacitor',
    description:'圆筒、顶部刻槽、底塞和两根引线。内部电极与介质未展开，不据此判断真实极性。',
    parameters:{diameter:diameter(6,14,9),bodyHeight:field('筒体高度',9,20,14),leadLength:leads(6,16,10,['longpin','shortpin'])},
    build({diameter:d,bodyHeight:h,leadLength:l}){
      return [
        part('body','铝电解筒体','#2166AB',.16,tube('y',0,0,0,d,h)),
        part('vent','刻槽端盖',silver,.7,tube('y',0,h/2+.5,0,d-.5,1),box(0,h/2+.94,0,d-2,.56,.42)),
        part('seal','绝缘底塞',black,.02,tube('y',0,-h/2-.42,0,d-.35,.84)),
        metal('longpin','长引脚',tube('y',-d*.21,-h/2-.84-l/2,0,.64,l)),
        metal('shortpin','短引脚',tube('y',d*.21,-h/2-.84-(l-2)/2,0,.64,l-2))
      ];
    }
  },
  inductor:{
    name:'电感 · 磁芯与绕组',category:'无源器件',keywords:'扼流圈 线圈 绕线 磁环 inductor',
    description:'方形闭合磁芯，三段铜环表示绕组位置。它们不是连续接线，不可用于计算电感量。',
    parameters:{bodyWidth:field('磁芯宽度',12,24,17),bodyHeight:field('磁芯高度',12,22,16),bodyDepth:field('磁芯厚度',3,8,5)},
    build({bodyWidth:w,bodyHeight:h,bodyDepth:d}){
      const x=-w/2+1.75,step=(h-6)*.32;
      const turn=(i,y)=>part('turn'+i,'示意绕组 '+i,copper,.7,
        box(x,y,0,4.9,step-.6,d+1.4),box(x,y,0,3.5,step,d));
      return [
        part('body','开窗磁芯','#384352',.12,box(0,0,0,w,h,d),box(0,0,0,w-7,h-6,d+1)),
        turn(1,step),turn(2,0),turn(3,-step)
      ];
    }
  },
  ic:{
    name:'IC · 八引脚封装',category:'集成电路',keywords:'集成电路 芯片 双列 小外形 SOP IC',
    description:'两排对称端子和第一脚定位点。简化直引脚，没有模拟弯脚、焊点或实际信号分配。',
    parameters:{bodyWidth:field('塑封体宽度',4,9,5.5),leadPitch:pitch(1.25,2.54,1.5,pinIDs),leadLength:leads(1,3.5,2,pinIDs)},
    build({bodyWidth:w,leadPitch:p,leadLength:l}){
      const x=-w/2+.85,y=1.5*p;
      return [
        part('body','塑封外壳',black,.04,box(0,0,0,w,4*p,1.8),tube('z',x,y,.85,.8,.7)),
        part('dot','第一脚定位点','#D0D6DC',.12,tube('z',x,y,.7,.8,.4)),
        ...pinIDs.map((id,i)=>metal(id,'端子 '+(i+1),box((i<4?-1:1)*(w+l)/2,(i<4?1.5-i:i-5.5)*p,0,l,.65,.4)))
      ];
    }
  },
  pcb:{
    name:'PCB · 四孔电路板',category:'板级互连',keywords:'印制板 基板 焊盘 走线 PCB',
    description:'绿色基板、四个安装孔和两条表面走线。铜层厚度经过放大，不含布线规则或电气网络。',
    parameters:{width:field('板宽',28,48,40),height:field('板高',20,36,26),thickness:field('板厚',1.2,3,1.6),holeDiameter:hole(['body'])},
    build({width:w,height:h,thickness:d,holeDiameter:b}){
      const x=w/2-4,y=h/2-4;
      const bore=(i,j)=>tube('z',i*x,j*y,0,b,d+1);
      const lane=(id,a)=>[
        metal('pad'+id+'a','左焊盘 '+id,box(-w*.2,a,d/2+.25,3.5,3,.5),gold),
        metal('trace'+id,'表面铜箔 '+id,box(0,a,d/2+.25,w*.4-3.5,1.1,.5),copper),
        metal('pad'+id+'b','右焊盘 '+id,box(w*.2,a,d/2+.25,3.5,3,.5),gold)
      ];
      return [
        part('body','四孔板基材','#14835F',.02,box(0,0,0,w,h,d),bore(-1,-1),bore(-1,1),bore(1,-1),bore(1,1)),
        ...lane(1,h*.13),...lane(2,-h*.13)
      ];
    }
  },
  connector:{
    name:'连接器 · 四位排针',category:'板级互连',keywords:'针座 插针 排针 端子 header connector',
    description:'绝缘座内的四个方孔与长短端贯通插针。定位凸台用于示意朝向，并非厂商配合尺寸。',
    parameters:{leadPitch:pitch(2,4,2.54,pinIDs.slice(0,4)),leadLength:leads(4,13,7,pinIDs.slice(0,4)),bodyHeight:field('绝缘座高度',2.5,6,3)},
    build({leadPitch:p,leadLength:l,bodyHeight:h}){
      const centers=[-1.5,-.5,.5,1.5].map(k=>k*p);
      return [
        part('body','四孔绝缘座','#E5E0C8',.02,box(0,0,0,4*p,h,3.6),
          ...centers.map(x=>box(x,0,0,.7,h+1,.7))),
        part('key','定位凸台','#C58238',.04,box(-1.5*p,0,2.1,1.2,h,.6)),
        ...centers.map((x,i)=>metal(pinIDs[i],'贯通插针 '+(i+1),box(x,(l-3)/2,0,.7,h+3+l,.7),gold))
      ];
    }
  }
};

export function electronicsParts(template,parameters){
  if(!Object.hasOwn(designs,template))throw Error('未识别的电子元件模板');
  return designs[template].build(parameters);
}

// Record all affected solids independently of which part owns the dimension.
// Derive the list from these affine recipes to keep proposal scope in sync.
export const electronicsCatalog=Object.fromEntries(Object.entries(designs).map(([id,{build,...entry}])=>{
  const fields=Object.entries(entry.parameters);
  const defaults=Object.fromEntries(fields.map(([k,f])=>[k,f.default]));
  const parts=build(defaults);
  for(const [key,f] of fields){
    const changed=build({...defaults,[key]:f.max});
    f.linkedParts=parts.filter((p,i)=>JSON.stringify(p)!==JSON.stringify(changed[i])).map(p=>p.id);
  }
  return [id,entry];
}));
