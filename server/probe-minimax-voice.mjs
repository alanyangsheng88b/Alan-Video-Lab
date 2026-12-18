// Only a redacted result is printed. No registration, text, upload, or T2A.
import {probeExistingVoice} from './minimax-voice.mjs';
const summary=await probeExistingVoice();
console.log(JSON.stringify(summary));
if(!summary.listed)process.exitCode=2;
