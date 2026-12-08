import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {api,hashPassword} from '../server/app.mjs';
import {localDatabase} from '../scripts/db.mjs';
import {accountTripo} from '../../3d-lab/lab/account-tripo.mjs';

test('approved image generation uses one credit, blocks duplicates and requires teacher release', async t => {
  const DB = localDatabase();
  t.after(() => DB.close());
  const sent = [];
  let uploadFails = false, startFails = false;
  const labTripo = {
    async upload(image) { sent.push(image.data_url); if (uploadFails) throw Error(); return 'file_1'; },
    async start() { sent.push('started'); if (startFails) throw Error(); return 'task_1'; },
    async status() { return {status:'success'}; },
    asset() { return 'https://cdn.tripo3d.ai/demo.glb'; }
  };
  const env = {DB,STUDIO_LAB_ACCOUNTS:'1',labTripo};
  const password = await hashPassword('demo-password');
  const users = [['a','student','oak'],['b','student','pine'],['staff','teacher',null],['other','teacher',null]];
  for (const [id,role,cid] of users) {
    DB.raw.prepare('INSERT INTO users(id,username,name,password,role,class_id,permanent_id,vault_id) VALUES(?,?,?,?,?,?,?,?)')
      .run(id,id,id,password,role,cid,id,id);
  }
  DB.raw.prepare('INSERT INTO classes(id,name,slug,teacher,created) VALUES (?,?,?,?,1)').run('oak','Oak','oak','staff');
  DB.raw.prepare('INSERT INTO classes(id,name,slug,teacher,created) VALUES (?,?,?,?,1)').run('pine','Pine','pine','other');
  const cookies = new Map();
  const call = (path,who,data) => api(new Request('https://test/api'+path,{
    method:data ? 'POST' : 'GET',
    headers:{origin:'https://test','content-type':'application/json',cookie:cookies.get(who) ?? ''},
    body:data && JSON.stringify(data)
  }),env);
  for (const [who] of users) {
    const login = await call('/login',null,{username:who,password:'demo-password'});
    cookies.set(who,login.headers.get('set-cookie').split(';')[0]);
  }
  const base = '/studio/lab3d';
  const seed = status => {
    const id = randomUUID();
    DB.raw.prepare('INSERT INTO lab_image_reviews(id,owner_id,class_id,title,mime,data_url,status,created) VALUES (?,?,?,?,?,?,?,1)')
      .run(id,'a','oak','Image','image/png','data:image/png;base64,AAAA',status);
    return base+'/generation/'+id;
  };
  const credits = base+'/credits?class=oak';
  assert.equal((await call(credits,'other',{studentId:'a',remaining:1})).status,404);
  assert.equal((await call(credits,'a',{studentId:'a',remaining:1})).status,403);
  assert.equal((await call(credits,'staff',{studentId:'b',remaining:1})).status,404);
  assert.equal((await call(credits,'staff',{studentId:'a',remaining:1})).status,200);
  const path = seed('approved');
  const pending = seed('pending');
  assert.equal((await call(pending,'a',{confirm:true})).status,403);
  assert.equal((await call(path,'b',{confirm:true})).status,403);
  assert.equal((await call(path,'a',{})).status,400);
  await call('/studio/policy/oak','staff',{revision:0,rules:{},session:{open:false,expiresAt:null}});
  assert.equal((await call(path,'a',{confirm:true})).status,403);
  await call('/studio/policy/oak','staff',{revision:1,rules:{},session:{open:true,expiresAt:null}});
  uploadFails = true;
  assert.equal((await call(path,'a',{confirm:true})).status,502);
  assert.equal((await (await call(base+'/credits','a')).json()).remaining,1);
  uploadFails = false;
  const duplicate = await Promise.all([call(path,'a',{confirm:true}),call(path,'a',{confirm:true})]);
  assert.deepEqual(duplicate.map(response=>response.status).sort(),[200,202]);
  assert.equal((await call(seed('approved'),'a',{confirm:true})).status,409);
  assert.deepEqual(sent,['data:image/png;base64,AAAA','data:image/png;base64,AAAA','started']);
  assert.equal((await (await call(path,'a')).json()).state,'ready');
  assert.equal((await call(path+'/model','a')).status,404);
  assert.equal((await call(path+'/model?class=oak','other')).status,404);
  assert.equal((await call(path+'/model?class=oak','staff')).status,303);
  assert.equal((await call(path+'/release?class=oak','staff',{})).status,400);
  assert.equal((await call(path+'/release?class=oak','staff',{confirm:true})).status,200);
  assert.equal((await call(path+'/model','a')).headers.get('location'),'https://cdn.tripo3d.ai/demo.glb');
  assert.equal((await call(credits,'staff',{studentId:'a',remaining:1})).status,200);
  const uncertain = seed('approved');
  startFails = true;
  assert.equal((await call(uncertain,'a',{confirm:true})).status,502);
  assert.equal((await (await call(uncertain,'a',{confirm:true})).json()).state,'uncertain');
  assert.equal(sent.filter(x=>x==='started').length,2);
});

test('Tripo adapter uploads the reviewed bytes and uses the returned file token', async () => {
  const calls = [];
  const provider = accountTripo('test-key',async (url,options) => {
    calls.push({url,options});
    return Response.json({code:0,data:options.body instanceof FormData ? {file_token:'file_one'} : {task_id:'task_one'}});
  });
  const file = await provider.upload({mime:'image/png',data_url:'data:image/png;base64,AAEC'});
  assert.equal(calls[0].url,'https://openapi.tripo3d.ai/v3/files');
  assert.deepEqual([...new Uint8Array(await calls[0].options.body.get('file').arrayBuffer())],[0,1,2]);
  assert.equal(await provider.start(file),'task_one');
  assert.equal(JSON.parse(calls[1].options.body).input,'file_one');
  assert.equal(provider.asset({output:{model_url:'https://example.com/model.glb'}}),null);
});

test('Tripo upload errors identify the provider failure and exclude response text', async () => {
  const provider = accountTripo('test-key',async () => Response.json(
    {code:2001,message:'provider response with private details'},{status:401}));
  await assert.rejects(provider.upload({mime:'image/png',data_url:'data:image/png;base64,AAEC'}),
    {name:'TripoAccountError',message:'Tripo rejected the preview API key. (HTTP 401, code 2001)'});
});
