import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {api,hashPassword} from '../server/app.mjs';
import {localDatabase} from '../scripts/db.mjs';

test('image review uses classroom and ownership scope and binds decisions to immutable uploads', async t => {
  const DB = localDatabase();
  t.after(() => DB.close());
  const env = {DB,STUDIO_LAB_ACCOUNTS:'1'};
  const password = await hashPassword('demo-password');
  for (const [id,role,cid] of [['a','student','oak'],['b','student','pine'],['c','student','oak'],['staff','teacher',null],['other','teacher',null]]) {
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
  for (const who of ['a','b','c','staff','other']) {
    const login = await call('/login',null,{username:who,password:'demo-password'});
    cookies.set(who,login.headers.get('set-cookie').split(';')[0]);
  }
  const base = '/studio/lab3d/images';
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aN1cAAAAASUVORK5CYII=';
  const input = {id:randomUUID(),title:'Test image',dataUrl:'data:image/png;base64,'+png,owner_id:'b',class_id:'pine',status:'approved'};
  const image = base+'/'+input.id;
  assert.equal((await call(base,null,input)).status,401);
  assert.equal((await call(base,'a',{...input,dataUrl:'data:image/png;base64,AAAA'})).status,400);
  assert.deepEqual(await (await call(base,'a',input)).json(),{id:input.id,status:'pending'});
  assert.equal((await call(base,'a',input)).status,201);
  assert.equal((await call(base,'a',{...input,title:'Different'})).status,409);
  assert.equal((await (await call(base+'?class=pine','a')).json()).images.length,1);
  assert.equal((await (await call(base,'c')).json()).images.length,0);
  assert.equal((await call(base+'?class=oak','other')).status,404);
  assert.equal((await call(image+'/file','c')).status,404);
  assert.equal((await call(image+'/file?class=oak','other')).status,404);
  assert.equal((await call(image+'?class=oak','other',{status:'approved'})).status,404);
  assert.equal((await (await call(base+'?class=oak','staff')).json()).images[0].student_name,'a');
  const asset = await call(image+'/file?class=oak','staff');
  assert.equal(asset.headers.get('cache-control'),'no-store');
  assert.equal(Buffer.from(await asset.arrayBuffer()).toString('base64'),png);
  assert.equal((await call(image,'a',{status:'approved'})).status,405);
  assert.deepEqual(await (await call(image+'?class=oak','staff',{status:'approved'})).json(),{status:'approved'});
  assert.equal((await call(image+'?class=oak','staff',{status:'rejected'})).status,409);
  assert.equal((await (await call(base,'a')).json()).images[0].status,'approved');
  const replacement = {...input,id:randomUUID()};
  assert.equal((await call(base,'a',replacement)).status,201);
  assert.deepEqual(await (await call(base+'/'+replacement.id+'?class=oak','staff',{status:'rejected'})).json(),{status:'rejected'});
  assert.equal((await call('/studio/policy/oak','staff',{
    revision:0,session:null,rules:{lab3d:{enabled:true,hidden:false,blocked:['image']}}
  })).status,200);
  assert.equal((await call(base,'a',{...input,id:randomUUID()})).status,403);
  assert.equal((await call(base,'a')).status,200);
  assert.equal((await call(base,'b',{...input,id:randomUUID()})).status,201);
});
