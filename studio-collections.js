export function createStudioWindow(title){
 const dialog=document.createElement('dialog');
 dialog.className='studio-window';
 const header=document.createElement('header');
 const heading=document.createElement('h2');heading.textContent=title;
 const close=document.createElement('button');close.type='button';close.textContent='Close';close.onclick=()=>dialog.close();
 const body=document.createElement('div');body.className='studio-window-body';
 header.append(heading,close);dialog.append(header,body);document.body.append(dialog);
 dialog.setAttribute('aria-label',title);
 return {dialog,body,heading};
}

export function savedGallery({label,list,load,preview,open,print}){
 const {dialog,body,heading}=createStudioWindow('Saved '+label);
 const grid=document.createElement('div');grid.className='studio-preview-grid';
 const notice=document.createElement('p');notice.setAttribute('role','status');
 const more=document.createElement('button');more.textContent='Load more';more.hidden=true;
 dialog.classList.add('studio-gallery-window');
 body.append(notice,grid,more);
 let generation=0;
 let mode='open';
 let nextOffset=null;
 let busy=false;
 let queue=Promise.resolve();
 let observe;
 dialog.addEventListener('close',()=>{
  generation++;busy=false;observe?.disconnect();grid.replaceChildren();
 });
 function card(item,epoch){
  const button=document.createElement('button');button.className='studio-preview-card';button.type='button';
  const picture=document.createElement('span');picture.className='studio-preview-picture';picture.textContent='Preview loading…';
  const title=document.createElement('strong');title.textContent=item.title;
  const state=document.createElement('small');state.textContent=item.printed_at!=null?'Printed':item.queued_at!=null?'Waiting to print':'Saved';
  button.append(picture,title,state);
  let data;
  function getData(){
   return data??=load(item.id).catch(error=>{data=null;throw error;});
  }
  const draw=()=>{queue=queue.catch(()=>{}).then(async()=>{
   if(epoch!==generation)return;
   try{
    const url=await preview(await getData());
    if(epoch!==generation)return;
    const image=document.createElement('img');image.src=url;image.alt='';picture.replaceChildren(image);
   }catch{if(epoch===generation)picture.textContent='Preview unavailable';}
  });};
  if(item.thumbnail){
   const image=document.createElement('img');image.src=item.thumbnail;image.alt='';picture.replaceChildren(image);
  }else if(observe){button.drawPreview=draw;observe.observe(button);}else draw();
  button.onclick=async()=>{
   if(busy)return;
   busy=true;
   try{
    if(mode==='print'){
     if(!confirm('Send “'+item.title+'” to your classroom Print Room?'))return;
     await print(item);
    }else if(await open(await getData(),item)===false)return;
    if(epoch===generation)dialog.close();
   }catch(error){if(epoch===generation)notice.textContent=error.message;}
   finally{if(epoch===generation)busy=false;}
  };
  return button;
 }
 async function page(offset,epoch){
  more.hidden=true;notice.textContent='Loading…';
  try{
   const result=await list(offset);
   if(epoch!==generation)return;
   grid.append(...result.items.map(item=>card(item,epoch)));
   nextOffset=result.nextOffset;more.hidden=nextOffset==null;
   notice.textContent=grid.childElementCount?'':'Nothing saved yet.';
  }catch(error){if(epoch===generation)notice.textContent=error.message;}
 }
 more.onclick=()=>page(nextOffset,generation);
 return purpose=>{
  if(dialog.open)return;
  mode=purpose;heading.textContent=mode==='print'?'Choose '+label+' to print':'Open saved '+label;
  queue=Promise.resolve();
  if(typeof IntersectionObserver==='function'){
   observe=new IntersectionObserver(entries=>entries.forEach(entry=>{
    if(entry.isIntersecting){observe.unobserve(entry.target);entry.target.drawPreview();}
   }),{root:body});
  }
  dialog.showModal();void page(0,++generation);
 };
}

export function renderModelThumbnail(THREE,meshes){
 const scene=new THREE.Scene();
 let renderer;
 try{
  const group=new THREE.Group();group.add(...meshes.filter(mesh=>mesh.visible));
  const box=new THREE.Box3().setFromObject(group);
  if(box.isEmpty())throw Error('No visible geometry.');
  const center=box.getCenter(new THREE.Vector3());
  const size=box.getSize(new THREE.Vector3());
  const radius=Math.max(size.length()/2,0.01);
  group.position.sub(center);
  scene.add(group,new THREE.HemisphereLight(0xffffff,0x8d7b69,2));
  scene.background=new THREE.Color('#eeece0');
  const light=new THREE.DirectionalLight(0xffffff,3);light.position.set(3,5,4);scene.add(light);
  const camera=new THREE.OrthographicCamera(-1.42*radius,1.42*radius,radius,-radius,.01*radius,20*radius);
  camera.position.set(2*radius,1.25*radius,2*radius);camera.lookAt(0,0,0);
  renderer=new THREE.WebGLRenderer({antialias:true});
  renderer.setSize(300,212);
  renderer.render(scene,camera);
  return renderer.domElement.toDataURL('image/jpeg',.84);
 }finally{
  for(const mesh of meshes){mesh.geometry.dispose();mesh.material.dispose();}
  renderer?.dispose();renderer?.forceContextLoss();
 }
}

export function openStaffWindow(panel,title){
 let window=panel.closest('dialog');
 if(!window){
  const created=createStudioWindow(title);window=created.dialog;created.body.append(panel);
 }
 panel.hidden=false;
 if(panel.tagName==='DETAILS')panel.open=true;
 if(!window.open)window.showModal();
}
export function mountSavedProjects({panel,label,list,load,preview,open,read,save,print,onSaved,printButton}){
 const title=panel.querySelector('input');
 const status=panel.querySelector('[role=status]');
 const saveButton=panel.querySelector('[data-save]');
 const openButton=panel.querySelector('[data-open]');
 let active=null;
 let pending=null;
 let saving=false;
 async function openItem(data,item){
  if(await open(data,item)===false)return false;
  active=item;pending=null;title.value=item.title;
  status.textContent='Opened '+item.title+'.';
 }
 const gallery=savedGallery({label,list,load,preview,open:openItem,
  async print(item){
   const result=await print(item.id);
   if(active?.id===item.id)active.queued_at=Date.now();
   status.textContent=result.status==='printed'?'Already marked printed.':'Sent to the classroom Print Room.';
  }
 });
 async function launch(purpose){
  try{if(await requireLogin())gallery(purpose);}
  catch(error){status.textContent=error.message;}
 }
 async function requireLogin(){
  const {requireStudioLogin}=await import('/studio-login.js');
  const user=await requireStudioLogin();
  if(!user)return false;
  if(!['student','teacher','admin'].includes(user.role))throw Error('Sign in with a Studio account to save your work.');
  return true;
 }
 saveButton.onclick=async()=>{
  if(saving)return;
  saving=true;saveButton.disabled=true;status.textContent='';
  try{
   if(!await requireLogin())return;
   const name=title.value.trim();
   if(!name){title.focus();throw Error('Enter a project name.');}
   const snapshot=await read();
   const editable=active&&active.title===name&&active.queued_at==null&&active.printed_at==null;
   const fingerprint=JSON.stringify([name,snapshot.fingerprint,editable?active.id:null]);
   if(pending?.fingerprint!==fingerprint)pending={fingerprint,id:editable?active.id:crypto.randomUUID(),replace:!!editable};
   const result=await save({...pending,title:name},snapshot);
   active={id:result.id,title:name,queued_at:null,printed_at:null};
   pending=null;onSaved?.(snapshot);status.textContent='Saved to Studio.';
  }catch(error){status.textContent=error.message;}
  finally{saving=false;saveButton.disabled=false;}
 };
 openButton.onclick=()=>void launch('open');
 printButton.onclick=()=>void launch('print');
 async function openCreation(id){
  if(!/^[a-f0-9-]{36}$/.test(id||''))return;
  try{
   status.textContent='Opening saved creation…';
   const data=await load(id);
   let offset=0;
   do{
    const page=await list(offset);
    const item=page.items.find(entry=>entry.id===id);
    if(item){
     await openItem(data,item);
     const url=new URL(location.href);
     url.searchParams.delete('creation');
     history.replaceState(history.state,'',url);
     return;
    }
    offset=page.nextOffset;
   }while(offset!=null);
   throw Error('Saved creation not found.');
  }catch(error){status.textContent=error.message;}
 }
 return {open:()=>launch('open'),openCreation,reset(){active=null;pending=null;title.value='';}};
}
export function classroomCards({panel,classroom,classes,onSelect,action='View classroom'}){
 const fieldset=classroom.closest('fieldset');
 classroom.closest('label').hidden=true;
 const overview=document.createElement('section');overview.className='studio-class-list';
 const detail=document.createElement('div');detail.className='studio-class-detail';detail.hidden=true;
 const back=document.createElement('button');back.type='button';back.textContent='All classrooms';
 const heading=document.createElement('h3');
 detail.append(back,heading);fieldset.before(overview,detail);
 back.onclick=()=>{
  overview.hidden=false;detail.hidden=fieldset.hidden=true;
  overview.querySelector('button')?.focus();
 };
 fieldset.hidden=true;
 if(!classes.length){overview.textContent='No assigned classrooms.';return;}
 for(const group of classes){
  const card=document.createElement('article');card.className='studio-class-card';
  const name=document.createElement('strong');name.textContent=group.name;
  const button=document.createElement('button');button.type='button';button.textContent=action;
  button.setAttribute('aria-label',action+' · '+group.name);
  button.onclick=()=>{
   classroom.value=group.id;
   heading.textContent=group.name;
   overview.hidden=true;detail.hidden=fieldset.hidden=false;
   back.focus();onSelect();
  };
  card.append(name,button);overview.append(card);
 }
 return {reset:back.onclick};
}
