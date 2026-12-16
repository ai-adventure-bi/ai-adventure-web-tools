import {mountSavedProjects} from '/studio-collections.js';
import {mountPrintRoom} from '/studio-print-room.js';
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

export async function mountAccountSaves({readDesign,openDesign,exportPrintJob,previewPrintJob,previewDesign}){
 const panel=document.getElementById('topbotAccountSaves');
 const printButton=document.getElementById('topbotSendPrint');
 const openRoom=document.getElementById('topbotPrintEntry');
 const savePanel=document.getElementById('topSavePanel');
 mountPrintRoom({entry:openRoom,tool:'TopBot',noun:'Tops',request,load:request,
  preview:previewPrintJob,exportSTL:exportPrintJob,filament:true});
 const projects=mountSavedProjects({panel,printButton,label:'tops',
  async list(offset){const data=await request('?offset='+offset);return {items:data.designs,nextOffset:data.nextOffset};},
  load:id=>request('/'+encodeURIComponent(id)),
  preview:previewDesign,open:openDesign,
  read(){const design=readDesign();return {design,fingerprint:JSON.stringify([design.recipe,design.filament])};},
  save:(operation,snapshot)=>request('',{id:operation.id,replace:operation.replace,title:operation.title,...snapshot.design}),
  print:id=>request('/print',{id})
 });
 async function syncAccess(){
  try{
   const mode=await request('?status=1');
   if(!mode.enabled)return;
   for(const item of document.querySelectorAll('[data-legacy-topbot-save]'))item.classList.add('hidden');
   const legacy=document.getElementById('openPrintRoom');
   if(legacy)legacy.hidden=true;
   savePanel.hidden=mode.staff;
   panel.hidden=printButton.hidden=mode.staff;
   openRoom.hidden=!mode.staff;
   const summary=savePanel.querySelector('summary');
   summary.querySelector('strong').textContent='My spinning tops';
   summary.querySelector('small').textContent='Open or save a design';
  }catch{/* Manual design remains available. */}
 }
 window.addEventListener('studio-login',()=>void syncAccess());
 await syncAccess();
 if(!panel.hidden)await projects.openCreation(new URLSearchParams(location.search).get('creation'));
}
