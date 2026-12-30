// Attended local integration: existing authorized fixture + ephemeral local test cert/key.
// No production secrets, no remote access, no task dispatch. Fresh temporary DB only.
import https from "node:https";
import {randomBytes,createHash} from "node:crypto";
import {readFileSync,mkdtempSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {startIsolatedPreview} from "./support/fixed-preview-https.mjs";
if(process.argv.length!==5)throw Error("Use local known fixture, ephemeral test key and certificate");
const [fixturePath,keyPath,certPath]=process.argv.slice(2);
const source=readFileSync(fixturePath),key=readFileSync(keyPath),cert=readFileSync(certPath);
const credentials=()=>Object.fromEntries(["requester","publisher","consumer"].map(role=>[role,randomBytes(32).toString("hex")]));
const hash=b=>createHash("sha256").update(b).digest("hex");
function request(port,method,path,token,payload=null,type="audio/wav",trust=true){
  return new Promise((resolve,reject)=>{
    const headers={};if(token)headers.authorization="Bearer "+token;
    if(payload!==null){headers["content-type"]=type;headers["content-length"]=String(payload.length)}
    const req=https.request({hostname:"127.0.0.1",port,method,path,headers,ca:trust?cert:undefined,rejectUnauthorized:true,agent:false},res=>{
      const authorized=res.socket.authorized,chunks=[];
      res.on("data",c=>chunks.push(c));res.on("end",()=>resolve({status:res.statusCode,sha:res.headers["x-artifact-sha256"],body:Buffer.concat(chunks),authorized}));res.on("error",reject)
    });
    req.setTimeout(8000,()=>req.destroy(Error("TIMEOUT")));req.on("error",reject);req.end(payload??undefined);
  })
}
const dir=mkdtempSync(join(tmpdir(),"alan-isolated-preview-")),dbPath=join(dir,"receipt.sqlite");
let db=new DatabaseSync(dbPath),tokens=credentials(),svc=await startIsolatedPreview({key,cert,credentials:tokens,db});
const start=performance.now();
try{
  let tlsRejection=null;try{await request(svc.port,"GET","/artifact",tokens.consumer,null,"audio/wav",false)}catch(error){tlsRejection=error.code}assert(["DEPTH_ZERO_SELF_SIGNED_CERT","SELF_SIGNED_CERT_IN_CHAIN","UNABLE_TO_VERIFY_LEAF_SIGNATURE"].includes(tlsRejection));const untrusted=true;
  const denied=await request(svc.port,"POST","/preview",tokens.consumer);assert.equal(denied.status,403);
  const invalidSource=Buffer.from(source);invalidSource[100]^=1;
  const badInput=await request(svc.port,"POST","/preview",tokens.requester,invalidSource);assert.equal(badInput.status,422);
  const preview=await request(svc.port,"POST","/preview",tokens.requester,source);
  assert.equal(preview.status,200);assert(preview.authorized);
  assert.equal(preview.body.length,576044);assert.equal(preview.sha,hash(preview.body));
  assert.equal(preview.body.subarray(44).compare(source.subarray(44+24000*4,44+168000*4)),0);
  const bad=Buffer.from(preview.body);bad[100]^=1;
  const rejected=await request(svc.port,"POST","/artifact",tokens.publisher,bad);
  assert.equal(rejected.status,422);
  const upload=await Promise.all([1,2].map(()=>request(svc.port,"POST","/artifact",tokens.publisher,preview.body)));
  assert.deepEqual(upload.map(x=>x.status).sort(),[201,409]);
  const download=await request(svc.port,"GET","/artifact",tokens.consumer);
  assert.equal(download.status,200);assert(download.authorized);assert.equal(download.body.compare(preview.body),0);
  const receipt=Buffer.from(hash(download.body));
  // Deliberate corruption in this test-only DB, never a production asset.
  const badStored=Buffer.from(download.body);badStored[101]^=1;
  db.prepare("UPDATE fixed_artifact SET payload=? WHERE id=1 AND accepted=0").run(badStored);
  const badStoredRead=await request(svc.port,"GET","/artifact",tokens.consumer);assert.equal(badStoredRead.status,500);
  const badStoredReceipt=await request(svc.port,"POST","/receipt",tokens.consumer,receipt,"text/plain");assert.equal(badStoredReceipt.status,500);
  assert.equal(db.prepare("SELECT accepted FROM fixed_artifact WHERE id=1").get().accepted,0);
  const staleBlobCas=db.prepare("UPDATE fixed_artifact SET accepted=1 WHERE id=1 AND accepted=0 AND digest=? AND bytes=? AND payload=?").run(preview.sha,preview.body.length,download.body);assert.equal(staleBlobCas.changes,0);
  db.prepare("UPDATE fixed_artifact SET payload=? WHERE id=1 AND accepted=0").run(download.body);
  const receipts=await Promise.all([1,2].map(()=>request(svc.port,"POST","/receipt",tokens.consumer,receipt,"text/plain")));
  assert.deepEqual(receipts.map(x=>x.status).sort(),[200,409]);
  svc.revoke("publisher");
  const revoked=await request(svc.port,"POST","/artifact",tokens.publisher);assert.equal(revoked.status,401);
  const unknown=await request(svc.port,"POST","/not-a-fixed-route",tokens.requester);assert.equal(unknown.status,404);
  await svc.close();svc=null;db.close();db=null;
  db=new DatabaseSync(dbPath);tokens=credentials();svc=await startIsolatedPreview({key,cert,credentials:tokens,db});
  const recovered=await request(svc.port,"GET","/artifact",tokens.consumer);
  assert.equal(recovered.status,200);assert.equal(hash(recovered.body),preview.sha);
  const replay=await request(svc.port,"POST","/receipt",tokens.consumer,Buffer.from(preview.sha),"text/plain");assert.equal(replay.status,409);
  db.close();db=null;const storageFailure=await request(svc.port,"GET","/artifact",tokens.consumer);assert.equal(storageFailure.status,500);
  console.log(JSON.stringify({tlsRejection,corruptStoredDownload:badStoredRead.status,corruptStoredReceipt:badStoredReceipt.status,staleBlobCasChanges:staleBlobCas.changes,sourceMismatch:badInput.status,storageFailure:storageFailure.status,tlsVerified:preview.authorized,untrustedCertificateRejected:untrusted,roleDenied:denied.status,previewStatus:preview.status,artifactBytes:preview.body.length,sha256:preview.sha,independentPcmMatch:true,corruptArtifactRejected:rejected.status,parallelUploads:upload.map(x=>x.status).sort(),downloadStatus:download.status,parallelReceipts:receipts.map(x=>x.status).sort(),revokedPublisher:revoked.status,unknownRoute:unknown.status,reopenedStoreDownload:recovered.status,reopenedStoreReplay:replay.status,realLoopbackHttps:true,elapsedMs:performance.now()-start,formalRegistryTouched:false,realCrossNode:false},null,2))
}finally{if(svc)await svc.close();if(db)db.close()}
