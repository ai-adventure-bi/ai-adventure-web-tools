import test from 'node:test';
import assert from 'node:assert/strict';
import {api, hashPassword} from '../server/app.mjs';
import {studioSession} from '../server/studio-session.mjs';
import {localDatabase} from '../scripts/db.mjs';

test('classroom policy isolates classes and records the actor behind each revision', async t => {
  const DB = localDatabase();
  t.after(() => DB.close());
  const env = {DB, STUDIO_SHARED_SESSION: '1', STUDIO_BASE_PATH: '/web-hq'};
  const password = await hashPassword('test-password');
  const cookies = new Map();
  for (const [name, role, cid] of [
    ['alice','student','a'], ['ben','student','b'], ['cara','student','c'],
    ['first','teacher',null], ['second','teacher',null], ['other','teacher',null], ['admin','admin',null]
  ]) {
    DB.raw.prepare('INSERT INTO users(id,username,name,password,role,class_id,permanent_id,vault_id) VALUES(?,?,?,?,?,?,?,?)')
      .run(name,name,name,password,role,cid,name,name);
  }
  for (const [cid, teacher] of [['a','first'],['b','second'],['c','other']]) {
    DB.raw.prepare('INSERT INTO classes(id,name,slug,teacher,created) VALUES (?,?,?,?,1)').run(cid,cid,cid,teacher);
  }
  DB.raw.prepare("INSERT INTO class_teachers(class_id,user_id) VALUES ('a','second')").run();
  const call = (who,path,data) => api(new Request('https://test/api'+path, {
    method: data ? 'POST' : 'GET',
    headers: {origin:'https://test', 'content-type':'application/json', cookie:cookies.get(who) ?? ''},
    body: data && JSON.stringify(data)
  }), env);
  for (const name of ['alice','ben','cara','first','second','other','admin']) {
    const login = await call(null,'/login',{username:name,password:'test-password'});
    const cookie = login.headers.get('set-cookie');
    assert.match(cookie,/^adventure_session=.+; Path=\/;/);
    cookies.set(name,cookie.split(';')[0]);
  }
  assert.equal((await call('first','/classes',{name:'New class'})).status,403);
  assert.equal((await call('first','/classes/a',{name:'Changed'})).status,403);
  const classPath = '/studio/policy/a';
  const disabled = {revision:0,rules:{webhq:{enabled:false,hidden:false,blocked:[]}},session:null};
  assert.equal((await call('other',classPath,disabled)).status,404);
  assert.equal((await call('alice',classPath,disabled)).status,403);
  assert.equal((await call('first','/studio/policy',disabled)).status,404);
  assert.equal((await call('first',classPath,disabled)).status,200);
  assert.equal((await call('second',classPath,disabled)).status,409);
  assert.equal((await (await call('second',classPath)).json()).revision,1);
  assert.equal((await call('alice','/my-projects')).status,403);
  assert.equal((await call('alice','/studio/creations/webhq')).status,200);
  assert.equal((await call('alice','/projects',{classId:'b',title:'Blocked'})).status,403);
  assert.equal((await call('ben','/my-projects')).status,200);
  assert.equal((await call('cara','/my-projects')).status,200);

  const enabled={revision:1,rules:{webhq:{enabled:true,hidden:false,blocked:[]}},session:null};
  assert.equal((await call('second',classPath,enabled)).status,200);
  assert.equal((await call('alice','/my-projects')).status,200);
  assert.notEqual((await call('alice','/projects/handle/assist',{})).status,403);
  assert.equal(DB.raw.prepare('SELECT actor_id FROM studio_policy_history WHERE scope=? AND revision=?').get('class:a',2).actor_id,'second');
  const legacy={revision:2,rules:{webhq:{enabled:true,hidden:false,blocked:['ai']}},session:null};
  assert.equal((await call('second',classPath,legacy)).status,200);
  assert.equal((await call('alice','/my-projects')).status,403);
  assert.equal((await call('alice','/projects/handle/assist',{})).status,403);
  assert.equal((await call('ben','/my-projects')).status,200);
  assert.equal((await call('admin','/studio/policy',disabled)).status,404);
  assert.equal((await call('cara','/my-projects')).status,200);

  const crossToolRequest = new Request('https://test/topbot', {headers:{cookie:cookies.get('cara')}});
  assert.equal((await studioSession(crossToolRequest,DB)).user.id,'cara');
  const oldLogin = await api(new Request('https://test/api/login', {
    method:'POST', headers:{origin:'https://test','content-type':'application/json'},
    body:JSON.stringify({username:'ben',password:'test-password'})
  }), {DB});
  const legacyCookie = oldLogin.headers.get('set-cookie').split(';')[0];
  cookies.set('cara',cookies.get('cara')+'; '+legacyCookie);
  assert.equal((await call('cara','/logout',{})).status,200);
  assert.equal(await studioSession(new Request('https://test/web-hq',{headers:{cookie:legacyCookie}}),DB),null);
  assert.equal(await studioSession(crossToolRequest,DB),null);
});
