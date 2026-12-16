import {Pencil} from 'lucide-react';
import {StudioPolicy} from './studio-policy.jsx';
import React,{useState,useEffect,useRef} from 'react';

export function Management({me,api,post,Modal,Button,onClose,onRefresh,onPasswordChanged,initialTab='classes'}){
 const admin=me.user.role==='admin';
 const [tab,setTab]=useState(initialTab),[cid,setCid]=useState(me.classes[0]?.id||''),[roster,setRoster]=useState([]),[staff,setStaff]=useState([]),[edit,setEdit]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true);const loadId=useRef(0);const [checks,setChecks]=useState({});
 async function load(){const request=++loadId.current;setLoading(true);try{const results=await Promise.all([cid?api(`/classes/${cid}/roster`):Promise.resolve({users:[]}),admin?api('/staff'):Promise.resolve({users:[]})]);if(request!==loadId.current)return;setRoster(results[0].users);setStaff(results[1].users);}finally{if(request===loadId.current)setLoading(false);}}
 useEffect(()=>{setError('');load().catch(e=>setError(e.message));return()=>{loadId.current++;};},[cid]);
 async function run(fn){setBusy(true);setError('');setNotice('');try{const result=await fn();if(result==='signed-out')return;await load();await onRefresh();setNotice(result||'Saved.');}catch(e){setError(e.message);}finally{setBusy(false);}}
 const field=(name,label,type='text',value='',required=true)=><label>{label}<input name={name} type={type} defaultValue={value} required={required} autoComplete={type==='password'?'new-password':'off'} maxLength={name==='name'?80:100}/></label>;
 const form=(title,path,children,extra={})=><form className="add-student" onSubmit={e=>{e.preventDefault();const f=e.currentTarget,b={...Object.fromEntries(new FormData(f)),...extra};if(f.querySelector('[name=teacherIds]'))b.teacherIds=new FormData(f).getAll('teacherIds');if(f.elements.shared)b.shared=f.elements.shared.checked;run(async()=>{await post(path,b);if(path.endsWith('/key'))setChecks(old=>{const next={...old};delete next[path.split('/')[2]];return next;});if(path===`/users/${me.user.id}/password`){onPasswordChanged();return 'signed-out';}if(['/staff','/schools','/classes'].includes(path)||path.endsWith('/students'))f.reset();});}}><h3>{title}</h3><div className="form-grid">{children}</div><Button className="primary" disabled={busy}>Save</Button></form>;
 async function checkConnection(u){setChecks(old=>({...old,[u.id]:{state:'checking'}}));try{const result=await post('/users/'+u.id+'/heyotto-check');setChecks(old=>({...old,[u.id]:{state:'verified',at:result.checkedAt}}));}catch(e){setChecks(old=>({...old,[u.id]:{state:'failed',message:e.message}}));}}
 function updateRoster(id,changes){
  const update=rows=>rows.map(row=>row.id===id?{...row,...changes}:row);
  setRoster(update);setStaff(update);void onRefresh().catch(e=>setError(e.message));
 }
 const [archive,setArchive]=useState(false),dragging=useRef(null);
 const active=roster.filter(u=>!u.disabled);
 function move(from,to){
  const ids=active.map(u=>u.id),start=ids.indexOf(from),end=ids.indexOf(to);
  if(busy||start<0||end<0||start===end)return;
  ids.splice(end,0,...ids.splice(start,1));
  void run(()=>post(`/classes/${cid}/roster-order`,{ids}));
 }
 function studentAction(u,action){
  if(action==='delete-student'&&!confirm(`Permanently delete ${u.name} and their Studio creations? This cannot be undone.`))return;
  void run(async()=>{await post(`/users/${u.id}/${action}`,action==='delete-student'?{confirmDelete:true}:{});setEdit(null);});
 }
 const accountRows=(users,classroom=false)=><div className="roster">{users.map((u,index)=><div className="roster-row" key={u.id}
 onDragOver={classroom&&!archive?e=>{if(dragging.current)e.preventDefault();}:undefined}
 onDrop={classroom&&!archive?e=>{e.preventDefault();move(dragging.current,u.id);dragging.current=null;}:undefined}>
 {classroom&&!archive&&<span className="roster-reorder">
  <span draggable={!busy} className="roster-drag" title="Drag to reorder" aria-hidden="true" onDragStart={e=>{dragging.current=u.id;e.dataTransfer.setData('text/plain',u.id);}} onDragEnd={()=>{dragging.current=null;}}>⠿</span>
  <button type="button" aria-label={'Move '+u.name+' up'} disabled={busy||index===0} onClick={()=>move(u.id,users[index-1]?.id)}>↑</button>
  <button type="button" aria-label={'Move '+u.name+' down'} disabled={busy||index===users.length-1} onClick={()=>move(u.id,users[index+1]?.id)}>↓</button>
 </span>}<RosterName account={u} post={post} onSaved={updateRoster}/>{u.role==='student'&&<span className={'heyotto-roster '+(checks[u.id]?.state==='verified'?'verified':u.keySaved?'saved':'missing')} title={checks[u.id]?.message||'A saved key is not proof that the provider is currently available.'}>{checks[u.id]?.state==='verified'?'HeyOtto verified':checks[u.id]?.state==='failed'?'HeyOtto check failed':checks[u.id]?.state==='checking'?'Checking…':u.keySaved?'HeyOtto key saved':'No HeyOtto key'}</span>}{u.role==='student'&&!u.disabled&&!u.keySaved&&<RosterKey account={u} post={post} onSaved={updateRoster}/>}{u.role==='student'&&u.keySaved&&!u.disabled&&<Button disabled={checks[u.id]?.state==='checking'} onClick={()=>{if(confirm('Check this account with a short HeyOtto request? This may use a small amount of credit.'))checkConnection(u);}}>Check connection</Button>}<Button onClick={()=>setEdit(u)}>Edit account</Button>{classroom&&(u.disabled?<><Button disabled={busy} onClick={()=>studentAction(u,'restore-student')}>Restore</Button><Button disabled={busy} onClick={()=>studentAction(u,'delete-student')}>Delete permanently</Button></>:<Button disabled={busy} onClick={()=>studentAction(u,'archive')}>Archive</Button>)}</div>)}</div>;
 const assignments=(c={})=><><fieldset className="teacher-choices"><legend>Teachers</legend>{staff.filter(u=>!u.disabled||(c.teacherIds||[c.teacher]).includes(u.id)).map(u=><label key={u.id}><input type="checkbox" name="teacherIds" value={u.id} defaultChecked={(c.teacherIds||[c.teacher||me.user.id]).includes(u.id)} disabled={u.disabled}/> {u.name} ({u.role}){u.disabled?' · disabled':''}</label>)}</fieldset></>;;
 return <Modal title={admin?'Studio settings':'My classrooms'} onClose={onClose} wide><div className="toolbar-actions">{[['classes','Classrooms'],['tools','Classroom tool access'],...(admin?[['staff','Staff']]:[]),['account','My account']].map(([id,label])=><Button key={id} className={tab===id?'primary':''} onClick={()=>setTab(id)}>{label}</Button>)}</div>{error&&<p className="error-box" role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
 {['classes','tools'].includes(tab)&&<label>Classroom / school<select value={cid} disabled={busy} onChange={e=>{setEdit(null);setArchive(false);setCid(e.target.value);}}><option value="">Choose a classroom</option>{me.classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
 {tab==='tools'&&me.classes.filter(c=>c.id===cid).map(c=><StudioPolicy key={c.id} classroom={c} api={api} post={post}/>)}
 {tab==='classes'&&<>{cid&&<React.Fragment key={cid}>
  <div className="toolbar-actions" aria-label="Student roster"><Button type="button" aria-pressed={!archive} className={!archive?'primary':''} onClick={()=>setArchive(false)}>Current students</Button><Button type="button" aria-pressed={archive} className={archive?'primary':''} onClick={()=>setArchive(true)}>Archive</Button></div>
  {loading?<p role="status">Loading students…</p>:accountRows(archive?roster.filter(u=>u.disabled):active,true)}
  <StudentSetup cid={cid} Button={Button} busy={busy} post={post} run={run}/>
  {admin&&me.classes.filter(c=>c.id===cid).map(c=><section key={c.id}>{form('Classroom settings',`/classes/${cid}`,<>{field('name','School / classroom name','text',c.name)}{assignments(c)}</>)}</section>)}
 </React.Fragment>}{admin&&form('Create a school classroom','/classes',<>{field('name','School / classroom name')}{assignments()}</>)}</>}
 {tab==='staff'&&<>{loading?<p role="status">Loading staff…</p>:accountRows(staff)}{form('Add a teacher or admin','/staff',<>{field('name','Name')}{field('username','Username')}{field('password','Password','password')}<label>Role<select name="role"><option value="teacher">Teacher</option><option value="admin">Admin</option></select></label></>)}</>}
 {tab==='account'&&accountRows([me.user])}
 {edit&&<Modal title={`Account · ${edit.name}`} onClose={()=>setEdit(null)} wide>{error&&<p className="error-box" role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}<p>{edit.role==='student'?`Permanent ID / login: ${edit.permanentId}`:'Changing a username keeps the same websites and HeyOtto connection.'}</p><div className="account-editor-grid">{form('Name and login',`/users/${edit.id}`,<>{field('name','Name','text',edit.name)}{edit.role!=='student'&&field('username','Username','text',edit.username)}{admin&&edit.role!=='student'&&<label>Role<select name="role" defaultValue={edit.role}><option value="teacher">Teacher</option><option value="admin">Admin</option></select></label>}</>)}{form('Change password',`/users/${edit.id}/password`,<>{edit.id===me.user.id&&field('currentPassword','Current password','password')}{field('password','New password','password')}</>)}{form('HeyOtto connection',`/users/${edit.id}/key`,field('key','API key','password'))}</div>{edit.role!=='student'&&edit.id!==me.user.id&&<Button disabled={busy} onClick={()=>run(async()=>{await post(`/users/${edit.id}/disabled`,{disabled:!edit.disabled});setEdit(null);})}>{edit.disabled?'Enable account':'Disable account'}</Button>}</Modal>}
 </Modal>;
}

function RosterName({account,post,onSaved}){
 const [editing,setEditing]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function save(event){
  event.preventDefault();
  const name=new FormData(event.currentTarget).get('name').trim();
  if(!name){setError('Enter a display name.');return;}
  if(name===account.name){setEditing(false);return;}
  setBusy(true);setError('');
  try{await post('/users/'+account.id,{name});onSaved(account.id,{name});setEditing(false);}
  catch(e){setError(e.message);}
  finally{setBusy(false);}
 }
 return <div className="roster-name">
  {editing?<form className="roster-quick-form" onSubmit={save}>
   <input name="name" aria-label={'Display name for '+account.username} defaultValue={account.name} autoFocus required maxLength={80} disabled={busy} onKeyDown={e=>{if(e.key==='Escape'&&!busy){e.stopPropagation();setEditing(false);setError('');}}}/>
   <button className="button" disabled={busy}>Save</button>
   <button className="button" type="button" disabled={busy} onClick={()=>{setEditing(false);setError('');}}>Cancel</button>
  </form>:<div className="roster-name-line"><strong>{account.name}</strong><button className="roster-pencil" type="button" aria-label={'Edit display name for '+account.username} onClick={()=>setEditing(true)}><Pencil size={14}/></button></div>}
  <small>{account.username} · {account.role}{account.disabled?' · disabled':''}</small>
  {error&&<small role="alert">{error}</small>}
 </div>;
}

function RosterKey({account,post,onSaved}){
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 async function save(event){
  event.preventDefault();
  const form=event.currentTarget,key=new FormData(form).get('key').trim();
  setBusy(true);setError('');
  try{await post('/users/'+account.id+'/key',{key});form.reset();onSaved(account.id,{keySaved:true});}
  catch(e){setError(e.message);}
  finally{setBusy(false);}
 }
 return <div className="roster-key"><form className="roster-quick-form" onSubmit={save}>
  <input type="password" name="key" aria-label={'HeyOtto API key for '+account.username} placeholder="Paste API key" autoComplete="off" required minLength={8} maxLength={1000} disabled={busy}/>
  <button className="button" disabled={busy}>{busy?'Saving…':'Save key'}</button>
 </form>{error&&<small role="alert">{error}</small>}</div>;
}

function StudentSetup({cid,Button,busy,post,run}){
 const [batch,setBatch]=useState(false);
 const [prefix,setPrefix]=useState(''),[start,setStart]=useState('1'),[count,setCount]=useState('8');
 const validRange=/^[a-z][a-z0-9._-]*$/i.test(prefix.trim())&&Number.isInteger(Number(start))&&Number(start)>=1&&Number(start)<=9999&&Number.isInteger(Number(count))&&Number(count)>=1&&Number(count)<=40;
 const first=prefix.trim().toLowerCase()+Number(start),last=prefix.trim().toLowerCase()+(Number(start)+Number(count)-1);
 return <details className="student-setup">
  <summary>Add students</summary>
  <div className="toolbar-actions" aria-label="Student setup mode">
   <Button type="button" aria-pressed={!batch} className={!batch?'primary':''} disabled={busy} onClick={()=>setBatch(false)}>One student</Button>
   <Button type="button" aria-pressed={batch} className={batch?'primary':''} disabled={busy} onClick={()=>setBatch(true)}>Batch setup</Button>
  </div>
  <form key={String(batch)} onSubmit={e=>{
   e.preventDefault();
   const form=e.currentTarget;
   const values=Object.fromEntries(new FormData(form));
   run(async()=>{
    const result=await post(`/classes/${cid}/${batch?'student-batch':'students'}`,batch?{...values,start:Number(start),count:Number(count)}:values);
    form.reset();
    if(batch)return `${result.created} students added. Set names and HeyOtto keys directly in the roster.`;
    return result.keySaved===false?'Student added. The HeyOtto key could not be saved. Use Edit account to retry.':'Student added.';
   });
  }}>
   <fieldset disabled={busy}>
    <div className="form-grid">
     {batch?<><label>School prefix<input name="prefix" placeholder="thomas" value={prefix} onChange={e=>setPrefix(e.target.value)} maxLength={40} required/></label>
      <label>Number of students<input name="count" type="number" min="1" max="40" value={count} onChange={e=>setCount(e.target.value)} required/></label>
      <label>Start numbering at<input name="start" type="number" min="1" max="9999" value={start} onChange={e=>setStart(e.target.value)} required/></label></>:<>
      <label>Name<input name="name" maxLength={80} required/></label>
      <label>Permanent ID / login<input name="permanentId" maxLength={80} required autoCapitalize="none" spellCheck={false}/></label>
     </>}
     <label>{batch?'Batch password':'Password'}<input name="password" type="password" autoComplete="new-password" minLength={8} maxLength={100} required/></label>
     {!batch&&<label>HeyOtto API key (optional)<input name="key" type="password" autoComplete="off" minLength={8} maxLength={1000}/></label>}
    </div>
    {batch&&<p className="student-batch-preview">{validRange?(first===last?first:`${first} to ${last}`):'Enter a prefix and student count to preview the logins.'}</p>}
    <Button className="primary" disabled={busy||(batch&&!validRange)}>{busy?'Adding…':batch?'Create student accounts':'Add student'}</Button>
   </fieldset>
  </form>
 </details>;
}

export function Community({slug,api,go,SiteCard,me,onSetup,refreshKey,ownClassId}){
 const [data,setData]=useState(null),[error,setError]=useState('');
 useEffect(()=>{setData(null);setError('');let stop=false;api('/community'+(slug?'/'+slug:'?exclude='+encodeURIComponent(ownClassId||''))).then(d=>!stop&&setData(d)).catch(e=>!stop&&setError(e.message));return()=>{stop=true;};},[slug,refreshKey,ownClassId]);
 return <main className="gallery-layout"><section className="gallery-hero"><div><h1>{data?.school?.name||'Other schools'}</h1><p>{data?.school?.description||'Visit other schools’ club websites. Each classroom is one school.'}</p></div>{slug&&<button className="button" onClick={()=>go('/community')}>All schools</button>}</section>{error&&<p className="error-box">{error}</p>}{!data&&!error&&<p>Loading…</p>}{data&&!slug&&<div className="site-grid">{data.schools.map(s=><button className="make-card" key={s.id} onClick={()=>go('/school/'+s.slug)}><strong>{s.name}</strong><span>{s.description}</span><span>{s.count} published websites →</span></button>)}{!data.schools.length&&<section className="empty-state"><h2>No shared schools yet</h2><p>This page shows other school classrooms that have enabled sharing in this Studio. Your own classroom is under Class websites.</p><p>{me.role==='admin'?'Open Settings → Classrooms and enable sharing, then select the websites each school has agreed to share.':'A teacher or admin can enable sharing in the classroom’s settings.'}</p>{me.role!=='student'&&<button className="button primary" onClick={onSetup}>Open classroom settings</button>}</section>}</div>}{data&&slug&&<div className="site-grid">{data.projects.map(p=><div key={p.id}><SiteCard project={p} classSlug={p.classSlug} me={me} community onRefresh={()=>{}}/></div>)}{!data.projects.length&&<p>This school has not selected any published websites to share yet.</p>}</div>}</main>;
}
