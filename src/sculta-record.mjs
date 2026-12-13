import {compileScultaRequest} from './sculta-model.mjs';

const modes=['assembled','exploded','section','demo'];
const hash=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
export function checkScultaMode(mode,model){
 if(!modes.includes(mode))throw Error('请选择装配、爆炸、剖切或教学演示');
 if(mode==='exploded'&&model.parts.length<2)throw Error('单件模型无需爆炸，请选装配或剖切');
}

// This is the original generation record, not a claim about edited meshes.
// Preserve the source itself, but never execute imported source on project load.
export function validateScultaRecord(record){
 const fields=['template','parameters','engine','source','sourceSha256','assetSha256','mode'];
 if(!record||typeof record!=='object'||!fields.every(k=>Object.hasOwn(record,k))||
    Object.keys(record).length!==fields.length||!hash(record.sourceSha256)||!hash(record.assetSha256))
  throw Error('Sculta 来源记录无效');
 const {template,parameters,engine,source,sourceSha256,assetSha256,mode}=record;
 const canonical=compileScultaRequest({template,parameters});
 if(engine!==canonical.model.engine||source!==canonical.source||
    Object.keys(parameters).length!==Object.keys(canonical.model.parameters).length)
  throw Error('Sculta 参数、来源或版本不一致');
 checkScultaMode(mode,canonical.model);
 return {template,parameters:canonical.model.parameters,engine,source,sourceSha256,assetSha256,mode};
}
