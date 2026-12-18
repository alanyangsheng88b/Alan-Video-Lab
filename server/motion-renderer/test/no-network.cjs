// Optional audit preload for the offline CLI/batch (not the loopback HTTP tests).
// Not an OS network sandbox; inherited by Node subprocesses, not native executables.
const stop=()=>{throw Error('Network attempted during motion render');};
require('node:net').Socket.prototype.connect=stop;
require('node:dgram').Socket.prototype.send=stop;
for(const key of ['lookup','resolve','resolve4','resolve6'])require('node:dns')[key]=stop;
globalThis.fetch=stop;
require('node:module').syncBuiltinESMExports();
