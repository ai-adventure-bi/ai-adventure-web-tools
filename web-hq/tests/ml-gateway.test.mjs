import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createHandler} from '../api/index.mjs';
import {localDatabase} from '../scripts/db.mjs';
import {sessionDigest} from '../server/studio-session.mjs';
import {ML_DATASET_MAX_BYTES,requestBodyLimit} from '../server/request-limits.mjs';
import {ENGINE,weightShapes} from '../../ml-preview/neural-format.js';

test('Vercel gateway saves and reopens a trained model above the old 650 KB cap',async()=>{
 const db=localDatabase(),token='a'.repeat(64);
 try{
  db.raw.exec('CREATE TABLE IF NOT EXISTS ml_datasets(id TEXT PRIMARY KEY,owner_id TEXT,class_id TEXT,title TEXT,mode TEXT,dataset TEXT,created INTEGER,visibility TEXT); CREATE TABLE IF NOT EXISTS studio_policy_history(scope TEXT,revision INTEGER,settings TEXT)');
  await db.prepare("INSERT INTO users(id,username,name,password,role,permanent_id,vault_id) VALUES('t','t','Teacher','unused','admin','t','studio:t')").bind().run();
  await db.prepare("INSERT INTO classes(id,name,slug,teacher,created) VALUES('one','One','one','t',1)").bind().run();
  await db.prepare("INSERT INTO users(id,username,name,password,role,class_id,permanent_id,vault_id) VALUES('a','a','Student','unused','student','one','a','studio:a')").bind().run();
  await db.prepare("INSERT INTO sessions(token,user_id,expires) VALUES(?,'a',?)").bind(await sessionDigest(token),Date.now()+60000).run();
  const handler=createHandler({basePath:'/web-hq',environment:()=>({STUDIO_ML_PREVIEW:'1'}),database:()=>db});
  async function call(method,route,body,raw=false){
   let status,output;const response={writeHead(code){status=code;},set statusCode(code){status=code;},end(value){output=String(value);}};
   await handler({method,url:'/api/web-hq?route='+encodeURIComponent(route)+'&class=one',query:{route},headers:{host:'studio.test',origin:'https://studio.test',cookie:'studio_session='+token,'content-type':'application/json','x-studio-account':'a'},...(raw?{async *[Symbol.asyncIterator](){yield Buffer.from(JSON.stringify(body));}}:{body})},response);
   let data;try{data=JSON.parse(output);}catch{data=output;}return {status,data};
  }
  const dim=1280,n=3,vector=Buffer.alloc(dim*2).toString('base64'),preview='data:image/jpeg;base64,/9j/2Q==';
  const model={id:randomUUID(),title:'Large sound model',mode:'sound',version:4,engine:ENGINE.sound,dim,trained:true,classes:['Background noise','Clap','Whistle'].map(name=>({id:randomUUID(),name,examples:Array(40).fill(vector),previews:Array(40).fill(preview)})),neural:{engine:ENGINE.sound,dim,weights:weightShapes(dim,n).map(shape=>Buffer.alloc(4*shape.reduce((a,b)=>a*b)).toString('base64')),accuracy:1,confusion:[[8,0,0],[0,8,0],[0,0,8]],validationCount:24,history:[{epoch:1,loss:.3,accuracy:1,valLoss:.3,valAccuracy:1}]}};
  assert.ok(Buffer.byteLength(JSON.stringify(model))>650000);
  assert.ok(Buffer.byteLength(JSON.stringify(model))<ML_DATASET_MAX_BYTES);
  const route='api/studio/ml/datasets';
  assert.equal((await call('POST',route,model)).status,201);
  assert.equal((await call('POST',route,model,true)).status,201);
  assert.equal((await call('POST',route,{padding:'x'.repeat(ML_DATASET_MAX_BYTES)})).status,413);
  assert.equal((await call('POST',route,{padding:'x'.repeat(ML_DATASET_MAX_BYTES)},true)).status,413);
  const result=await call('GET',route+'/'+model.id);
  assert.equal(result.status,200);assert.deepEqual(result.data.neural.weights,model.neural.weights);assert.deepEqual(result.data.classes,model.classes);
  assert.ok((await call('GET',route)).data.datasets.some(d=>d.id===model.id));
 }finally{db.close();}
});
test('body cap is raised only for ML uploads and stays bounded',()=>{
 assert.equal(requestBodyLimit('/api/studio/ml/datasets','POST'),3900000);
 assert.equal(requestBodyLimit('/api/studio/ml/datasets/id','PATCH'),650000);
 assert.equal(requestBodyLimit('/api/login','POST'),650000);
 assert.equal(requestBodyLimit('/api/projects/id/media','POST'),4400000);
});
