const tools=[
 ['webhq','Web HQ','Make websites and games.','#bdf568','/web-hq',false,'💾','Websites'],
 ['topbot','TopBot','Design a spinning top.','#00aaff','/topbot/',true,'🌀','Spinning tops'],
 ['lab3d','3D Lab','Build and edit 3D models.','#ffad68','/3d-lab/',true,'🧊','3D models'],
 ['sundial','Sundial','Explore and build a shared world.','#194636','/sundial/',false,'☀'],
 ['ml','Machine Learning Studio','Train an image or sound model.','#f6cfe5','/machine-learning/',true,'🧠','ML models'],
 ['quake','Quake Quest','Investigate real earthquakes.','#ff7770','/quake-quest/',true,'🌍']
];
const el=id=>document.getElementById(id);
const form=el('signin');
const dialog=el('creations');
const creations=el('creation-content');
let user=null,available={},generation=0;
const previewCleanups=new Set();
function clearPreviews(){
 for(const cleanup of previewCleanups)cleanup();
 previewCleanups.clear();
}
const node=(tag,text,className)=>{
 const item=document.createElement(tag);
 if(text)item.textContent=text;
 if(className)item.className=className;
 return item;
};
function button(text,action,className='button'){
 const item=node('button',text,className);item.type='button';item.onclick=action;return item;
}
async function api(path,body){
 const response=await fetch('/web-hq/api/'+path,{cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
 const data=await response.json();
 if(!response.ok)throw Error(data.error||'Studio is unavailable.');
 return data;
}
const blocked=(id,guest)=>available[id]===false||(!user&&!guest);
function renderTools(){
 el('studio-nav').hidden=!user;
 el('staff-tools').hidden=user?.role!=='teacher'&&user?.role!=='admin';
 el('settings-button').hidden=!user||user.role==='student';
 form.hidden=!!user;el('session').hidden=!user;el('name').textContent=user?.name||'';
 el('role').textContent=user?({student:'Student',teacher:'Teacher',admin:'Admin'}[user.role]):'';
 el('avatar').textContent=user?.name.trim().split(/\s+/).slice(0,2).map(word=>word[0]).join('').toUpperCase()||'';
 el('intro').textContent=user?'Choose a tool to get started.':'Sign in to use classroom tools, or try a tool as a guest.';
 el('tools').replaceChildren(...tools.map(([id,title,description,color,url,guest,icon])=>{
  const disabled=blocked(id,guest);
  const card=node(disabled?'article':'a',null,'home-tool');
  if(disabled)card.setAttribute('aria-disabled','true');else card.href=url;
  card.style.setProperty('--card',color);
  if(id==='sundial')card.classList.add('home-tool-dark');
  const mark=node('span',icon,'home-icon');mark.setAttribute('aria-hidden','true');
  card.append(mark,node('h3',title),node('p',description),node('span',available[id]===false?'Unavailable':disabled?'Sign in to open':user?'Open tool →':'Try as a guest →'));
  return card;
 }));
}
function showGroups(){
 generation++;clearPreviews();
 const groups=node('div',null,'creation-groups');
 for(const tool of tools.filter(entry=>entry[7]&&(user?.role==='student'||!['lab3d','topbot'].includes(entry[0])))){
  const tile=button(tool[7],()=>void showGroup(tool),'creation-category');
  const icon=node('span',tool[6],'home-icon');icon.setAttribute('aria-hidden','true');
  tile.style.setProperty('--card',tool[3]);tile.prepend(icon);
  groups.append(tile);
 }
 creations.replaceChildren(groups);
 groups.querySelector('button')?.focus();
}
async function showGroup([id,,,color,url,,icon,category]){
 const current=++generation;
 const locked=available[id]===false;
 const back=button('← All categories',showGroups);
 const grid=node('div',null,'creation-grid');
 const notice=node('p',locked?'This tool is unavailable. Your previews are still here.':'');
 notice.setAttribute('role','status');
 let offset=0;
 const more=button('Load more',()=>void load());
 more.hidden=true;
 creations.replaceChildren(back,node('h3',category),notice,grid,more);
 back.focus();
 function thumbnail(item){
  const tile=node(locked?'article':'a',null,'creation-tile');
  if(!locked){
   const target=new URL(id==='webhq'?'/web-hq/draft/'+encodeURIComponent(item.id):url,location.origin);
   if(id!=='webhq')target.searchParams.set('creation',item.id);
   if(id==='ml'&&item.class_id)target.searchParams.set('class',item.class_id);
   tile.href=target.pathname+target.search;
  }
  const placeholder=node('span',icon,'creation-placeholder');placeholder.style.background=color;
  placeholder.setAttribute('aria-hidden','true');
  const picture=node('div',null,'creation-picture');
  picture.append(placeholder);
  const path='studio/creations/'+id+'/'+encodeURIComponent(item.id);
  if(id==='ml'){
   void api(path+'?samples=1').then(({mode,samples})=>{
    if(current!==generation||!samples.length)return;
    const mosaic=node('div',null,'creation-samples');
    mosaic.dataset.mode=mode;
    mosaic.style.setProperty('--columns',mode==='sound'?1:Math.min(samples.length,samples.length>4?3:2));
    for(const sample of samples){
     const image=node('img');image.src=sample.image;
     image.alt=(mode==='sound'?'Spectrogram: ':'')+sample.label;
     image.title=sample.label;mosaic.append(image);
    }
    picture.replaceChildren(mosaic);
   }).catch(()=>{});
  }else{
   const preview=node('img');preview.alt='';preview.loading='lazy';
   preview.onload=()=>{preview.dataset.ready='';placeholder.hidden=true;};
   if(id==='webhq'&&!locked)preview.onerror=async()=>{
    try{
     const {mountDraftPreview}=await import('/web-hq/assets/home-settings.js');
     if(current!==generation||!picture.isConnected)return;
     const draft=node('div',null,'creation-live-draft');
     picture.append(draft);previewCleanups.add(mountDraftPreview(draft,item.id));
    }catch{}
   };
   preview.src='/web-hq/api/'+path;
   picture.append(preview);
  }
  tile.append(picture,node('strong',item.title));
  if(locked)tile.append(node('small','Preview only'));
  return tile;
 }
 async function load(){
  more.disabled=true;
  notice.textContent='Loading previews…';
  try{
   const result=await api('studio/creations/'+id+'?offset='+offset);
   if(current!==generation)return;
   grid.append(...result.items.map(thumbnail));
   offset=result.nextOffset;
   more.hidden=offset===null;
   notice.textContent=grid.childElementCount?(locked?'This tool is unavailable. Your previews are still here.':''):'No saved '+category.toLowerCase()+' yet.';
  }catch(error){if(current===generation)notice.textContent=error.message;}
  finally{more.disabled=false;}
 }
 await load();
}
function message(text){el('status').textContent=text;el('status').hidden=!text;}
async function refresh(){
 try{
  const state=await api('studio/home');
  const changed=user?.id!==state.user?.id||JSON.stringify(available)!==JSON.stringify(state.available);
  user=state.user;available=state.available;
  if(changed&&dialog.open)dialog.close();
  renderTools();message('');
 }catch(error){user=null;available={ml:false,sundial:false};if(dialog.open)dialog.close();renderTools();message(error.message);}
}
form.onsubmit=async event=>{
 event.preventDefault();const submit=form.querySelector('button');submit.disabled=true;
 try{await api('login',Object.fromEntries(new FormData(form)));form.reset();await refresh();}
 catch(error){form.elements.password.value='';message(error.message);}
 finally{submit.disabled=false;}
};
el('signout').onclick=async()=>{try{await api('logout',{});await refresh();}catch(error){message(error.message);}};
el('creations-button').onclick=async()=>{await refresh();if(user&&!dialog.open){dialog.showModal();showGroups();}};
dialog.onclose=()=>{generation++;clearPreviews();creations.replaceChildren();};
let settingsLoading=false;
async function settings(tab){
 if(settingsLoading)return;
 settingsLoading=true;
 try{const {openSettings}=await import('/web-hq/assets/home-settings.js');openSettings(tab);}
 catch(error){message(error.message);}
 finally{settingsLoading=false;}
}
el('settings-button').onclick=()=>location.assign('/?settings=classes');
el('name').onclick=()=>location.assign('/?settings=account');
window.addEventListener('pageshow',event=>{if(event.persisted&&el('studio-nav'))void refresh();});
await refresh();
const initialSettings=new URLSearchParams(location.search).get('settings');
if(user&&['account','classes'].includes(initialSettings))void settings(initialSettings);
