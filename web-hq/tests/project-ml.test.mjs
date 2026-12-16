import test from 'node:test';
import assert from 'node:assert/strict';
import {attachedModel,attachModel} from '../src/ml-contract.mjs';
import {projectModel,attachedMetadata} from '../server/project-ml.mjs';
const id='d419b85e-a64e-4c31-9dc9-5f3ec31d7389',other='6f34b85e-a64e-4c31-9dc9-5f3ec31d7389';
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
test('one explicit attachment survives both JS and HTML source and can be detached',()=>{
 for(const kind of ['jsx','html']){
  const s=attachModel('hello',kind,id);assert.equal(attachedModel(s),id);assert.equal(attachedModel(attachModel(s,kind,other)),other);assert.equal(attachModel(s,kind,null),'hello');
  assert.equal(attachedModel(s+'\n'+attachModel('',kind,other)),null);
 }
});
test('model endpoint returns learned weights only, verifies scope and permission',async()=>{
 const dataset={version:4,trained:true,classes:[{id:'a',name:'Background noise',examples:Array(8).fill('features'),previews:['private image']},{id:'b',name:'Claps',examples:Array(8).fill('features')}],neural:{weights:['learned']}};
 const p={id:'project',class_id:'class-a',owner:'owner'},user={id:'owner',class_id:'class-a',role:'student'};
 let policy=null,visibility='private',rowOwner='owner',rowClass='class-a';
 const seen=[];const db={prepare(sql){return {bind(...args){seen.push({sql,args});return {async first(){
  if(sql.includes('studio_policy_history'))return policy;
  if(args[0]!==id||args[1]!==rowClass||!(args[2]===rowOwner||['shared','teacher'].includes(visibility)))return null;
  return {id,title:'Sound test',mode:'sound',dataset:JSON.stringify(dataset)};
 },async all(){return {results:[{id,title:'Sound test',mode:'sound'}]};}}}}}};
 const get=(source=attachModel('', 'jsx',id),qs='',action='draft')=>projectModel({req:{method:'GET'},url:new URL('https://test.invalid/'+qs),env:{STUDIO_ML_PREVIEW:'1'},user,db,p,source,action,fail,json:v=>v});
 const result=await get();assert.deepEqual(result.classes,[{id:'a',name:'Background noise'},{id:'b',name:'Claps'}]);assert.equal(result.neural.weights[0],'learned');assert.ok(!JSON.stringify(result).includes('private image'));assert.ok(!JSON.stringify(result).includes('features'));
 assert.deepEqual((await get(undefined,'?check=1')).id,id);
 assert.equal((await attachedMetadata(db,p,attachModel('','jsx',id))).classes[1],'Claps');
 await assert.rejects(get('no attachment'),{status:404});
 rowOwner='another student';await assert.rejects(get(),{status:404});
 visibility='shared';assert.equal((await get()).id,id);
 rowClass='other class';await assert.rejects(get(),{status:404});rowClass='class-a';
 policy={revision:1,settings:JSON.stringify({rules:{ml:{enabled:true,blocked:['microphone']}}})};
 await assert.rejects(get(undefined,'?check=1&microphone=1'),{status:403});
 await assert.rejects(get(),{status:403});
});
