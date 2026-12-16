import test from 'node:test';
import assert from 'node:assert/strict';
import {studioQuake} from '../server/studio-quake.mjs';

test('Quake Quest uses the linked key server-side and binds its cookie to one login',async t=>{
 const env={QUAKE_PROXY_TOKEN:'proxy-secret',QUAKE_BACKEND_URL:'https://quake.test',SUPABASE_URL:'https://vault.test',SUPABASE_SECRET_KEY:'vault-secret'};
 const user={id:'student',role:'student',key_saved:1,vault_id:'vault-id'};
 const calls=[];
 t.mock.method(globalThis,'fetch',async (url,options)=>{
  calls.push({url:String(url),options});
  if(String(url).includes('vault.test'))return Response.json('stored-key');
  if(String(url).endsWith('/connect'))return Response.json({connected:true},{headers:{'set-cookie':'qq_otto=backend-token; HttpOnly'}});
  return Response.json({connected:true});
 });
 const json=(value,status=200,headers={})=>Response.json(value,{status,headers});
 const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
 const request=(action,hash,cookie='')=>studioQuake({
  req:new Request('https://studio.test/',{method:action==='status'?'GET':'POST',headers:{cookie}}),
  url:new URL('https://studio.test/'),action,env,session:hash?{user,hash}:null,
  json,fail,body:async()=>({key:'untrusted-key'}),limit:async()=>{},requireStudentCapability:async()=>{}
 });
 assert.deepEqual(await (await request('status',null)).json(),{connected:false});
 await assert.rejects(request('connect',null),{status:401});
 assert.equal(calls.length,0);
 const connected=await request('connect','session-a');
 const cookie=connected.headers.get('set-cookie').split(';')[0];
 assert.ok(!cookie.includes('stored-key'));
 assert.equal(JSON.parse(calls[1].options.body).key,'stored-key');
 assert.equal((await (await request('status','session-a',cookie)).json()).connected,true);
 assert.equal(calls[2].options.headers.Cookie,'qq_otto=backend-token');
 assert.deepEqual(await (await request('status','session-b',cookie)).json(),{connected:false});
 await assert.rejects(request('start','session-b',cookie),{status:401});
 assert.equal(calls.length,3);
});
