// Isolated loopback-only HTTPS integration adapter for one immutable Video Lab fixture.
// Not a task authority, queue, remote worker, process runner or deployment entry point.
import https from "node:https";
import {createHash,timingSafeEqual} from "node:crypto";
import {renderFixedPublicPreview,PREVIEW_SPEC} from "../../src/fixed-public-preview.mjs";
const OUT_BYTES=576044, OUT_SHA="dc2aed872611c8423d0a4f05a9f71cc33c68f66b2f07243de619ea22113106d5";
const ROLES=["requester","publisher","consumer"];
const digest=b=>createHash("sha256").update(b).digest("hex");
const validArtifact=b=>b.length===OUT_BYTES&&digest(b)===OUT_SHA;
class InputError extends Error {}
const json=(res,status,value)=>{const b=Buffer.from(JSON.stringify(value));res.writeHead(status,{"content-type":"application/json","content-length":b.length,connection:"close"});res.end(b)};
const bytes=(res,b,sha)=>{res.writeHead(200,{"content-type":"audio/wav","content-length":b.length,"x-artifact-sha256":sha,connection:"close"});res.end(b)};
async function body(req,expected,type){
  if(req.headers["content-type"]!==type||req.headers["content-length"]!==String(expected)||req.headers["transfer-encoding"])throw new InputError("INVALID_BODY");
  let n=0,chunks=[];
  for await(const chunk of req){n+=chunk.length;if(n>expected){req.destroy();throw new InputError("INVALID_BODY")}chunks.push(chunk)}
  if(n!==expected)throw new InputError("INVALID_BODY");
  return Buffer.concat(chunks,n);
}
// Tokens supplied only by the attended local test; never persisted or sent to a third party.
export async function startIsolatedPreview({key,cert,credentials,db}){
  const enabled=new Map();
  for(const role of ROLES){
    const secret=credentials[role];
    if(typeof secret!=="string"||!/^[0-9a-f]{64}$/.test(secret)||[...enabled.values()].some(x=>x.toString("hex")===secret))throw Error("INVALID_TEST_IDENTITY");
    enabled.set(role,Buffer.from(secret,"hex"));
  }
  db.exec("CREATE TABLE IF NOT EXISTS fixed_artifact(id INTEGER PRIMARY KEY CHECK(id=1), digest TEXT NOT NULL, bytes INTEGER NOT NULL, payload BLOB NOT NULL, accepted INTEGER NOT NULL CHECK(accepted IN(0,1)))");
  const insert=db.prepare("INSERT INTO fixed_artifact(id,digest,bytes,payload,accepted) VALUES(1,?,?,?,0) ON CONFLICT(id) DO NOTHING");
  const read=db.prepare("SELECT digest,bytes,payload,accepted FROM fixed_artifact WHERE id=1");
  const accept=db.prepare("UPDATE fixed_artifact SET accepted=1 WHERE id=1 AND accepted=0 AND digest=? AND bytes=? AND payload=?");
  function identity(req){
    const header=req.headers.authorization;
    if(typeof header!=="string"||!/^Bearer [0-9a-f]{64}$/.test(header))return null;
    const token=Buffer.from(header.slice(7),"hex");
    for(const [role,secret] of enabled)if(timingSafeEqual(token,secret))return role;
    return null;
  }
  const server=https.createServer({key,cert,minVersion:"TLSv1.2",requestTimeout:5000,headersTimeout:5000},async(req,res)=>{
    try{
      const role=identity(req);
      if(!role)return json(res,401,{error:"UNAUTHORIZED"});
      const route=req.method+" "+req.url;
      const expectedRole={"POST /preview":"requester","POST /artifact":"publisher","GET /artifact":"consumer","POST /receipt":"consumer"}[route];
      if(!expectedRole)return json(res,404,{error:"FIXED_ROUTE_ONLY"});
      if(role!==expectedRole)return json(res,403,{error:"SCOPE_DENIED"});
      if(route==="POST /preview"){
        const input=await body(req,PREVIEW_SPEC.sourceBytes,"audio/wav");
        if(digest(input)!==PREVIEW_SPEC.sourceSha256)return json(res,422,{error:"SOURCE_MISMATCH"});
        if(!enabled.has(role))return json(res,401,{error:"REVOKED"});
        const result=await renderFixedPublicPreview(new Blob([input]));
        if(!enabled.has(role))return json(res,401,{error:"REVOKED"});
        const output=Buffer.from(result.bytes);
        if(!validArtifact(output)||result.receipt.sha256!==OUT_SHA)return json(res,500,{error:"RENDERED_ARTIFACT_MISMATCH"});
        return bytes(res,output,OUT_SHA);
      }
      if(route==="POST /artifact"){
        const payload=await body(req,OUT_BYTES,"audio/wav");
        if(!validArtifact(payload))return json(res,422,{error:"ARTIFACT_MISMATCH"});
        if(!enabled.has(role))return json(res,401,{error:"REVOKED"});
        const result=insert.run(OUT_SHA,payload.length,payload);
        return json(res,result.changes===1?201:409,{stored:result.changes===1,sha256:OUT_SHA});
      }
      if(route==="GET /artifact"){
        const row=read.get();
        if(!row)return json(res,404,{error:"ARTIFACT_NOT_PRESENT"});
        const b=Buffer.from(row.payload);
        if(row.digest!==OUT_SHA||row.bytes!==OUT_BYTES||!validArtifact(b))return json(res,500,{error:"STORED_ARTIFACT_MISMATCH"});
        return bytes(res,b,OUT_SHA);
      }
      const claimed=await body(req,64,"text/plain");
      if(!claimed.equals(Buffer.from(OUT_SHA,"ascii")))return json(res,422,{error:"ARTIFACT_MISMATCH"});
      if(!enabled.has(role))return json(res,401,{error:"REVOKED"});
      const row=read.get();
      if(!row)return json(res,409,{error:"ARTIFACT_NOT_PRESENT"});
      if(row.digest!==OUT_SHA||row.bytes!==OUT_BYTES||!validArtifact(Buffer.from(row.payload)))return json(res,500,{error:"STORED_ARTIFACT_MISMATCH"});
      const result=accept.run(OUT_SHA,OUT_BYTES,Buffer.from(row.payload));
      return json(res,result.changes===1?200:409,{accepted:result.changes===1,sha256:OUT_SHA});
    }catch(error){
      if(!res.headersSent&&!res.destroyed)json(res,error instanceof InputError?422:500,{error:error instanceof InputError?"FIXED_DATA_REJECTED":"INTERNAL_FAILURE"});
      else if(!res.destroyed)res.destroy();
    }
  });
  await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve)});
  return Object.freeze({port:server.address().port,revoke(role){enabled.delete(role)},close(){return new Promise((resolve,reject)=>server.close(err=>err?reject(err):resolve()))}});
}
