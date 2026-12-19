// Release pins, not inputs supplied by the caller, network, or asset directory.
export const ORIGINAL_PRODUCTION_BANK_SHA256='6ac69a821a9208fe64548ffde335a5c46e3747edfd1d1f6a375f37761e1f9252';
export const PRODUCTION_VOICE_RELEASES=Object.freeze({
 'kokoro-zh-zm082-original':ORIGINAL_PRODUCTION_BANK_SHA256,
 'kokoro-zh-zm082-recovery-01':'cc11016c518a5338200e8a5d28062d84c37b6938023ea005f926f46fe3fb7dc4',
});
export function approvedVoiceRelease(sha256){
 return typeof sha256==='string'?(Object.entries(PRODUCTION_VOICE_RELEASES).find(([,pin])=>pin===sha256)?.[0]??null):null;
}
