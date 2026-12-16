import {attachedModel} from '../src/ml-contract.mjs';
import {requireStudentCapability} from './studio-policy.mjs';
import {trainingIssue} from '../../ml-preview/training-rules.js';
export async function projectModel({req,url,env,user,db,p,source,action,fail,json}){
 if(env.STUDIO_ML_PREVIEW!=='1')fail(404,'Machine Learning Studio integration is unavailable.');
 if(req.method!=='GET')fail(405,'Method not allowed.');
 const student=user.role==='student';
 if(student)await requireStudentCapability(db,user,'ml',url.searchParams.get('microphone')==='1'?'microphone':'preview',fail);
 const query=(sql,...args)=>db.prepare(sql).bind(...args);
 const scope="class_id=? AND (owner_id=? OR visibility IN ('shared','teacher'))";
 if(action==='list'){
  const {results}=await query("SELECT id,title,mode FROM ml_datasets WHERE "+scope+" AND dataset::jsonb->>'version'='4' AND dataset::jsonb->>'trained'='true' ORDER BY created DESC LIMIT 100",p.class_id,p.owner).all();
  return json({models:results});
 }
 const id=attachedModel(source);
 if(!id)fail(404,'Save a project with one attached model first.');
 const row=await query('SELECT id,title,mode,dataset FROM ml_datasets WHERE id=? AND '+scope,id,p.class_id,p.owner).first();
 if(!row)fail(404,'The attached model was deleted or is no longer shared.');
 const d=JSON.parse(row.dataset);
 if(d.version!==4||!d.trained||!d.neural||trainingIssue(row.mode,d.classes))fail(409,'Retrain this model in Machine Learning Studio before using it.');
 if(url.searchParams.get('microphone')==='1'&&row.mode!=='sound')fail(400,'This is not a sound model.');
 if(url.searchParams.get('check')==='1')return json({ok:true,id:row.id});
 // The parent receives only trained weights + labels, never samples or previews.
 return json({id:row.id,title:row.title,mode:row.mode,classes:d.classes.map(({id,name})=>({id,name})),neural:d.neural});
}
export async function attachedMetadata(db,project,source){
 const id=attachedModel(source);if(!id)return null;
 const row=await db.prepare("SELECT id,title,mode,dataset FROM ml_datasets WHERE id=? AND class_id=? AND (owner_id=? OR visibility IN ('shared','teacher'))").bind(id,project.class_id,project.owner).first();
 if(!row)return null;const d=JSON.parse(row.dataset);
 if(d.version!==4||!d.trained||trainingIssue(row.mode,d.classes))return null;
 return {id:row.id,title:row.title,mode:row.mode,classes:d.classes.map(c=>c.name)};
}
