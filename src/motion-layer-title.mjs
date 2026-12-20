// Update only a layer title. Keep the source immutable and use the editor's
// existing SceneIR validator and history for the actual commit.
export const isMotionTextLayer = layer => ['text','subtitle','type','ui','science','cinema'].includes(layer?.kind);

export function withMotionLayerTitle(source, layerId, title) {
 const layers=source?.motion?.layers;
 const at=layers?.findIndex(layer=>layer.id===layerId)??-1;
 if(at<0)throw Error('图层已变化，请重新选择。');
 if(typeof title!=='string'||title.length>100)throw Error('请输入不超过 100 字的文字。');
 if(layers[at].title===title)return source;
 const updated=layers.slice();
 updated[at]={...layers[at],title};
 return {...source,motion:{...source.motion,layers:updated}};
}

