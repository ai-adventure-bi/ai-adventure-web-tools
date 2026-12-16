import {mountSavedProjects,openStaffWindow} from '/studio-collections.js';
import {mountAccountPrintRoom} from './account-print-room.js';
const endpoint='/web-hq/api/studio/topbot';
async function request(path='',data){
 const response=await fetch(endpoint+path,{
  method:data?'POST':'GET',
  headers:data?{'Content-Type':'application/json'}:undefined,
  body:data?JSON.stringify(data):undefined
 });
 const result=await response.json().catch(()=>({}));
 if(!response.ok)throw Error(result.error||'Account saves are unavailable.');
 return result;
}

export async function mountAccountSaves({readDesign,openDesign,downloadPrintJob,previewDesign}){
 const panel=document.getElementById('topbotAccountSaves');
 const printButton=document.getElementById('topbotSendPrint');
 const room=document.getElementById('topbotAccountPrintRoom');
 const openRoom=document.createElement('button');openRoom.type='button';openRoom.textContent='Classroom Print Room';openRoom.hidden=true;
 panel.after(openRoom);
 openRoom.onclick=()=>openStaffWindow(room,'TopBot Print Room');
 mountSavedProjects({panel,printButton,label:'tops',
  async list(offset){const data=await request('?offset='+offset);return {items:data.designs,nextOffset:data.nextOffset};},
  load:id=>request('/'+encodeURIComponent(id)),
  preview:previewDesign,open:openDesign,
  read(){const design=readDesign();return {design,fingerprint:JSON.stringify([design.recipe,design.filament])};},
  save:(operation,snapshot)=>request('',{id:operation.id,replace:operation.replace,title:operation.title,...snapshot.design}),
  print:id=>request('/print',{id})
 });
 let staffMounted=false;
 async function syncAccess(){
  try{
   const mode=await request('?status=1');
   if(!mode.enabled)return;
   for(const item of document.querySelectorAll('[data-legacy-topbot-save]'))item.classList.add('hidden');
   const legacy=document.getElementById('openPrintRoom');
   if(legacy)legacy.hidden=true;
   panel.hidden=printButton.hidden=mode.staff;
   openRoom.hidden=!mode.staff;
   const summary=document.querySelector('#topSavePanel summary');
   summary.querySelector('strong').textContent=mode.staff?'Classroom printing':'My spinning tops';
   summary.querySelector('small').textContent=mode.staff?'Manage requests by classroom':'Open or save a design';
   if(mode.staff&&!staffMounted){
    staffMounted=true;
    await mountAccountPrintRoom({panel:room,request,download:downloadPrintJob});
   }
  }catch{/* Manual design remains available. */}
 }
 window.addEventListener('studio-login',()=>void syncAccess());
 await syncAccess();
}
