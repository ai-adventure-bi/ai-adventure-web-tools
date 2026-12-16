import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {validateRecipe, DEFAULT} from '../../topbot/js/recipe-validation.js';
import legacyTopbot from '../../api/topbot-data.mjs';
import {api, hashPassword} from '../server/app.mjs';
import {localDatabase} from '../scripts/db.mjs';

test('TopBot account saves are private, reopenable, idempotent and scoped by classroom', async t => {
  const DB = localDatabase();
  t.after(() => DB.close());
  const env = {DB, STUDIO_TOPBOT_ACCOUNTS:'1', validateTopbotRecipe:validateRecipe};
  const password = await hashPassword('demo-password');
  for (const [id, role, cid] of [['a','student','oak'],['b','student','pine'],['c','student','oak'],['staff','teacher',null],['other','teacher',null]]) {
    DB.raw.prepare('INSERT INTO users(id,username,name,password,role,class_id,permanent_id,vault_id) VALUES(?,?,?,?,?,?,?,?)')
      .run(id,id,id,password,role,cid,id,id);
  }
  for (const cid of ['oak','pine']) {
    DB.raw.prepare('INSERT INTO classes(id,name,slug,teacher,created) VALUES (?,?,?,?,1)').run(cid,cid,cid,cid==='oak'?'staff':'other');
  }
  const cookies = new Map();
  const call = (path, who, data, environment = env) => api(new Request('https://test/api'+path, {
    method: data ? 'POST' : 'GET',
    headers: {origin:'https://test','content-type':'application/json',cookie:cookies.get(who) ?? ''},
    body: data && JSON.stringify(data)
  }), environment);
  const path = '/studio/topbot';
  for (const who of ['a','b','c','staff','other']) {
    const response = await call('/login',null,{username:who,password:'demo-password'});
    cookies.set(who,response.headers.get('set-cookie').split(';')[0]);
  }
  const input = {id:randomUUID(),title:'Moon Top',filament:'white',recipe:DEFAULT,owner_id:'b',class_id:'pine'};
  assert.equal((await (await call(path,null,null,{DB})).json()).enabled,false);
  assert.equal((await call(path,null,input)).status,401);
  assert.equal((await call(path,'staff',input)).status,403);
  assert.equal((await call(path,'a',{...input,recipe:{...DEFAULT,bodyDiameter:-500}})).status,400);
  assert.equal((await call(path,'a',input)).status,201);
  assert.equal((await call(path,'a',input)).status,201);
  assert.equal((await call(path,'a',{...input,title:'Different'})).status,409);
  const a = await (await call(path,'a')).json();
  assert.equal(a.designs.length,1);
  const detail = await (await call(path+'/'+input.id,'a')).json();
  assert.equal(detail.recipe.bodyDiameter,DEFAULT.bodyDiameter);
  assert.equal((await call(path+'/'+input.id,'b')).status,404);
  assert.equal((await call(path+'/'+input.id,'c')).status,404);
  assert.equal((await (await call(path,'b')).json()).designs.length,0);
  const queue = path+'/print-room?class=oak';
  const item = queue+'&id='+input.id+'&owner=a';
  assert.equal((await call(path,'a',{...input,replace:true,title:'Different'})).status,409);
  const thumbnail='data:image/jpeg;base64,/9j/2Q==';
  assert.equal((await call(path,'a',{...input,replace:true,thumbnail})).status,200);
  assert.equal((await (await call(path,'a')).json()).designs[0].thumbnail,thumbnail);
  const fork={...input,id:randomUUID(),title:'Second Top',thumbnail};
  assert.equal((await call(path,'a',fork)).status,201);
  assert.equal((await (await call(path+'/'+input.id,'a')).json()).title,input.title);
  assert.equal((await (await call(path+'/'+fork.id,'a')).json()).title,fork.title);
  const print = path+'/print';
  assert.equal((await (await call(queue,'staff')).json()).jobs.length,0);
  assert.equal((await call(print,'c',{id:input.id})).status,404);
  assert.equal((await call(print,null,{id:input.id})).status,401);
  assert.equal((await call(queue,'a')).status,403);
  assert.equal((await call(queue,'other')).status,404);
  assert.equal((await (await call(path+'/print-room','staff')).json()).classes.length,1);
  assert.equal((await call(item,'staff')).status,404);
  assert.equal((await (await call(print,'a',{id:input.id})).json()).status,'waiting');
  const first = (await (await call(queue,'staff')).json()).jobs[0];
  assert.equal(first.owner_id,'a');
  assert.equal(first.printed_at,null);
  assert.equal((await call(print,'a',{id:input.id})).status,200);
  const queued = (await (await call(queue,'staff')).json()).jobs;
  assert.equal((await call(path,'a',{...input,replace:true,title:input.title})).status,409);
  assert.equal(queued.length,1);
  assert.equal(queued[0].queued_at,first.queued_at);
  assert.equal((await call(item,'other')).status,404);
  assert.equal((await call(item,'other',{printed:true})).status,404);
  assert.equal((await (await call(item,'staff')).json()).recipe.bodyDiameter,DEFAULT.bodyDiameter);
  const room = path+'/print-room';
  assert.equal((await call(room,'a')).status,403);
  const {classes} = await (await call(room,'staff')).json();
  assert.deepEqual(classes.map(({id,submitted,waiting})=>({id,submitted,waiting})),[{id:'oak',submitted:1,waiting:1}]);
  assert.equal((await (await call(item,'staff',{printed:true})).json()).printed,true);
  const printedRoom = await (await call(room,'staff')).json();
  assert.equal(printedRoom.classes[0].waiting,0);
  assert.equal(printedRoom.classes[0].submitted,1);
  assert.equal((await (await call(print,'a',{id:input.id})).json()).status,'printed');
  assert.equal((await (await call(item,'staff',{printed:false})).json()).printed,false);
  assert.equal((await call('/studio/policy/oak','staff',{
    revision:0,session:null,rules:{topbot:{enabled:false,hidden:false,blocked:[]}}
  })).status,200);
  assert.equal((await call(path,'a',input)).status,403);
  assert.equal((await call(print,'a',{id:input.id})).status,403);
  assert.equal((await call(path+'/'+input.id,'a')).status,403);
  assert.equal((await call(path,'b',input)).status,201);
  assert.equal((await call('/studio/policy/oak','staff',{
    revision:1,session:null,rules:{topbot:{enabled:true,hidden:false,blocked:['save']}}
  })).status,200);
  assert.equal((await call(path,'a',input)).status,403);
  assert.equal((await call(path+'/'+input.id,'a')).status,403);
  assert.equal((await call('/studio/policy/oak','staff',{
    revision:2,session:null,rules:{topbot:{enabled:true,hidden:false,blocked:['print']}}
  })).status,200);
  assert.equal((await call(print,'a',{id:input.id})).status,403);
  assert.equal((await call(path,'a',{...input,id:randomUUID()})).status,403);
});

test('account mode closes code-based submission and retrieval before consulting the legacy database', async t => {
  const name = 'WEB_HQ_TOPBOT_ACCOUNTS';
  const old = process.env[name];
  process.env[name] = '1';
  t.after(() => { if (old === undefined) delete process.env[name]; else process.env[name] = old; });
  for (const action of ['submitTop','loadTop']) {
    const response = {writeHead(status){ this.statusCode = status; }, end(){}};
    await legacyTopbot({method:'POST',headers:{},body:{action}},response);
    assert.equal(response.statusCode,410);
  }
});
