const tools=[
 ['webhq','Web HQ','Make websites and games.','#bdf568','/web-hq',false,'💻'],
 ['topbot','TopBot','Design a spinning top.','#86dfff','/topbot/',true,'🌀'],
 ['lab3d','3D Lab','Build and edit 3D models.','#bdf568','/3d-lab/',true,'✦'],
 ['quake','Quake Quest','Investigate real earthquakes.','#ffa05c','/quake-quest/',true,'🌍'],
 ['sundial','Sundial','Explore and build a shared world.','#bca8f5','/sundial/',false,'☀'],
 ['ml','Machine Learning Studio','Train an image or sound model.','#a5def8','/machine-learning/',true,'🧠']
];
const el=id=>document.getElementById(id);
const form=el('signin');
async function api(path,body,headers={}){
 const response=await fetch('/web-hq/api/'+path,{cache:'no-store',headers,...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
 const data=await response.json();
 if(!response.ok)throw Object.assign(Error(data.error||'Studio is unavailable.'),{status:response.status});
 return data;
}
function render(user,available){
 const student=user?.role==='student';
 el('personal').hidden=!user;
 el('teacher').hidden=!user||student;
 renderCreations(user,available,student);
 form.hidden=!!user;el('session').hidden=!user;el('name').textContent=user?.name||'';
 el('tools').replaceChildren(...tools.filter(([id,,,,guest])=>available?.[id]!==false&&(user||guest)).map(([,title,description,color,url,guest,icon])=>{
  const card=document.createElement('a');card.className='tool';card.href=url;card.style.setProperty('--card',color);
  const inner=document.createElement('span');inner.className='tool-inner';
  for(const [tag,klass,value] of [['span','icon',icon],['h2','',title],['p','description',description],['span','open',user?'Open tool →':'Try as a guest →']]){
   const item=document.createElement(tag);item.className=klass;item.textContent=value;inner.append(item);
  }
  card.append(inner);return card;
 }));
}
async function renderCreations(user,available,student){
 const container=el('creation-links');
 container.replaceChildren();
 if(!user)return;
 const groups=[
  ['webhq','My websites','/web-hq/mine','my-projects','projects'],
  ['topbot','My spinning tops','/topbot/','studio/topbot','designs'],
  ['lab3d','My 3D models','/3d-lab/','studio/lab3d','projects'],
  ['ml','My ML models','/machine-learning/?view=library','studio/ml/datasets?class='+encodeURIComponent(user.classId||''),'datasets']
 ];
 for(const [id,title,url,path,key] of groups){
  if(available?.[id]===false||(!student&&id!=='webhq'&&id!=='ml'))continue;
  const group=document.createElement('details');
  const summary=document.createElement('summary');summary.textContent=title;
  const link=document.createElement('a');link.href=url;link.textContent='Open '+title.toLowerCase();
  const list=document.createElement('ul');
  group.append(summary,link,list);container.append(group);
  group.ontoggle=async()=>{
   if(!group.open||(!student&&id==='ml'))return;
   list.textContent='Loading…';
   try{
    const data=await api(path,undefined,{'X-Studio-Account':user.id});
    if(!group.isConnected||!group.open)return;
    const items=(data[key]||[]).filter(item=>!item.trashed&&(id!=='ml'||item.mine));
    list.replaceChildren(...items.slice(0,6).map(item=>{
     const entry=document.createElement('li');
     if(id==='webhq'){
      const draft=document.createElement('a');draft.href='/web-hq/draft/'+encodeURIComponent(item.id);draft.textContent=item.title;entry.append(draft);
     }else entry.textContent=item.title;
     return entry;
    }));
    if(!items.length)list.textContent='No saved creations here yet.';
   }catch{if(group.isConnected)list.textContent='Creations could not load. Open the tool to try again.';}
  };
 }
}
function message(value){el('status').textContent=value;el('status').hidden=!value;}
async function refresh(){
 try{const {user,available}=await api('studio/home');render(user,available);message('');}
 catch(error){render(null,{ml:false});message(error.message);}
}
form.onsubmit=async event=>{
 event.preventDefault();const button=form.querySelector('button');button.disabled=true;
 try{await api('login',Object.fromEntries(new FormData(form)));form.reset();await refresh();}
 catch(error){form.elements.password.value='';message(error.message);}
 finally{button.disabled=false;}
};
el('signout').onclick=async()=>{
 try{await api('logout',{});await refresh();}catch(error){message(error.message);}
};
window.addEventListener('pageshow',event=>{if(event.persisted)void refresh();});
void refresh();
