import {distanceKm,pointsFor} from '../../quake-quest/app/investigation-score.mjs';
import model from '../../quake-quest/app/seismic-model.json' with {type:'json'};

function validPoint(point){
 return Number.isFinite(point?.lat)&&Math.abs(point.lat)<=90&&Number.isFinite(point?.lon)&&Math.abs(point.lon)<=180;
}

export async function quakeProgress({req,env,user,db,json,fail,body,limit,requireStudentCapability}){
 if(!['GET','POST'].includes(req.method))fail(405,'Method not allowed.');
 if(!user){
  if(req.method==='GET')return json({account:null,score:0,solved:0});
  fail(401,'Sign in to save Quake Quest progress.');
 }
 await requireStudentCapability(db,user,'quake','ai',fail);
 const query=(sql,...args)=>db.prepare(sql).bind(...args);
 async function progress(earned=0){
  const totals=await query('SELECT COALESCE(SUM(points),0) AS score,COUNT(*) AS solved FROM quake_case_progress WHERE user_id=?',user.id).first();
  return json({account:user.id,score:Number(totals.score),solved:Number(totals.solved),earned});
 }
 if(req.method==='GET')return progress();
 const input=await body(req,2000);
 if(input?.account!==user.id)fail(409,'The signed-in account changed. Reload Quake Quest before saving.');
 const {caseId,guess,count}=input;
 if(typeof caseId!=='string'||!/^[a-z0-9_.:-]{1,120}$/i.test(caseId)||!validPoint(guess)||!Number.isInteger(count)||count<3||count>6)fail(400,'Submit a valid earthquake case and map pin.');
 if(await query('SELECT points FROM quake_case_progress WHERE user_id=? AND case_id=?',user.id,caseId).first())return progress();
 await limit(db,'quake-progress:'+user.id,24,60000);
 if(!env.QUAKE_BACKEND_URL||!env.QUAKE_PROXY_TOKEN)fail(503,'The earthquake service is unavailable.');
 const upstream=new URL('/api/quake-quest/investigation/reveal',env.QUAKE_BACKEND_URL);
 if(upstream.protocol!=='https:')fail(503,'The earthquake service needs HTTPS.');
 let answer;
 try{
  const response=await fetch(upstream,{method:'POST',redirect:'error',signal:AbortSignal.timeout(30000),
   headers:{'X-Quake-Proxy-Token':env.QUAKE_PROXY_TOKEN,Origin:upstream.origin,'Content-Type':'application/json'},
   body:JSON.stringify({case:caseId,count})});
  if(response.ok)answer=await response.json();
 }catch{}
 if(!validPoint(answer)||answer.id!==caseId||!Array.isArray(answer.arrivals)||answer.arrivals.length<3)fail(502,'This case could not be verified. Try saving again.');
 const points=pointsFor(distanceKm(guess,answer,model.earthDiameterKm));
 const result=await query('INSERT INTO quake_case_progress(user_id,case_id,points,created) VALUES(?,?,?,?) ON CONFLICT(user_id,case_id) DO NOTHING',
  user.id,caseId,points,Date.now()).run();
 return progress(result.meta.changes?points:0);
}
