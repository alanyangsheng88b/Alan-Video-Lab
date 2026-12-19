import {readFileSync} from 'node:fs';
import {readContract,validate} from './verify-product-governance.mjs';

const repo='alanyangsheng88b/Alan-Video-Lab';
const [prInput,sha,evidenceFile]=process.argv.slice(2);
const prNumber=Number(prInput);
const token=process.env.GH_TOKEN??process.env.GITHUB_TOKEN;
if(!Number.isSafeInteger(prNumber)||prNumber<1||!/^[0-9a-f]{40}$/.test(sha??'')||!token||!evidenceFile)
 throw Error('Usage (read only): GH_TOKEN=… node scripts/read-governance-release.mjs PR_NUMBER SHA DETACHED_EVIDENCE_JSON');

async function gh(path){
 const response=await fetch('https://api.github.com/repos/'+repo+path,{
   headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},
   signal:AbortSignal.timeout(15000),redirect:'error'
 });
 if(!response.ok)throw Error('GitHub had no verifiable answer: '+response.status+' '+path);
 return response.json();
}
const c=readContract();
const assessment=JSON.parse(readFileSync(evidenceFile,'utf8'));
if(assessment.candidateSha!==sha||assessment.prNumber!==prNumber)throw Error('detached evidence references a different candidate');
for(const row of c.matrix.tests) {
 const receipt=assessment.tests?.[row.id];
 if(receipt) {row.status=receipt.status;row.evidence=receipt.evidence;}
}
for(const row of c.matrix.releaseGates) {
 const receipt=assessment.gates?.[row.id];
 if(receipt) {row.status=receipt.status;row.evidence=receipt.evidence;}
}
const [pr,checkResults,reviewResults]=await Promise.all([
 gh('/pulls/'+prNumber),
 gh('/commits/'+sha+'/check-runs?filter=latest&per_page=100'),
 gh('/pulls/'+prNumber+'/reviews?per_page=100')
]);
if(pr.state!=='open'||pr.head?.sha!==sha||pr.head?.repo?.full_name!==repo)throw Error('release cannot proceed: live PR points at a different head or repository');
const checkNames=c.matrix.releaseGates.find(x=>x.id==='G-05').requiredCheckNames;
const allChecks=checkResults.check_runs??[];
// Required jobs are from the same repository's GitHub Actions app, at the literal head,
// not an older candidate, another app, synthetic merge commit, neutral or skipped job.
const requiredChecks=checkNames.every(name=>{
 const matched=allChecks.filter(x=>x.app?.slug==='github-actions'&&x.head_sha===sha&&
  (x.name===name||x.name===name.split(' / ').at(-1))&&
  x.details_url?.startsWith('https://github.com/'+repo+'/actions/'));
 return matched.length>0&&matched.every(x=>x.status==='completed'&&x.conclusion==='success');
});
const ownerReviews=reviewResults.filter(x=>x.user?.login==='alanyangsheng88b'&&x.state!=='COMMENTED');
const review=ownerReviews.sort((a,b)=>a.id-b.id).at(-1);
const alanReview=review?.state==='APPROVED'&&review.commit_id===sha&&
  review.body?.split(/\r?\n/).some(line=>line.trim()==='APPROVE_RELEASE '+sha);
const result=validate(c,{release:true,sha,githubVerdict:{sha,requiredChecks,alanReview}});
console.log('Read-only at '+sha+': required Actions '+(requiredChecks?'verified':'blocked')+', Alan release review '+(alanReview?'verified':'blocked'));
if(result.errors.length){console.error(result.errors.join('\n'));process.exitCode=1;}
else console.log('Evidence preflight passed; no merge, deployment or publication was performed.');
