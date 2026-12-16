import {ML_DATASET_MAX_BYTES} from './request-limits.mjs';
import {trainingIssue} from '../../ml-preview/training-rules.js';
import {requireStudentCapability} from './studio-policy.mjs';
import {validateMedia} from './media.mjs';
const identifier=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const dimensions={image:368,sound:57};
const engines={image:'mobilenet-v2-1.0-224-gap-v1',sound:'speech-commands-18w-fft-v1'};
const validBinary=(value,count)=>typeof value==='string'&&value.length===4*Math.ceil(count/3)&&/^[A-Za-z0-9+/]+={0,2}$/.test(value)&&Buffer.from(value,'base64').length===count&&Buffer.from(value,'base64').toString('base64')===value;
export const mlDatasetRoute=path=>path.match(/^\/api\/studio\/ml\/datasets(?:\/([a-f0-9-]+))?$/);
export function validateDataset(input,fail){
 const title=typeof input?.title==='string'&&input.title.trim(),modern=input?.version===4;
 const size=Object.hasOwn(dimensions,input?.mode)?(modern?input.dim*2:dimensions[input.mode]):0;
 if(modern&&(!Object.hasOwn(engines,input.mode)||input.engine!==engines[input.mode]||!Number.isInteger(input.dim)||input.dim<1||input.dim>2048||(input.mode==='image'&&input.dim!==1280)))fail(400,'Invalid neural engine.');
 if(!title||title.length>60||!size||![3,4].includes(input.version)||!identifier.test(input.id??'')||!Array.isArray(input.classes)||input.classes.length<2||input.classes.length>6)fail(400,'Invalid model name or format.');
 const ids=new Set();
 const classes=input.classes.map(c=>{
  if(!c||!identifier.test(c.id??'')||ids.has(c.id)||typeof c.name!=='string'||!c.name.trim()||c.name.length>40||!Array.isArray(c.examples)||c.examples.length>100||!Array.isArray(c.previews)||c.previews.length!==c.examples.length)fail(400,'Invalid dataset class.');
  ids.add(c.id);
  const examples=c.examples.map(encoded=>{
   if(typeof encoded!=='string'||encoded.length!==4*Math.ceil(size/3)||!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))fail(400,'Invalid feature encoding.');
   let raw;try{raw=atob(encoded);}catch{fail(400,'Invalid feature encoding.');}
   if(raw.length!==size||btoa(raw)!==encoded)fail(400,'Invalid feature dimensions.');
   return encoded;
  });
  const previews=c.previews.map(value=>{
   if(typeof value!=='string'||value.length>4200||!value.startsWith('data:image/jpeg;base64,'))fail(400,'Invalid sample preview.');
   try{validateMedia('sample.jpg',value);}catch{fail(400,'Invalid sample preview.');}
   return value;
  });
  return {id:c.id,name:c.name.trim(),examples,previews};
 });
 if(!classes.some(c=>c.examples.length))fail(400,'Collect at least one example before saving.');
 if(typeof input.trained!=='boolean'||(input.trained&&classes.some(c=>c.examples.length<5)))fail(400,'Invalid training state.');
 if(modern&&input.trained){const issue=trainingIssue(input.mode,classes);if(issue)fail(400,issue);}
 if(!modern)return {id:input.id,title,mode:input.mode,version:3,trained:input.trained,classes};
 let neural=null;
 if(input.trained){
  const m=input.neural,n=classes.length,counts=[input.dim*64,64,64*n,n];
  if(!m||m.engine!==input.engine||m.dim!==input.dim||!Array.isArray(m.weights)||m.weights.length!==4||!m.weights.every((w,i)=>validBinary(w,counts[i]*4)))fail(400,'Invalid neural weights.');
  for(const w of m.weights){const b=Buffer.from(w,'base64');for(let i=0;i<b.length;i+=4)if(!Number.isFinite(b.readFloatLE(i)))fail(400,'Invalid neural weights.');}
  if(!Number.isFinite(m.accuracy)||m.accuracy<0||m.accuracy>1||!Number.isInteger(m.validationCount)||m.validationCount<1||m.validationCount>600||!Array.isArray(m.confusion)||m.confusion.length!==n||m.confusion.some(r=>!Array.isArray(r)||r.length!==n||r.some(v=>!Number.isInteger(v)||v<0||v>600))||!Array.isArray(m.history)||!m.history.length||m.history.length>100)fail(400,'Invalid validation results.');
  const total=m.confusion.flat().reduce((a,b)=>a+b,0),correct=m.confusion.reduce((a,r,i)=>a+r[i],0);
  if(total!==m.validationCount||Math.abs(correct/total-m.accuracy)>1e-6)fail(400,'Invalid confusion matrix.');
  const history=m.history.map((h,i)=>{if(!h||h.epoch!==i+1||![h.loss,h.accuracy,h.valLoss,h.valAccuracy].every(Number.isFinite)||h.loss<0||h.valLoss<0||h.accuracy<0||h.accuracy>1||h.valAccuracy<0||h.valAccuracy>1)fail(400,'Invalid training history.');return {epoch:h.epoch,loss:h.loss,accuracy:h.accuracy,valLoss:h.valLoss,valAccuracy:h.valAccuracy};});
  neural={engine:m.engine,dim:m.dim,weights:m.weights,accuracy:m.accuracy,confusion:m.confusion,validationCount:m.validationCount,history};
 }else if(input.neural!==null)fail(400,'Untrained models must not contain weights.');
 return {id:input.id,title,mode:input.mode,version:4,engine:input.engine,dim:input.dim,trained:input.trained,classes,neural};
}
export async function studioMlDataset({req,url,match,env,user,db,json,fail,body,limit,manages}){
 if(env.STUDIO_ML_PREVIEW!=='1')fail(404,'Machine Learning Studio preview is unavailable.');
 if(!user)fail(401,'Sign in to Web HQ.');
 if(req.headers.get('X-Studio-Account')!==user.id)fail(409,'Your account changed. Reload the studio.');
 const student=user.role==='student';
 if(!student&&!['teacher','admin'].includes(user.role))fail(403,'Use a classroom account.');
 const requestedClass=url.searchParams.get('class');
 const classId=student?user.class_id:requestedClass;
 if(student&&requestedClass!==classId)fail(409,'Your classroom changed. Reload the studio.');
 if(!classId||(!student&&!await manages(classId)))fail(404,'Classroom unavailable.');
 if(student)await requireStudentCapability(db,user,'ml',req.method==='GET'?'preview':'save',fail);
 const query=(sql,...values)=>db.prepare(sql).bind(...values);
 const id=match[1],visible=student?"(owner_id=? OR visibility IN ('shared','teacher'))":"(owner_id=? OR visibility IN ('pending','shared','teacher'))";
 if(req.method==='GET'){
  const fields='id,title,mode,created,visibility,owner_id,(SELECT name FROM users WHERE users.id=ml_datasets.owner_id) AS owner_name';
  if(id){
   const row=await query('SELECT '+fields+',dataset FROM ml_datasets WHERE id=? AND class_id=? AND '+visible,id,classId,user.id).first();
   if(!row)fail(404,'Saved model not found.');
   const {dataset,...meta}=row;return json({...JSON.parse(dataset),...meta,mine:meta.owner_id===user.id});
  }
  const {results}=await query('SELECT '+fields+' FROM ml_datasets WHERE class_id=? AND '+visible+' ORDER BY CASE WHEN owner_id=? THEN 0 ELSE 1 END,created DESC,id DESC LIMIT 250',classId,user.id,user.id).all();
  return json({datasets:results.map(r=>({...r,mine:r.owner_id===user.id}))});
 }
 if(req.method==='DELETE'&&id){
  const result=await query('DELETE FROM ml_datasets WHERE id=? AND owner_id=? AND class_id=?',id,user.id,classId).run();
  if(!result.meta.changes)fail(404,'Saved model not found.');
  return json({ok:true});
 }
 if(req.method==='PATCH'&&id){
  const input=await body(req,1000);
  if(student)await requireStudentCapability(db,user,'ml','share',fail);
  const action=input?.action;
  let row;
  if(student&&['share','withdraw'].includes(action)){
   row=await query("UPDATE ml_datasets SET visibility=? WHERE id=? AND class_id=? AND owner_id=? AND visibility IN ("+(action==='share'?"'private'":"'pending','shared'")+") RETURNING visibility",action==='share'?'pending':'private',id,classId,user.id).first();
  }else if(!student&&['approve','reject','unshare'].includes(action)){
   row=await query("UPDATE ml_datasets SET visibility=? WHERE id=? AND class_id=? AND visibility IN ("+(action==='unshare'?"'shared'":"'pending'")+") RETURNING visibility",action==='approve'?'shared':'private',id,classId).first();
  }else fail(403,'That sharing action is unavailable.');
  if(!row)fail(409,'Sharing status has changed. Refresh the library.');
  return json(row);
 }
 if(req.method!=='POST'||id)fail(405,'Method not allowed.');
 await limit(db,'studio-ml:'+user.id,20,60000);
 const input=validateDataset(await body(req,ML_DATASET_MAX_BYTES),fail);
 const dataset=JSON.stringify({version:input.version,trained:input.trained,classes:input.classes,...(input.version===4?{engine:input.engine,dim:input.dim,neural:input.neural}:{})});
 await query('INSERT INTO ml_datasets(id,owner_id,class_id,title,mode,dataset,created,visibility) SELECT ?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM ml_datasets WHERE owner_id=? AND class_id=?)<50 ON CONFLICT(id) DO NOTHING',input.id,user.id,classId,input.title,input.mode,dataset,Date.now(),student?'private':'teacher',user.id,classId).run();
 const row=await query('SELECT id,title,mode,dataset,created,visibility FROM ml_datasets WHERE id=? AND owner_id=? AND class_id=?',input.id,user.id,classId).first();
 if(!row)fail(409,'Model limit reached. Delete an old model first.');
 if(row.title!==input.title||row.mode!==input.mode||row.dataset!==dataset)fail(409,'That save already exists with different data.');
 const {dataset:ignored,...meta}=row;return json(meta,201);
}
