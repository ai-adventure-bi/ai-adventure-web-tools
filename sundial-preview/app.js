const categoryLabels={clothes:'Clothes',items:'Items',weapons:'Weapons',food:'Food',paper:'Paper and maps',magic:'Magic'};
function categorySymbol(category){
 const paths={clothes:'M8 3 4 5 1 9 5 12 7 9v12h10V9l2 3 4-3-3-4-4-2c0 4-8 4-8 0Z',items:'M4 7h16v14H4ZM8 7V3h8v4',weapons:'m5 20 3-3m-4-4 7 7m-3-6L18 3h3v3L11 17',food:'M12 7C2 0 1 15 7 20c3 3 4 0 5 0s3 3 6 0C24 15 22 0 12 7Zm0 0V2m0 3 5-3',paper:'M4 3h11l5 5v13H4Zm11 0v6h5M8 13h8M8 17h5',powers:'M12 5v14M5 12h14M8 8l8 8m0-8-8 8M20 2v5m-2.5-2.5h5',magic:'m12 2 3 7 7 3-7 3-3 7-3-7-7-3 7-3Z'};
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
 const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',paths[category]||paths.items);svg.append(path);return svg;
}
const $=id=>document.getElementById(id);
for(const [id,icon] of [['powers-icon','powers'],['inventory-icon','items'],['quests-icon','paper']]){
 $(id).append(categorySymbol(icon));
}
function filterInventory(){
 const search=$('inventory-search').value.toLocaleLowerCase().trim();
 const tiles=[...$('inventory').querySelectorAll('.inventory-tile')];
 for(const tile of tiles)tile.hidden=!tile.dataset.search.includes(search);
 $('inventory-no-match').hidden=!tiles.length||tiles.some(tile=>!tile.hidden);
}
$('inventory-search').addEventListener('input',filterInventory);
const oracleButton=$('consult-oracle');
const pageParams=new URLSearchParams(location.search);
let classId=pageParams.get('class');
const adminPage=pageParams.get('admin')==='1';
let state=null, stream=null, busy=false, pending=null, seen=new Set(), currentRoom=null, restoreId=null, deleteTarget=null, welcomeText=null;
function closeInventoryTiles(){for(const tile of document.querySelectorAll('.inventory-tile.is-open')){tile.classList.remove('is-open');tile.querySelector('.tile-heading').setAttribute('aria-expanded','false');}}
document.addEventListener('pointerdown',event=>{if(!event.target.closest('.inventory-tile'))closeInventoryTiles();});
document.addEventListener('keydown',event=>{if(event.key==='Escape'){const heading=document.querySelector('.inventory-tile.is-open .tile-heading');closeInventoryTiles();heading?.focus();}});
function flushWelcome(){if(welcomeText){entry(welcomeText,'welcome magic-intro');welcomeText=null;}}
function node(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n}
function ageStory() {
  for (const item of $('story').children) item.classList.add('past');
}
function placeOracleButton(){const b=oracleButton;b.hidden=state?.room.id!=='oracle-peak'||(state?.player_position?.altitude||'ground')!=='ground';if(!b.hidden){const entries=$('story').querySelectorAll('.entry:not(.command)');const last=entries[entries.length-1];if(last)last.append(b);}}
function entry(text,cls=''){if($('story').lastChild?.textContent===text)return;const n=node('div',text,'entry '+cls);$('story').append(n);while($('story').children.length>200)$('story').firstChild.remove();$('story').scrollTop=Math.max(0,n.offsetTop-10);placeOracleButton();return n}
async function api(path,body){const r=await fetch(path==='logout'?'/web-hq/api/logout':'/web-hq/api/studio/sundial/'+path+(classId?'?class='+encodeURIComponent(classId):''),{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});const data=await r.json();if(!r.ok)throw Object.assign(new Error(data.error||'Connection failed'),{status:r.status});return data}
function showLogin(){if(stream)stream.close();stream=null;$('login').hidden=false;$('world').hidden=true;$('logout').hidden=true;$('connection').textContent='Sign in to explore';state=null;$('staff-world').hidden=true;currentRoom=null;welcomeText=null;questSignature=undefined;$('admin-link').hidden=true;$('class-link').hidden=true;$('account-name').hidden=true;seen.clear();$('story').replaceChildren()}
function button(text,command,displayCommand){const b=node('button',text);b.type='button';b.onclick=()=>send(command,displayCommand);return b}
function render(s,suppressArrival=false){state=s;
 $('preset-chat').hidden=!s.chat_presets;
 for(const control of $('story').querySelectorAll('[data-quest-offer]')){
  const offer=s.community_quests?.find(q=>q.id===control.dataset.questOffer);
  control.hidden=control.dataset.claim==='true' ? offer?.status!=='active'||!offer.ready||!offer.can_claim : offer?.status!=='open'||!offer.can_accept;
 }
 $('login').hidden=true;$('world').hidden=false;$('logout').hidden=false;$('connection').textContent=(s.visitor?'Visiting '+s.world_name+' as ':'Connected as ')+(s.display_name||s.username||s.user);
 const r=s.room;const location=(s.world_id||'')+':'+r.id;const moved=currentRoom!==location;
 const notice = s.arrival_notice;
 if (notice && !seen.has(notice.id)) {
   seen.add(notice.id);
   ageStory();
   entry(notice.text);
 }
 if(moved){currentRoom=location;if(!suppressArrival&&(!busy||notice)&&(notice||s.narrator.startsWith('Local')||s.narration_cached||s.narrator_error))entry(s.look);}

 $('room-name').textContent=r.name;
 $('player-position').hidden=!s.player_position;
 $('player-position').textContent=s.player_position?.position||'';
 $('world-name').textContent=(s.visitor?'Visiting · ':'')+(s.world_name||'');
 $('return-world').hidden=!s.visitor;
 $('status').textContent=(r.status==='private'?'◈ ':r.status==='commons'?'◇ ':'✧ ')+r.status.toUpperCase();$('owner').textContent=r.show_creator?'Created by '+(s.display_names?.[r.owner]||r.owner):'';
 const names=new Map(s.directory.map(room=>[room.id,room.name]));
 $('exits').replaceChildren(...Object.entries(r.exits).map(([label,id])=>{
   const name=r.id==='hall'&&label.includes('’s Door')?label:names.get(id)||label;
   const exit=button(name,'go '+label,'Go to '+name);
   exit.title=label;
   return exit;
 }));
 $('people-count').textContent=s.people.length;
 $('people').replaceChildren(...s.people.map(player=>{
   const row=node('div',undefined,'person');
   row.append(node('span',player[0].toUpperCase(),'avatar'),node('span',s.player_names?.[player]||player));
   if (player===s.user) row.append(node('small','you'));
   return row;
 }));
 const expandedInventory=new Set([...$('inventory').querySelectorAll('.inventory-tile.is-open')].map(tile=>tile.dataset.item));
 const inventoryScroll=$('inventory').scrollTop;
 $('inventory').replaceChildren(...s.inventory.map(object=>{
   const category=object.properties.inventory_category||'items';
   const row=node('div',undefined,'object inventory-tile');
   row.dataset.search=(object.name+' '+(categoryLabels[category]||category)).toLocaleLowerCase();
   row.dataset.item=object.id;row.classList.toggle('is-open',expandedInventory.has(object.id));
   const heading=node('button',undefined,'tile-heading');heading.type='button';
   heading.setAttribute('aria-expanded',String(expandedInventory.has(object.id)));
   heading.onclick=()=>{const opening=!row.classList.contains('is-open');closeInventoryTiles();row.classList.toggle('is-open',opening);heading.setAttribute('aria-expanded',String(opening));};
   heading.append(categorySymbol(category),node('span',object.name,'tile-name'));
   heading.title=categoryLabels[category]||'Items';row.append(heading);
   const close=node('button','×','tile-close');close.type='button';close.setAttribute('aria-label','Close '+object.name+' options');close.onclick=()=>{closeInventoryTiles();heading.focus();};row.append(close);
   const actions=node('div',undefined,'tile-actions');
   row.append(actions);
   if(object.temporary)actions.append(node('small','Temporarily held'));
   if (object.properties.worn) actions.append(node('small','Worn'));
   if (object.properties.device==='teleporter' && !object.temporary) {
     const use=node('button','Use');
     const charges=object.properties.charges ?? 3;
     use.onclick=openTeleporter;
     use.disabled=charges===0;
     actions.append(node('span',charges+' / 3 charges','item-status'),use);
     if (!charges) actions.append(node('small','Recharge at '+(s.teleporter_home||'your home room')));
     if (charges<3 && s.room.id===s.user+'-home') actions.append(button('Recharge','recharge teleporter'));
   }
   if (object.properties.use && !object.temporary && object.properties.device!=='teleporter') {
     const use=node('button','Use');
     use.onclick=()=>send('use '+object.id,'Use '+object.name);
     actions.append(use);
   }
   actions.append(button('Inspect','inspect '+object.id,'Inspect '+object.name),button('Drop','drop '+object.id,'Drop '+object.name));
   return row;
 }));
 $('inventory').scrollTop=inventoryScroll;
 $('inventory-count').textContent=s.inventory.length;
 filterInventory();
 if (!s.inventory.length) $('inventory').append(node('p','Empty','empty'));
 const residents=s.objects.filter(obj=>(obj.properties?.living||obj.properties?.speaks)&&obj.properties?.speaks!==false);
 $('residents-panel').hidden=!residents.length;
 $('residents').replaceChildren(...residents.map(obj=>{
  const row=node('div',undefined,'quest');
  row.append(node('strong',obj.name),button('Talk','talk to '+obj.id,'Talk to '+obj.name));
  return row;
 }));
 const objects = s.objects.map(obj=>node('li',obj.name+(obj.temporary?' (temporarily held)':'')));
 $('room-objects').replaceChildren(...(objects.length?objects:[node('li','No recorded objects')]));
 const changes = (s.room_record||[]).map(change=>{let text=change.accepted;try{const saved=JSON.parse(text);if(typeof saved.summary==='string')text=saved.summary;}catch{}return node('li',text);});
 $('room-changes').replaceChildren(...(changes.length?changes:[node('li','No recorded actions yet')]));
 renderMagic(s.magic,r.id,s.community_quests||[]);
 $('publish-quest').hidden=r.owner!==s.user||!r.can_edit;
 if ($('map-dialog').open) renderMap();
 $('admin-link').hidden=!s.teacher;
 $('class-link').hidden=true;
 $('account-name').hidden=false;
 $('world-portals').hidden=true;
 $('visitor-status').textContent=s.visitor?'You are a visitor. Interactions here are temporary.':'Choose another class to visit.';
 $('portal-options').replaceChildren(...(s.portals||[]).filter(portal=>portal.id!==s.world_id).map(portal=>{
   const choice=node('button',portal.name);
   choice.onclick=async()=>{
     if(busy)return;
     try{
       if(stream)stream.close();
       await api('portal',{destination:portal.id});
       seen.clear();currentRoom=null;questSignature=undefined;
       $('story').replaceChildren();render(await api('state'));connect();
     }catch(error){entry(error.message,'error');connect();}
   };
   return choice;
 }));
 placeOracleButton();
 $('rename-room').hidden=!r.can_rename;
 $('permission-title').textContent=r.status==='protected'?'Protected room':r.status==='private'?'Private room':'Commons room';
 $('permission-text').textContent=r.status==='protected'?'Building and deletion are disabled here.':r.status==='private'?'Everyone can visit. '+(r.can_edit?'You can build and change this space.':'Your ordinary object interactions and portable copies are personal and saved. The creator’s originals remain unchanged.'):'Changes here are shared and saved.'+(r.permanent_commons?' This is a permanent shared space.':' The creator keeps ownership.');
 if(s.visitor)$('permission-text').textContent='You are visiting another class. Your interactions here are temporary. Choose Return to my world to build in your own world.';
 $('delete-room').hidden=!r.can_delete;$('privacy').hidden=!r.can_toggle;$('privacy').textContent='Make '+(r.status==='private'?'commons ◇':'private ◈');
 for(const e of s.events){if(seen.has(e.id))continue;seen.add(e.id);if(e.actor!==s.user&&!moved){if(!busy)ageStory();const actor=s.display_names?.[e.actor]||s.player_names?.[e.actor]||(/^p[a-f0-9]{20}$/.test(e.actor)?'':e.actor);entry(!actor||e.text.toLowerCase().startsWith(actor.toLowerCase()+' ')?e.text:actor+': '+e.text)}}
}
let commandSequence=0;
function connect(){
 if(stream)stream.close();
 let timer;
 let closed=false;
 const connection={close(){closed=true;clearTimeout(timer);}};
 stream=connection;
 async function poll(){
  if(closed)return;
  if(!busy){
   const sequence=commandSequence;
   try{
    const snapshot=await api('state');
    if(!closed&&!busy&&stream===connection&&sequence===commandSequence)render(snapshot);
   }catch(error){
    if(closed)return;
    if([401,403,404].includes(error.status)){showLogin();$('login-error').textContent=error.message;return;}
    $('connection').textContent='Reconnecting live updates.';
   }
  }
  if(!closed)timer=setTimeout(poll,2500);
 }
 timer=setTimeout(poll,2500);
}
async function send(command,displayCommand=command,privacyConfirmed=false){if(busy)return;if(!privacyConfirmed&&/^privacy (commons|private)$/i.test(command.trim())){requestPrivacy(command.trim().split(/\s+/)[1].toLowerCase());return;}busy=true;commandSequence++;$('command').disabled=true;$('command-form').querySelector('button').disabled=true;$('pending').textContent='Processing…';
 // Preserve the request id on a network failure. Retrying cannot apply it twice.
 if(!pending||pending.command!==command){if(displayCommand!==null)ageStory();pending={id:crypto.randomUUID(),command};}
 try{const result=await api('command',pending);if(displayCommand!==null&&!result.blocked)entry('❯ '+displayCommand,'command');if(result.narrative_failure&&result.narrator_notice==='The story turn reached its HeyOtto request limit.')result.text='This story action needed too many steps. Try a smaller action.';if(result.narrative_failure&&result.narrator_notice==='The story turn ran out of time.')result.text='This story action took too long. Try a smaller action.';if(result.quest_notice)entry(result.quest_notice,'welcome');if(result.narrator_notice&&result.presentation!=='story'&&!result.narrative_failure)entry(result.narrator_notice,'welcome');const next=await api('state');if(result.presentation==='room'){render(next,true);entry(result.text,result.ok?'':'error')}else{const message=entry(result.text,result.ok?'':'error');render(next);
 const claim=Boolean(result.quest_reward);
 const offer=result.ok&&next.community_quests?.find(q=>claim
  ? q.id===result.quest_reward&&q.status==='active'&&q.ready&&q.can_claim
  : q.id===result.quest_offer&&q.status==='open'&&q.can_accept);
 if(message&&offer){
  const actions=node('div',undefined,'story-quest-actions');
  actions.dataset.questOffer=offer.id;
  actions.dataset.claim=String(claim);
  const label=claim?'Claim reward':'Accept quest';
  actions.append(button(label,(claim?'claim quest ':'accept quest ')+offer.id,label+': '+offer.title));
  message.append(actions);
 }}if(result.environment_notice)entry(result.environment_notice,'welcome');flushWelcome();pending=null;$('command').value='';}
 catch(e){entry(e.message+'. Retry the same command to safely check its result.','error');}
 finally{busy=false;$('pending').textContent='';$('command').disabled=false;$('command-form').querySelector('button').disabled=false;$('command').focus()}}
$('login-form').onsubmit=async e=>{e.preventDefault();$('login-error').textContent='';try{const signedIn=await api('login',{user:$('username').value,password:$('password').value});$('password').value='';if(signedIn.redirect){location.href=signedIn.redirect;return;}render(await api('state'));connect();if(!state.narrator.startsWith('Local')&&!state.narration_cached)send('look',null)}catch(e){$('login-error').textContent=e.message}};
$('logout').onclick=async()=>{try{await api('logout',{});showLogin()}catch(e){entry(e.message,'error')}};
$('return-world').onclick=async()=>{
 if(busy)return;
 busy=true;$('return-world').disabled=true;
 try{
   if(stream)stream.close();
   const result=await api('portal/return',{});
   seen.clear();currentRoom=null;questSignature=undefined;welcomeText=null;
   $('story').replaceChildren();render(await api('state'),true);welcomeText=null;
   entry(result.text);entry(state.look);connect();
 }catch(error){entry(error.message,'error');connect();}
 finally{busy=false;$('return-world').disabled=false;}
};
$('command-form').onsubmit=e=>{e.preventDefault();const command=$('command').value.trim();if(command)send(command)};
$('help').onclick=()=>send('help');
const chatBranches={
 Greetings:{'Say hello':['hello','welcome'],'Say goodbye':['bye']},
 Explore:{'Go together':['follow','together','wait'],'Look around':['look']},
 Help:{'Ask or offer help':['help','help_you'],'Say thanks':['thanks']},
 Replies:{'Answer a question':['yes','no','unsure'],'Ready to go':['ready']},
 Cheers:{'Celebrate':['nice','fun'],'Make it right':['oops','sorry']}
};
function presetTree(presets){
 return Object.entries(presets).map(([label,phrases])=>{
  const leaves=Object.entries(phrases).map(([id,label])=>({id,label}));
  const grouped=new Set();
  const children=Object.entries(chatBranches[label]||{}).flatMap(([name,ids])=>{
   const matches=leaves.filter(item=>ids.includes(item.id));
   if(matches.length<2)return [];
   matches.forEach(item=>grouped.add(item.id));
   return [{label:name,children:matches}];
  });
  return {label,children:[...children,...leaves.filter(item=>!grouped.has(item.id))]};
 });
}
$('preset-chat').onclick=()=>{
 const dialog=$('preset-dialog');
 const groups=$('preset-groups');
 const root=presetTree(state?.chat_presets||{});
 let path=[];
 function draw(focusDepth=null,focusLabel=null){
  const columns=[{label:'Topics',children:root},...path];
  groups.replaceChildren(...columns.map((column,depth)=>{
   const panel=node('section',undefined,'preset-column');
   panel.setAttribute('aria-label',column.label);
   panel.classList.toggle('is-current',depth===path.length);
   panel.append(node('h3',column.label));
   if(depth){
    const back=node('button','‹ Back','preset-back');
    back.type='button';
    back.onclick=()=>{const previous=path[depth-1];path=path.slice(0,depth-1);draw(depth-1,previous.label);};
    panel.append(back);
   }
   for(const item of column.children){
    const option=node('button',undefined,'preset-option');
    option.type='button';
    option.append(node('span',item.label));
    if(item.children){
     option.setAttribute('aria-expanded',String(path[depth]===item));
     const arrow=node('span','›','preset-arrow');
     arrow.setAttribute('aria-hidden','true');
     option.append(arrow);
     option.onclick=()=>{
      path=path[depth]===item?path.slice(0,depth):[...path.slice(0,depth),item];
      draw(path.length,path.length===depth?item.label:null);
     };
    }else{
     option.classList.add('preset-message');
     option.onclick=()=>{dialog.close();send('chat preset '+item.id,null);};
    }
    if(depth===focusDepth&&(!focusLabel||item.label===focusLabel))option.dataset.focus='true';
    panel.append(option);
   }
   return panel;
  }));
  groups.querySelector('[data-focus]')?.focus();
 }
 draw();
 dialog.showModal();
 groups.querySelector('.preset-option')?.focus();
};
let privacyChoice=null;
function requestPrivacy(target){
 if(!state?.room.can_toggle)return;
 privacyChoice={target,room:state.room.id,world:state.world_id,status:state.room.status};
 $('privacy-title').textContent=target==='commons'?'Make this room commons?':'Make this room private?';
 $('privacy-detail').textContent=target==='commons'?'Everyone in your class will be able to make changes here that are saved for everyone. The creator keeps ownership of the room. Visitors from other worlds still cannot save edits.':'Everyone can still visit, but only the room’s creator and teachers can save changes here. Other students keep personal changes and copies of ordinary portable objects; your originals remain unchanged. Pets and special items keep their restrictions. Making it private does not undo earlier saved changes.';
 $('privacy-confirm').textContent=target==='commons'?'Make commons':'Make private';
 $('privacy-dialog').showModal();
}
$('privacy').onclick=()=>requestPrivacy(state.room.status==='private'?'commons':'private');
$('privacy-cancel').onclick=()=>{$('privacy-dialog').close();privacyChoice=null;};
$('privacy-confirm').onclick=()=>{
 const choice=privacyChoice;$('privacy-dialog').close();privacyChoice=null;
 if(!choice)return;
 if(state.room.id!==choice.room||state.world_id!==choice.world||state.room.status!==choice.status){entry('The room or its sharing setting has changed. Please review the setting again.','welcome');return;}
 send('privacy '+choice.target,'Make this room '+choice.target,true);
};
$('delete-room').onclick=()=>{deleteTarget=state.room.id;$('delete-detail').textContent=state.room.name;$('delete-dialog').showModal()};
$('cancel-delete').onclick=()=>$('delete-dialog').close();$('confirm-delete').onclick=()=>{$('delete-dialog').close();send('delete room '+deleteTarget,'delete room '+$('delete-detail').textContent)};
$('confirm-void').onclick=()=>{$('delete-dialog').close();send('delete room '+deleteTarget+' leaving a void','delete room '+$('delete-detail').textContent+' leaving a void')};
if(!adminPage)(async()=>{try{render(await api('state'));connect();if(!state.narrator.startsWith('Local')&&!state.narration_cached)send('look',null)}catch(error){showLogin();$('login-error').textContent=error.message;}})();

const atlasViewport=$('map-viewport');
const atlasGraph=$('map-graph');
const atlasCanvas=$('map-canvas');
const svgNS='http://www.w3.org/2000/svg';
const atlasPitch={x:216,y:108};
let adminMapMode=null, renderAdminRoom=null;
let atlasScale=1, atlasSize={width:0,height:0}, atlasRoom=null;
let atlasPositions=new Map(), atlasButtons=new Map(), atlasEdges=[], atlasLayoutSignature='', atlasPresenceSignature='';

function atlasStartingRoom(room){
  return room.id.endsWith('-home') && room.id===room.owner+'-home';
}

const atlasPalette=[
  '#ff827a','#75bddd','#d4ec91','#a7dd68','#5fd1a0',
  '#53ded9','#6bc9ff','#829fff','#a482f1','#e197fa',
  '#fb8dc0','#9d77ba','#a7b8ce','#94aa6d','#cf647f',
  '#bfaafa','#71a88e','#dc7a9e'
];

function atlasHash(text){
  let hash=2166136261;
  for(const char of text)hash=Math.imul(hash^char.codePointAt(0),16777619);
  return hash>>>0;
}

function atlasColourCoordinates(hex){
  const [r,g,b]=[1,3,5].map(start=>{
    const channel=parseInt(hex.slice(start,start+2),16)/255;
    return channel<=.04045?channel/12.92:((channel+.055)/1.055)**2.4;
  });
  const l=Math.cbrt(.412221*r+.536333*g+.051446*b);
  const m=Math.cbrt(.211903*r+.680700*g+.107397*b);
  const s=Math.cbrt(.088302*r+.281719*g+.629979*b);
  return [.210454*l+.793618*m-.004072*s,1.977998*l-2.428592*m+.450594*s,
    .025904*l+.782772*m-.808676*s];
}
const atlasPaletteCoordinates=atlasPalette.map(atlasColourCoordinates);

function atlasOwnerColours(rooms,worldId){
  const colours=new Map(), used=new Set();
  // Use roster order from the saved world, so appending a home preserves earlier assignments.
  for(const room of rooms){
    if(!atlasStartingRoom(room)||room.owner==='teacher')continue;
    const hash=atlasHash((worldId||'sundial')+':'+room.owner);
    let index=hash%atlasPalette.length;
    if(used.size===atlasPalette.length){
      colours.set(room.owner,'hsl('+(85+hash%245)+' 64% 66%)');
      continue;
    }
    if(used.size){
      let bestDistance=-1;
      for(let offset=0;offset<atlasPalette.length;offset++){
        const candidate=(hash+offset)%atlasPalette.length;
        if(used.has(candidate))continue;
        const coordinates=atlasPaletteCoordinates[candidate];
        let nearest=Infinity;
        for(const taken of used){
          const other=atlasPaletteCoordinates[taken];
          nearest=Math.min(nearest,Math.hypot(...coordinates.map((value,i)=>value-other[i])));
        }
        if(nearest>bestDistance){index=candidate;bestDistance=nearest;}
      }
    }
    used.add(index);
    colours.set(room.owner,atlasPalette[index]);
  }
  return colours;
}

function atlasLayout(rooms){
  const adjacency=new Map(rooms.map(room=>[room.id,new Set()]));
  for(const room of rooms)for(const {id} of room.exits){
    if(id===room.id||!adjacency.has(id))continue;
    adjacency.get(room.id).add(id);
    adjacency.get(id).add(room.id);
  }
  const points=new Map(), occupied=new Set(), fixed=new Set();
  const key=({x,y})=>x+','+y;
  const place=(id,point)=>{points.set(id,point);occupied.add(key(point));};
  const hall=adjacency.has('hall');
  const neighbors=adjacency.get('hall')||new Set();
  const seeds=rooms.filter(room=>neighbors.has(room.id)&&room.id!=='courtyard');
  const grow=[];
  if(hall){place('hall',{x:0,y:0});fixed.add('hall');}
  if(neighbors.has('courtyard')){
    place('courtyard',{x:0,y:-1});fixed.add('courtyard');
    grow.push({id:'courtyard',side:-1});
  }
  const sides=new Map(grow.map(({id,side})=>[id,side]));
  seeds.forEach((room,i)=>{
    const x=i===0?0:Math.ceil(i/2)*(i%2?-1:1);
    place(room.id,{x,y:1});fixed.add(room.id);
    sides.set(room.id,1);
    grow.push({id:room.id,side:1});
  });
  const distance=(a,b)=>Math.hypot((a.x-b.x)*atlasPitch.x,(a.y-b.y)*atlasPitch.y);
  function nearest(id,parent,side){
    const links=[...adjacency.get(id)].map(link=>points.get(link)).filter(Boolean);
    for(let radius=1;;radius++){
      let best=null, bestCost=Infinity;
      for(let dx=-radius;dx<=radius;dx++)for(let dy=-radius;dy<=radius;dy++){
        if(Math.max(Math.abs(dx),Math.abs(dy))!==radius)continue;
        const point={x:parent.x+dx,y:parent.y+dy};
        if((side&&point.y*side<1)||occupied.has(key(point)))continue;
        const cost=links.reduce((sum,other)=>sum+distance(point,other),0)+distance(point,parent)*.15;
        if(cost<bestCost){best=point;bestCost=cost;}
      }
      if(best)return best;
    }
  }
  function expand(){
    for(let i=0;i<grow.length;i++){
      const {id,side}=grow[i];
      for(const neighbor of adjacency.get(id)){
        if(points.has(neighbor))continue;
        place(neighbor,nearest(neighbor,points.get(id),side));
        sides.set(neighbor,side);
        grow.push({id:neighbor,side});
      }
    }
    grow.length=0;
  }
  expand();
  let right=[...points.values()].reduce((max,p)=>Math.max(max,p.x),-3);
  for(const room of rooms){
    if(points.has(room.id))continue;
    const x=right+3;
    place(room.id,{x,y:0});fixed.add(room.id);
    grow.push({id:room.id,side:0});
    expand();
    right=[...points.values()].reduce((max,p)=>Math.max(max,p.x),x);
  }
  // Shorten actual edges, including loops, without putting two cards in one cell.
  for(let pass=0;pass<8;pass++){
    for(const [id,point] of points){
      if(fixed.has(id))continue;
      const side=sides.get(id);
      const links=[...adjacency.get(id)].map(link=>points.get(link));
      const score=p=>links.reduce((sum,other)=>sum+distance(p,other),0);
      let best=point,cost=score(point);
      for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
        const next={x:point.x+dx,y:point.y+dy};
        if(occupied.has(key(next))||(side&&next.y*side<1))continue;
        const nextCost=score(next);
        if(nextCost<cost){best=next;cost=nextCost;}
      }
      if(best!==point){occupied.delete(key(point));place(id,best);}
    }
  }
  let minX=0,minY=0,maxX=0,maxY=0;
  for(const {x,y} of points.values()){
    minX=Math.min(minX,x);minY=Math.min(minY,y);
    maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);
  }
  const positions=new Map([...points].map(([id,{x,y}])=>[id,{
    x:(x-minX+.5)*atlasPitch.x,y:(y-minY+.5)*atlasPitch.y
  }]));
  return {positions,adjacency,width:(maxX-minX+1)*atlasPitch.x,height:(maxY-minY+1)*atlasPitch.y};
}

function sizeAtlas(){
  atlasCanvas.style.width=atlasSize.width*atlasScale+'px';
  atlasCanvas.style.height=atlasSize.height*atlasScale+'px';
  atlasGraph.style.transform='scale('+atlasScale+')';
}
function zoomAtlas(factor,x=atlasViewport.clientWidth/2,y=atlasViewport.clientHeight/2){
  const previous=atlasScale;
  const left=(atlasViewport.scrollLeft+x)/previous,top=(atlasViewport.scrollTop+y)/previous;
  atlasScale=Math.max(.25,Math.min(2.5,previous*factor));
  sizeAtlas();
  atlasViewport.scrollTo(left*atlasScale-x,top*atlasScale-y);
}
function centerAtlas(id=state?.room.id){
  const point=atlasPositions.get(id);
  if(point)atlasViewport.scrollTo(point.x*atlasScale-atlasViewport.clientWidth/2,
    point.y*atlasScale-atlasViewport.clientHeight/2);
}

function atlasPlayerName(id){
  if(id===state.user)return state.display_name||state.display_names?.[id]||id;
  return state.display_names?.[id]||state.player_names?.[id]||(/^p[a-f0-9]{20}$/.test(id)?'Player':id);
}
function renderAtlasDetails(rooms,occupants,available){
  const details=$('map-room-details');
  const room=rooms.get(atlasRoom);
  if(!room){details.replaceChildren(node('p','Choose a room to see who is there.'));return;}
  details.replaceChildren(node('h3',room.name),node('small',room.id===state.room.id?'You are here':room.status));
  if(room.show_creator||atlasStartingRoom(room)){
    const creator=node('p','Created by '+atlasPlayerName(room.owner),'atlas-creator');
    const colour=atlasOwnerColours(state.directory,state.world_id).get(room.owner);
    if(colour)creator.style.setProperty('--atlas-owner',colour);
    details.append(creator);
  }
  if(adminMapMode){
    renderAdminRoom(details,room);
    return;
  }
  const pinned=state.map_pins?.includes(room.id);
  const pin=node('button',pinned?'Remove pin':'Pin this room');
  pin.type='button';pin.setAttribute('aria-pressed',String(Boolean(pinned)));
  pin.onclick=async()=>{
    pin.disabled=true;
    try{
      const result=await api('command',{id:crypto.randomUUID(),command:'map '+(pinned?'unpin ':'pin ')+room.id});
      if(!result.ok)throw new Error(result.text);
      const snapshot=await api('state');
      if(state?.world_id===snapshot.world_id&&state.user===snapshot.user){
        state={...state,map_pins:snapshot.map_pins};
        if($('map-dialog').open)renderMap();
      }
      $('map-feedback').textContent=result.text;
    }catch(error){$('map-feedback').textContent=error.message;}
    finally{pin.disabled=false;}
  };
  details.append(pin);
  const players=occupants.get(room.id)||[];
  if(players.length){
    const list=node('ul');
    for(const player of players)list.append(node('li',atlasPlayerName(player.id)));
    details.append(list);
  }else details.append(node('p',available?'No players here.':'Room presence is unavailable.'));
  if(room.exits.length){
    const exits=node('p','Exits from this room');
    const list=node('ul');
    for(const exit of room.exits){
      const row=node('li');
      const jump=node('button',exit.name,'atlas-jump');
      jump.type='button';jump.disabled=!rooms.has(exit.id);
      jump.onclick=()=>{atlasRoom=exit.id;renderMap();centerAtlas(exit.id);atlasButtons.get(exit.id)?.card.focus({preventScroll:true});};
      row.append(jump);list.append(row);
    }
    details.append(exits,list);
  }
  if(room.geography){
    const source=rooms.get(room.geography.seen_from)?.name||'the original viewpoint';
    const distance=room.unexplored?'':'about '+room.geography.distance_km+' km ';
    details.append(node('p','Seen '+distance+room.geography.bearing+' of '+source));
  }
  for(const [label,routes] of [['Known water routes',room.water_routes],['Known flight routes',room.air_routes]]){
    if(!routes?.length)continue;
    const list=node('ul');
    for(const route of routes){
      const detail=route.bearing||(route.distance_km&&!route.unexplored?'about '+route.distance_km+' km':'');
      list.append(node('li',route.name+(detail?' · '+detail:'')));
    }
    details.append(node('p',label),list);
  }
  if(state.teacher){
    const teleport=node('button','Teleport here');
    teleport.type='button';
    teleport.onclick=()=>{$('map-dialog').close();send('staff teleport to '+room.id,'Teleport to '+room.name);};
    details.append(teleport);
  }
}

function renderMap(){
  if(!state)return;
  const rooms=[...state.directory].sort((a,b)=>(a.id==='hall'?-1:b.id==='hall'?1:0)||a.created_at-b.created_at||a.id.localeCompare(b.id));
  const byId=new Map(rooms.map(room=>[room.id,room]));
  const available=Array.isArray(state.atlas_players);
  const online=(state.atlas_players||[]).slice().sort((a,b)=>atlasPlayerName(a.id).localeCompare(atlasPlayerName(b.id)));
  const occupants=new Map();
  for(const player of online){
    if(!occupants.has(player.room))occupants.set(player.room,[]);
    occupants.get(player.room).push(player);
  }
  const colours=atlasOwnerColours(state.directory,state.world_id);
  const roomColour=room=>(room.status==='private'||room.status==='commons')?colours.get(room.owner):undefined;
  const signature=JSON.stringify(rooms.map(room=>[room.id,room.name,roomColour(room),room.exits.map(exit=>exit.id)]));
  if(atlasLayoutSignature!==signature){
    atlasLayoutSignature=signature;
    atlasPresenceSignature='';
    const {positions,adjacency,width,height}=atlasLayout(rooms);
    atlasPositions=positions;
    atlasSize={width,height};
    atlasGraph.style.width=width+'px';
    atlasGraph.style.height=height+'px';
    const svg=document.createElementNS(svgNS,'svg');
    svg.classList.add('atlas-links');
    svg.setAttribute('width',width);
    svg.setAttribute('height',height);
    svg.setAttribute('aria-hidden','true');
    const gradients=document.createElementNS(svgNS,'defs');
    svg.append(gradients);
    atlasEdges=[];
    for(const [id,neighbors] of adjacency)for(const target of neighbors){
      if(id>=target)continue;
      const from=positions.get(id),to=positions.get(target);
      const line=document.createElementNS(svgNS,'line');
      for(const [key,value] of Object.entries({x1:from.x,y1:from.y,x2:to.x,y2:to.y}))line.setAttribute(key,value);
      const fromColour=roomColour(byId.get(id)), toColour=roomColour(byId.get(target));
      if(fromColour&&toColour&&fromColour!==toColour){
        const gradient=document.createElementNS(svgNS,'linearGradient');
        gradient.id='atlas-route-colour-'+atlasEdges.length;
        gradient.setAttribute('gradientUnits','userSpaceOnUse');
        for(const [key,value] of Object.entries({x1:from.x,y1:from.y,x2:to.x,y2:to.y}))gradient.setAttribute(key,value);
        for(const [offset,colour] of [['0%',fromColour],['100%',toColour]]){
          const stop=document.createElementNS(svgNS,'stop');
          stop.setAttribute('offset',offset);
          stop.setAttribute('stop-color',colour);
          gradient.append(stop);
        }
        gradients.append(gradient);
        line.style.stroke='url(#'+gradient.id+')';
      }else if(fromColour||toColour){
        line.style.stroke=fromColour||toColour;
      }
      svg.append(line);atlasEdges.push({id,target,line});
      const outward=byId.get(id).exits.some(exit=>exit.id===target);
      const inward=byId.get(target).exits.some(exit=>exit.id===id);
      if(outward!==inward){
        const start=outward?from:to, end=outward?to:from;
        const x=(start.x+end.x)/2,y=(start.y+end.y)/2;
        const angle=Math.atan2(end.y-start.y,end.x-start.x)*180/Math.PI;
        const arrow=document.createElementNS(svgNS,'polygon');
        arrow.setAttribute('points','9,0 -6,-5 -6,5');
        arrow.setAttribute('transform','translate('+x+' '+y+') rotate('+angle+')');
        arrow.style.fill=(outward?toColour||fromColour:fromColour||toColour)||'var(--green)';
        svg.append(arrow);
      }
    }
    atlasButtons=new Map();
    const cards=rooms.map(room=>{
      const card=node('button',undefined,'atlas-room');
      card.type='button';
      card.classList.toggle('atlas-hall',room.id==='hall');
      card.classList.toggle('atlas-home',atlasStartingRoom(room));
      const colour=roomColour(room);
      if(colour){
        card.classList.add('atlas-owned');
        card.style.setProperty('--atlas-owner',colour);
      }
      const point=positions.get(room.id);
      card.style.left=point.x-86+'px';
      card.style.top=point.y-26+'px';
      card.append(node('span',room.name));
      const badge=node('span',undefined,'atlas-count');
      const icon=document.createElementNS(svgNS,'svg');
      icon.setAttribute('viewBox','0 0 24 24');
      icon.setAttribute('aria-hidden','true');
      const shape=document.createElementNS(svgNS,'path');
      shape.setAttribute('d','M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0 2c-5 0-8 2.4-8 5v1h16v-1c0-2.6-3-5-8-5Z');
      icon.append(shape);
      const count=node('span');
      badge.append(icon,count);
      const pin=node('span','◆','atlas-pin');pin.hidden=true;pin.setAttribute('aria-hidden','true');
      card.append(badge,pin);
      card.onclick=()=>{atlasRoom=atlasRoom===room.id?null:room.id;renderMap();};
      atlasButtons.set(room.id,{card,count,badge,pin});
      return card;
    });
    atlasGraph.replaceChildren(svg,...cards);
    sizeAtlas();
  }
  if(!byId.has(atlasRoom))atlasRoom=null;
  for(const {id,target,line} of atlasEdges)line.classList.toggle('is-highlighted',
    (atlasRoom||state.room.id)===id||(atlasRoom||state.room.id)===target);
  const presenceSignature=JSON.stringify([state.world_id,state.room.id,state.teacher,atlasRoom,available,adminMapMode,state.map_pins,
    online.map(player=>[player.id,atlasPlayerName(player.id),player.room]),byId.get(atlasRoom)]);
  if(atlasPresenceSignature===presenceSignature)return;
  atlasPresenceSignature=presenceSignature;
  for(const [id,{card,count,badge,pin}] of atlasButtons){
    const total=occupants.get(id)?.length||0;
    count.textContent=total;
    badge.hidden=!available;
    badge.classList.toggle('is-occupied',total>0);
    pin.hidden=adminMapMode||!state.map_pins?.includes(id);
    card.classList.toggle('is-here',id===state.room.id);
    card.setAttribute('aria-pressed',String(id===atlasRoom));
    card.setAttribute('aria-label',byId.get(id).name+(available?', '+total+(total===1?' player':' players'):'')+(id===state.room.id?', you are here':'')+(!pin.hidden?', pinned':''));
  }
  $('map-online-count').textContent=available?'('+online.length+')':'';
  $('map-online').replaceChildren(...online.map(player=>node('li',atlasPlayerName(player.id)+(player.id===state.user?' (you)':''))));
  if(!online.length)$('map-online').append(node('li',available?'Nobody is active.':'Presence is unavailable.'));
  renderAtlasDetails(byId,occupants,available);
}

$('map-open').onclick=()=>{
  $('map-feedback').textContent='';
  $('map-dialog').showModal();
  atlasRoom=null;
  renderMap();
  centerAtlas();
};
$('map-close').onclick=()=>$('map-dialog').close();
$('map-zoom-out').onclick=()=>zoomAtlas(1/1.25);
$('map-zoom-in').onclick=()=>zoomAtlas(1.25);
$('map-center').onclick=()=>{atlasRoom=state.room.id;renderMap();centerAtlas();};
$('map-dialog').addEventListener('close',()=>{adminMapMode=null;});
atlasViewport.addEventListener('wheel',event=>{
  if(event.ctrlKey||event.metaKey)return;
  event.preventDefault();
  const bounds=atlasViewport.getBoundingClientRect();
  zoomAtlas(event.deltaY<0?1.12:1/1.12,event.clientX-bounds.left,event.clientY-bounds.top);
},{passive:false});

let atlasDrag=null, suppressAtlasClick=false;
atlasViewport.addEventListener('pointerdown',event=>{
  if(event.pointerType==='touch'||event.button!==0)return;
  suppressAtlasClick=false;
  atlasDrag={id:event.pointerId,x:event.clientX,y:event.clientY,left:atlasViewport.scrollLeft,top:atlasViewport.scrollTop};
});
atlasViewport.addEventListener('pointermove',event=>{
  if(atlasDrag?.id!==event.pointerId)return;
  const dx=event.clientX-atlasDrag.x,dy=event.clientY-atlasDrag.y;
  if(!suppressAtlasClick&&Math.hypot(dx,dy)<5)return;
  suppressAtlasClick=true;
  atlasViewport.setPointerCapture(event.pointerId);
  atlasViewport.classList.add('is-dragging');
  atlasViewport.scrollTo(atlasDrag.left-dx,atlasDrag.top-dy);
});
function endAtlasDrag(event){
  if(atlasDrag?.id!==event.pointerId)return;
  atlasDrag=null;
  atlasViewport.classList.remove('is-dragging');
}
window.addEventListener('pointerup',endAtlasDrag);
window.addEventListener('pointercancel',endAtlasDrag);
atlasViewport.addEventListener('click',event=>{
  if(!suppressAtlasClick||event.detail===0)return;
  suppressAtlasClick=false;
  event.stopPropagation();
  event.preventDefault();
},true);
$('rename-room').onclick=()=>{
  $('rename-name').value=state.room.name;
  $('rename-dialog').showModal();
};
$('rename-cancel').onclick=()=>$('rename-dialog').close();
$('rename-form').onsubmit=event=>{
  event.preventDefault();
  $('rename-dialog').close();
  send('rename this room to '+$('rename-name').value.trim());
};
oracleButton.onclick=()=>send('consult the oracle');
let questSignature;
function prepareUse(prefix) {
  const command=$('command');
  command.value=prefix.trimEnd()+' ';
  command.focus();
  command.setSelectionRange(command.value.length,command.value.length);
}

function renderMagic(magic, roomId, community) {
  if (!magic) return;
  const craft = node('div', '∞  Everlasting Craft ');
  const craftUse = node('button', 'Use');
  craftUse.type = 'button';
  craftUse.setAttribute('aria-label', 'Use Everlasting Craft');
  craftUse.onclick = () => prepareUse('use magic to make a ');
  craft.append(craftUse);
  const makeItSo=node('div','∞  Make It So ');
  const makeItSoUse=node('button','Use');
  makeItSoUse.type='button';
  makeItSoUse.setAttribute('aria-label','Use Make It So');
  makeItSoUse.onclick=()=>prepareUse('Make it so... ');
  makeItSo.append(makeItSoUse);
  $('magic-status').replaceChildren(craft,makeItSo);
  if (magic.wisdom) {
    const wisdom = node('div', 'Regal Wisdom ');
    const use = node('button', 'Use');
    use.type = 'button';
    use.setAttribute('aria-label', 'Use Regal Wisdom');
    use.onclick = () => prepareUse('seek wisdom');
    wisdom.append(use);
    $('magic-status').append(wisdom);
  }
  for (const power of magic.powers || []) {
    const row = node('div', power.name + ' ');
    const use = node('button', 'Use');
    use.type = 'button';
    use.setAttribute('aria-label', 'Use ' + power.name);
    if (power.use) use.title = power.use;
    use.onclick = () => prepareUse(power.prompt_start || 'use ' + power.name + ' to ');
    row.append(use);
    $('magic-status').append(row);
  }
  placeOracleButton();
  const meter = $('spark-meter');
  meter.hidden=true;
  meter.replaceChildren();
  const quests = magic.quests || [];
  $('quests-count').textContent=quests.length;
  const signature = JSON.stringify([quests,community,roomId]);
  if (signature===questSignature) return;
  questSignature=signature;
  const open = new Set(Array.from($('quest-log').querySelectorAll('details[open]'), item=>item.dataset.quest));
  const existing = new Set(Array.from($('quest-log').querySelectorAll('details'), item=>item.dataset.quest));
  const available = community.filter(q=>q.status==='open'&&q.can_accept);
  const roomQuests=$('room-quests');
  roomQuests.hidden=!available.length;
  const offerings=available.map(q=>{
    const card=node('div',undefined,'quest');
    card.append(node('strong',q.title,'quest-title'));if(q.resident)card.append(node('small','From '+q.author,'quest-giver'));card.append(node('p',q.instructions));
    if (q.reward||q.power) card.append(node('p','Reward — '+[q.reward,q.power].filter(Boolean).join(' and ')));
    card.append(button('Accept quest','accept quest '+q.id,'Accept quest: '+q.title));
    return card;
  });
  roomQuests.replaceChildren(node('summary',available.length>1?'Quests available':'Quest available'),...offerings);
  if (!available.length) roomQuests.open=false;
  const entries = quests.map(quest=>{
    const section = node('details',undefined,'quest');
    section.dataset.quest=quest.id;
    section.open=open.has(quest.id)||(!existing.has(quest.id)&&!quest.completed);
    section.append(node('summary',quest.name+(quest.completed?' · Complete':'')));
    const checklist = node('ul',undefined,'quest-checklist');
    for (const material of quest.materials) {
      checklist.append(node('li',(material.found?'☑ ':'☐ ')+material.name+(material.found?'':' — '+material.hint)));
    }
    section.append(checklist);
    if (!quest.completed) {
      section.append(node('p','Craft at '+quest.workshop+'.'));
      if (quest.can_craft) section.append(button('Craft invention','craft invention'));
      const abandon=node('button','Abandon invention quest');abandon.onclick=()=>{if(confirm('Abandon '+quest.name+'? Its quest materials will be removed.'))send('abandon invention');};section.append(abandon);
    }
    return section;
  });
  for (const quest of community) {
    const section=node('details',undefined,'quest');
    section.dataset.quest=quest.id;
    section.open=open.has(quest.id);
    const status=quest.staged&&quest.status==='complete'&&!quest.learned?'In progress':{complete:'Complete',active:'In progress',open:'Available',unavailable:'Unavailable'}[quest.status];
    section.append(node('summary',quest.title+' · '+status),
      node('p','By '+(state.display_names?.[quest.author]||state.player_names?.[quest.author]||(quest.author===state.user?state.display_name:null)||quest.author)),node('p',quest.instructions));
    if (quest.reward||quest.power) section.append(node('p','Reward — '+[quest.reward,quest.power].filter(Boolean).join(quest.staged?' → ':' and ')));
    if (quest.status==='active' && quest.materials?.length) {
      const checklist=node('ul',undefined,'quest-checklist');
      for (const material of quest.materials) checklist.append(node('li',(material.found?'☑ ':'☐ ')+material.name+(material.found?'':' — '+material.hint)));
      section.append(checklist);
      if (quest.ready&&quest.can_claim!==false) section.append(button('Claim reward','claim quest '+quest.id,'Claim reward: '+quest.title));
      else if(quest.ready) section.append(node('p','Return to '+quest.author+' to collect your reward.'));
    }
    if (quest.objective && ['active','complete'].includes(quest.status)) {
      const steps=node('ul',undefined,'quest-checklist');
      steps.append(node('li',(quest.ready||quest.status==='complete'?'☑ ':'☐ ')+quest.instructions));
      section.append(steps);
      if (quest.status==='active'&&quest.ready) section.append(button('Claim reward','claim quest '+quest.id,'Claim reward: '+quest.title));
    }
    if (quest.conversation && ['active','complete'].includes(quest.status)) {
      const steps=node('ul',undefined,'quest-checklist');
      steps.append(node('li',(quest.learned?'☑':'☐')+' Speak to '+quest.conversation));
      section.append(steps);
    }
    if (quest.staged && quest.status==='complete') {
      const steps=node('ul',undefined,'quest-checklist');
      steps.append(node('li','☑ Claim the reward'),
        node('li',(quest.planted?'☑':'☐')+' Plant it in a room you own'),
        node('li',(quest.learned?'☑':'☐')+' Speak to the plant to learn '+quest.power));
      section.append(steps);
    }
    if (quest.status==='open') {
      section.append(node('p','Starts in '+quest.start_name+'.'));
      if (quest.can_accept) section.append(button('Accept quest','accept quest '+quest.id,'Accept quest: '+quest.title));
    }
    entries.push(section);
  }
  $('quest-log').replaceChildren(...(entries.length?entries:[node('p','Visit the Oracle Otter at Oracle Peak to receive a quest.')]));
}

function roomOptions(select, includeCurrent) {
  const rooms = [...state.directory].sort((a,b)=>a.name.localeCompare(b.name));
  select.replaceChildren(...rooms.filter(room=>includeCurrent||room.id!==state.room.id).map(room=>{
    const option=node('option',room.name);
    option.value=room.id;
    return option;
  }));
}
function openTeleporter() {
  roomOptions($('teleport-room'),false);
  $('teleport-dialog').showModal();
}
$('teleport-cancel').onclick=()=>$('teleport-dialog').close();
$('teleport-form').onsubmit=event=>{
  event.preventDefault();
  const option=$('teleport-room').selectedOptions[0];
  if (!option) return;
  $('teleport-dialog').close();
  send('teleport to '+option.value,'Use teleporter → '+option.textContent);
};
$('publish-quest').onclick=()=>{
  $('publish-form').reset();
  $('publish-dialog').showModal();
};
$('publish-cancel').onclick=()=>$('publish-dialog').close();
$('publish-form').onsubmit=event=>{
  event.preventDefault();
  const title=$('quest-title').value.trim().replaceAll('|',' ');
  const clue=$('quest-clue').value.trim().replace(/\s+/g,' ');
  if (!title||!clue) return;
  $('publish-dialog').close();
  send('design quest '+title+' | '+clue,'Publish quest: '+title);
};

$('account-name').onclick=()=>{$('new-display-name').value=state.display_name||state.username||state.user;$('account-error').textContent='';$('account-dialog').showModal();};
$('cancel-account').onclick=()=>$('account-dialog').close();
$('account-form').onsubmit=async event=>{
 event.preventDefault();
 try{await api('account-name',{display_name:$('new-display-name').value});$('account-dialog').close();render(await api('state'));}
 catch(error){$('account-error').textContent=error.message;}
};

function worldUrl(id,admin=false){
 const params=new URLSearchParams();
 if(id)params.set('class',id);
 if(admin)params.set('admin','1');
 return '/sundial/'+(params.size?'?'+params:'');
}
async function studioRequest(path,body){
 const response=await fetch('/web-hq/api/'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'});
 const result=await response.json();
 if(!response.ok)throw Error(result.error||'Studio could not complete the request.');
 return result;
}
async function loadStaffWorlds(){
 const me=await studioRequest('me');
 if(!['teacher','admin'].includes(me.user?.role))throw Error('Sign in with a Studio teacher or admin account.');
 const select=$('staff-world');
 const classes=[...me.classes].sort((a,b)=>a.name.localeCompare(b.name));
 if(!classId)classId=classes[0]?.id||null;
 select.replaceChildren(...classes.map(c=>Object.assign(node('option',c.name),{value:c.id})));
 if(classId)select.value=classId;
 select.hidden=classes.length<2;
 select.onchange=()=>location.assign(worldUrl(select.value,adminPage));
 return me;
}
$('admin-link').onclick=event=>{event.preventDefault();location.assign(worldUrl($('staff-world').value||classId,true));};
if(adminPage)void openWorldAdmin();
else void loadStaffWorlds().catch(()=>{});

async function openWorldAdmin(){
 const page=$('world-admin'), status=$('world-admin-status');
 page.hidden=false;document.title='Sundial administration';
 try{
  const me=await loadStaffWorlds();
  $('connection').textContent='Connected as '+me.user.name;
  $('back-to-world').href=worldUrl(classId);
  $('manage-students').href='/?'+new URLSearchParams({settings:'classes',...(classId?{class:classId}:{})});
  $('create-world').hidden=me.user.role!=='admin';
  $('create-world').onsubmit=async event=>{
   event.preventDefault();
   const form=event.currentTarget, submit=form.querySelector('button');
   if(!form.elements.name.value.trim())return;
   submit.disabled=true;
   try{
    const created=await studioRequest('classes',{name:form.elements.name.value.trim(),teacherIds:[me.user.id]});
    location.assign(worldUrl(created.id,true));
   }catch(error){status.textContent=error.message;submit.disabled=false;}
  };
  if(!classId){status.textContent='Choose or create a classroom to manage its world.';return;}
  const {users}=await studioRequest('classes/'+encodeURIComponent(classId)+'/roster');
  $('world-roster').replaceChildren(...users.map(user=>node('li',user.name+(user.disabled?' (archived)':''))));
  if(!users.length)$('world-roster').append(node('li','No pupils in this classroom yet.'));
  const students=users.filter(user=>!user.disabled);
  const studentSelect=$('map-student');
  $('teleport-student').hidden=!students.length;
  studentSelect.replaceChildren(...students.map(user=>Object.assign(node('option',user.name),{value:user.id})));
  function actionButton(label,change,confirmation=false){
   const control=node('button',label);control.type='button';
   control.onclick=async()=>{
    if(confirmation&&!confirm(label+'?'))return;
    control.disabled=true;
    try{
     const result=await api('admin-change',change);
     status.textContent=result.text;
     $('map-feedback').textContent=result.text;
     await refreshWorld();
    }catch(error){$('map-feedback').textContent=error.message;}
    finally{control.disabled=false;}
   };
   return control;
  }
  let worldRecords, snapshot;
  renderAdminRoom=(details,room)=>{
   if(adminMapMode==='teleport'){
    details.append(actionButton('Teleport student here',{
     action:'teleport_student',room:room.id,studentId:studentSelect.value
    }));
    return;
   }
   const roomRecord=worldRecords.rooms.find(item=>item.id===room.id);
   if(!roomRecord){
    details.append(actionButton('Restore starting room',{action:'restore_starting_room',room:room.id}));
    return;
   }
   const controls=node('div',undefined,'atlas-admin-controls');
   const action=(label,type,target,confirmation)=>actionButton(label,{action:type,room:room.id,target},confirmation);
   for(const [label,type] of [['Add room','add_room'],['Add object','add_object']]){
    const add=node('button',label);
    add.type='button';
    add.onclick=()=>{const name=prompt(label+' name')?.trim();if(name)action(label,type,name).click();};
    controls.append(add);
   }
   if(roomRecord.can_delete)controls.append(action('Delete room','delete_room','',true));
   if(me.user.role==='admin'&&roomRecord.roster_home)controls.append(action('Archive starting room','archive_starting_room','',true));
   for(const item of roomRecord.objects||[])controls.append(action('Delete '+item.name,'delete_object',item.id,true));
   for(const quest of worldRecords.quests.filter(quest=>quest.start===room.id||quest.room===room.id))
    controls.append(action('Delete quest: '+quest.title,'delete_quest',quest.id,true));
   details.append(controls);
  };
  studentSelect.onchange=()=>{atlasPresenceSignature='';renderMap();};
  function renderAdminMap(){
   const records=worldRecords.rooms;
   const names=new Map(records.map(room=>[room.id,room.name]));
   const directory=records.map(room=>({...room,exits:Object.entries(room.exits)
    .filter(([,id])=>names.has(id)).map(([label,id])=>({id,name:names.get(id)||label}))}));
   if(adminMapMode==='manage'&&me.user.role==='admin'){
    for(const room of worldRecords.archived_rooms||[])
     directory.push({...room,name:room.name+' (archived)',status:'archived',exits:[],created_at:0});
   }
   state={...snapshot,directory};
   atlasPresenceSignature='';
   renderMap();
  }
  async function refreshWorld(){
   [worldRecords,snapshot]=await Promise.all([api('admin-rooms'),api('state')]);
   if(adminMapMode)renderAdminMap();
  }
  async function openAdminMap(mode){
   status.textContent='';
   try{
    if(!snapshot)await refreshWorld();
    adminMapMode=mode;
    atlasRoom=snapshot.room.id;
    $('map-title').textContent=mode==='teleport'?'Teleport a student':'Rooms and quests';
    $('map-student-field').hidden=mode!=='teleport';
    $('map-feedback').textContent='';
    $('map-dialog').showModal();
    renderAdminMap();
    centerAtlas();
   }catch(error){status.textContent=error.message;}
  }
  $('teleport-student').onclick=()=>openAdminMap('teleport');
  $('manage-world-map').onclick=()=>openAdminMap('manage');
  const history=$('world-history');
  history.ontoggle=async()=>{
   if(!history.open)return;
   const list=$('world-history-list');list.replaceChildren(node('li','Loading history…'));
   try{
    const {history:entries}=await api('admin-change',{action:'world_history'});
    list.replaceChildren(...entries.map(entry=>{
     const row=node('li',entry.command+' · '+entry.actor+' · '+new Date(entry.at*1000).toLocaleString());
     const restore=node('button','Restore this version');restore.type='button';
     restore.onclick=async()=>{
      if(!confirm('Restore this earlier world version? Changes made since then will be rolled back.'))return;
      restore.disabled=true;
      try{
       const result=await api('admin-change',{action:'restore_world',history_id:entry.id,request_id:crypto.randomUUID()});
       status.textContent=result.text;history.open=false;await refreshWorld();
      }catch(error){status.textContent=error.message;restore.disabled=false;}
     };
     row.append(restore);return row;
    }));
    if(!entries.length)list.append(node('li','No saved changes yet.'));
   }catch(error){list.replaceChildren(node('li',error.message));}
  };
  await refreshWorld();status.textContent='';
 }catch(error){status.textContent=error.message;}
}
