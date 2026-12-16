import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {api,hashPassword} from '../server/app.mjs';
import {localDatabase} from '../scripts/db.mjs';
import {exportWorkshopSTL} from '../../3d-lab/lab/print-export.js';
import {validateLabProject,validateLabPrintProject} from '../../3d-lab/lab/api.mjs';
import {packObjects,unpackObjects} from '../../3d-lab/lab/mesh.js';
import * as THREE from '../../3d-lab/vendor/three.module.js';

test('Workshop account copies are private, validated and scoped by classroom', async t => {
  const DB = localDatabase();
  t.after(() => DB.close());
  const env = {DB,STUDIO_LAB_ACCOUNTS:'1',validateLabProject,validateLabPrintProject};
  const password = await hashPassword('demo-password');
  for (const [id,role,cid] of [['a','student','oak'],['b','student','pine'],['c','student','oak'],['staff','teacher',null],['other','teacher',null]]) {
    DB.raw.prepare('INSERT INTO users(id,username,name,password,role,class_id,permanent_id,vault_id) VALUES(?,?,?,?,?,?,?,?)')
      .run(id,id,id,password,role,cid,id,id);
  }
  for (const cid of ['oak','pine']) {
    DB.raw.prepare('INSERT INTO classes(id,name,slug,teacher,created) VALUES (?,?,?,?,1)').run(cid,cid,cid,cid==='oak'?'staff':'other');
  }
  const cookies = new Map();
  const call = (path,who,data,environment=env) => api(new Request('https://test/api'+path,{
    method:data ? 'POST' : 'GET',
    headers:{origin:'https://test','content-type':'application/json',cookie:cookies.get(who) ?? ''},
    body:data && JSON.stringify(data)
  }),environment);
  for (const who of ['a','b','c','staff','other']) {
    const login = await call('/login',null,{username:who,password:'demo-password'});
    cookies.set(who,login.headers.get('set-cookie').split(';')[0]);
  }
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2,3,4),new THREE.MeshStandardMaterial());
  mesh.position.set(12,2,3);
  mesh.name = 'Test shape';
  const project = packObjects([mesh]);
  t.after(() => {mesh.geometry.dispose(); mesh.material.dispose();});
  const input = {id:randomUUID(),title:'Workshop model',packed:gzipSync(JSON.stringify(project)).toString('base64'),owner_id:'b',class_id:'pine'};
  const path = '/studio/lab3d';
  assert.equal((await (await call(path+'?status=1',null,null,{DB})).json()).enabled,false);
  assert.equal((await call(path,null,input)).status,401);
  assert.equal((await call(path,'staff',input)).status,403);
  assert.equal((await call(path,'a',{...input,packed:'AAAA'})).status,400);
  assert.equal((await call(path,'a',input)).status,201);
  assert.equal((await call(path,'a',input)).status,201);
  assert.equal((await call(path,'a',{...input,title:'Changed'})).status,409);
  assert.deepEqual((await (await call(path,'a')).json()).projects,[{id:input.id,title:input.title,queued_at:null,printed_at:null}]);
  const response = await call(path+'/'+input.id,'a');
  assert.equal(response.headers.get('cache-control'),'no-store');
  assert.deepEqual(JSON.parse(gunzipSync(Buffer.from(await response.arrayBuffer()))),project);
  assert.equal((await call(path+'/'+input.id,'c')).status,404);
  assert.equal((await call(path+'/'+input.id,'b')).status,404);
  assert.equal((await call(path,'a',{...input,replace:true,title:'Updated in place'})).status,200);
  const queue = path+'/print-room?class=oak';
  const item = queue+'&id='+input.id+'&owner=a';
  assert.deepEqual((await (await call(queue,'staff')).json()).jobs,[]);
  assert.equal((await call(queue,'a')).status,403);
  assert.equal((await call(queue,'other')).status,404);
  assert.equal((await call(path+'/print','c',{id:input.id})).status,404);
  assert.equal((await call(item,'staff')).status,404);
  const floating = mesh.clone();
  floating.position.x += 100;
  const disconnected = {...input,id:randomUUID(),packed:gzipSync(JSON.stringify(packObjects([mesh,floating]))).toString('base64')};
  assert.equal((await call(path,'a',disconnected)).status,201);
  assert.equal((await call(path+'/print','a',{id:disconnected.id})).status,409);
  assert.equal((await (await call(path+'/print','a',{id:input.id})).json()).status,'waiting');
  assert.equal((await (await call(path+'/print','a',{id:input.id})).json()).status,'waiting');
  assert.equal((await call(path,'a',{...input,replace:true,title:'Do not change the queued model'})).status,409);
  const listings = (await (await call(queue,'staff')).json()).jobs;
  assert.equal(listings.length,1);
  assert.equal(listings[0].student_name,'a');
  const download = await call(item,'staff');
  const savedMesh = unpackObjects(JSON.parse(gunzipSync(Buffer.from(await download.arrayBuffer()))));
  const stl = exportWorkshopSTL(savedMesh);
  assert.equal(stl.getUint32(80,true),12);
  for (const object of savedMesh) { object.geometry.dispose(); object.material.dispose(); }
  assert.equal((await call(item,'other',{printed:true})).status,404);
  const room = path+'/print-room';
  assert.equal((await call(room,'a')).status,403);
  const {classes} = await (await call(room,'staff')).json();
  assert.deepEqual(classes.map(({id,submitted,waiting})=>({id,submitted,waiting})),[{id:'oak',submitted:1,waiting:1}]);
  assert.equal((await (await call(item,'staff',{printed:true})).json()).printed,true);
  const printedRoom = await (await call(room,'staff')).json();
  assert.equal(printedRoom.classes[0].waiting,0);
  assert.equal(printedRoom.classes[0].submitted,1);
  assert.equal((await (await call(path+'/print','a',{id:input.id})).json()).status,'printed');
  assert.equal((await (await call(item,'staff',{printed:false})).json()).printed,false);
  assert.equal((await call('/studio/policy/oak','staff',{revision:0,session:null,rules:{lab3d:{enabled:false,hidden:false,blocked:[]}}})).status,200);
  assert.equal((await call(path,'a',input)).status,403);
  assert.equal((await call(path+'/print','a',{id:input.id})).status,403);
  assert.equal((await call(path+'/'+input.id,'a')).status,403);
  assert.equal((await call(path,'b',input)).status,201);
  assert.equal((await call('/studio/policy/oak','staff',{revision:1,session:null,rules:{lab3d:{enabled:true,hidden:false,blocked:['save']}}})).status,200);
  assert.equal((await call(path,'a',input)).status,403);
  assert.equal((await call(path+'/'+input.id,'a')).status,403);
});
