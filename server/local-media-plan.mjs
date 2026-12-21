// Node-only verification for the shared pure portable media planner.
import {createHash} from 'node:crypto';
export {planPortableLocalMedia,localAudioSpans} from '../src/local-media-plan.mjs';
const MAX_BYTES=64*1024*1024;
const bad=message=>{throw Error('Offline portable plan: '+message)};
// The future staging executor must pass the exact private copied bytes before
// decoding *those same bytes*. This function never resolves names/paths/URLs.
export function verifyOfflineMediaBytes(pin,bytes){
 if(!pin||!(bytes instanceof Uint8Array)||!Number.isSafeInteger(pin.bytes)||pin.bytes<=0||pin.bytes>MAX_BYTES||
  bytes.byteLength!==pin.bytes||!(/^[a-f0-9]{64}$/).test(pin.sha256??'')||
  createHash('sha256').update(bytes).digest('hex')!==pin.sha256)bad('local media fingerprint mismatch');
 return true;
}

