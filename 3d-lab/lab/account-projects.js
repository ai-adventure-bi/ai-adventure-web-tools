import * as THREE from '../vendor/three.module.js';
import {mountSavedProjects,renderModelThumbnail} from '/studio-collections.js';
import {mountWorkshopPrintRoom} from './account-print-room.js';
import {readStoredProject} from './files.js';
import {unpackObjects} from './mesh.js';

const endpoint='/web-hq/api/studio/lab3d';
async function request(path,data){
 const response=await fetch(endpoint+path,{
  method:data?'POST':'GET',
  headers:data?{'content-type':'application/json'}:undefined,
  body:data?JSON.stringify(data):undefined,
  signal:AbortSignal.timeout(60000)
 });
 if(!response.ok){const error=await response.json().catch(()=>({}));throw Error(error.error||'Workshop account saves are unavailable.');}
 return response;
}

export async function mountAccountProjects({read,opened,beforeOpen,saved,download}){
 const start=document.getElementById('accountWorkshop');
 const panel=document.getElementById('accountProjects');
 const printButton=document.getElementById('finishProject');
 const projects=mountSavedProjects({panel,printButton,label:'models',
  async list(offset){
   const data=await (await request('?offset='+offset)).json();
   return {items:data.projects,nextOffset:data.nextOffset};
  },
  load:async id=>readStoredProject(await request('/'+encodeURIComponent(id))),
  preview:data=>renderModelThumbnail(THREE,unpackObjects(data)),
  open(data){
   const apply=beforeOpen();if(!apply)return false;
   apply(data);opened();
  },
  read(){const snapshot=read();return {...snapshot,fingerprint:snapshot.json};},
  async save(operation,snapshot){
   return (await request('',{id:operation.id,replace:operation.replace,title:operation.title,packed:await snapshot.pack()})).json();
  },
  print:async id=>(await request('/print',{id})).json(),
  onSaved:saved
 });
 start.onclick=projects.open;
 window.addEventListener('studio-project-reset',projects.reset);
 let staffMounted=false;
 async function syncAccess(){
  try{
   const mode=await (await request('?status=1')).json();
   if(!mode.enabled)return;
   const staff=mode.signedIn&&!mode.student;
   start.hidden=panel.hidden=printButton.hidden=staff;
   document.getElementById('teacherToggle').hidden=!staff;
   if(staff&&!staffMounted){staffMounted=true;await mountWorkshopPrintRoom({request,download});}
  }catch{document.getElementById('teacherToggle').hidden=true;}
 }
 document.getElementById('teacherToggle').hidden=true;
 window.addEventListener('studio-login',()=>void syncAccess());
 await syncAccess();
}
