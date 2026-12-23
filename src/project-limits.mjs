// Native browser direct export only. Do not reuse this for generated SceneIR,
// one-shot film generation, capture, local voice, or the portable offline renderer.
// A 120-second first slice bounds the existing in-memory muxer and full audio mix.
export const BROWSER_EXPORT_MAX_SECONDS=120;
export function canBrowserExportDuration(duration){
 return Number.isFinite(duration)&&duration>0&&duration<=BROWSER_EXPORT_MAX_SECONDS;
}
export function assertBrowserExportDuration(duration){
 if(!canBrowserExportDuration(duration))throw Error('请选择有效工程：浏览器直接导出时长须大于 0 且不超过 '+BROWSER_EXPORT_MAX_SECONDS+' 秒');
}
