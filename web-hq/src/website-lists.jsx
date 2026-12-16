import React,{useState,useEffect,useRef} from 'react';
import {withBase} from './base-path.mjs';

export function CodeViewer({path,api,Modal,onClose,Preview}){
 const [site,setSite]=useState(null),[error,setError]=useState(''),[file,setFile]=useState('source'),[notice,setNotice]=useState('');const code=useRef();
 useEffect(()=>{api(path).then(d=>setSite(d.site)).catch(e=>setError(e.message));},[path]);
 async function copy(){try{await navigator.clipboard.writeText(file==='css'?site.css:site.source);setNotice('Code copied.');}catch{code.current?.focus();code.current?.select();setNotice('Code selected. Use Copy on your device.');}}
 return <Modal title={site?'Code · '+site.title:'Website code'} onClose={onClose} wide><p>Read and copy this code. Changes here cannot edit the original website.</p>{error&&<p className="error-box">{error}</p>}{site&&<><div className="toolbar-actions">{Preview&&<button className="button" onClick={()=>setFile('preview')}>Preview website</button>}<button className="button" onClick={()=>setFile('source')}>{site.kind==='html'?'index.html':'App.jsx'}</button><button className="button" onClick={()=>setFile('css')}>styles.css</button><button className="button primary" disabled={file==='preview'} onClick={copy}>Copy {file==='css'?'CSS':'code'}</button></div>{file==='preview'&&Preview?<div className="shared-site-preview"><Preview source={site.source} css={site.css} kind={site.kind} title={site.title}/></div>:<textarea className="shared-code" aria-label="Read-only website code" readOnly ref={code} value={file==='css'?site.css:site.source}/>} {notice&&<p role="status">{notice}</p>}</>}</Modal>;
}
export function DraftThumbnail({id,api,Preview}){
 const ref=useRef(null);
 const [site,setSite]=useState(null);
 useEffect(()=>{
  let active=true;
  const load=()=>api('/drafts/'+encodeURIComponent(id)).then(d=>{if(active)setSite(d.site);}).catch(()=>{});
  if(typeof IntersectionObserver==='undefined'){load();return()=>{active=false;};}
  const observer=new IntersectionObserver(entries=>{
   if(entries.some(entry=>entry.isIntersecting)){observer.disconnect();load();}
  });
  observer.observe(ref.current);
  return()=>{active=false;observer.disconnect();};
 },[id,api]);
 return <div ref={ref} className="personal-draft-thumbnail" aria-hidden="true" inert="">
  {site&&<Preview miniature source={site.source} css={site.css} kind={site.kind} title={site.title}/>}
 </div>;
}
function WebsiteRows({projects,me,api,post,go,Modal,onRefresh,Preview,gallery=false}){
 const [code,setCode]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(''),[deleting,setDeleting]=useState(null);
 async function trash(p,trashed){if(trashed&&!confirm(`Move “${p.title}” to trash? It will be taken offline. You can restore it later.`))return;setBusy(p.id);setError('');try{await post(`/projects/${p.id}/trash`,{trashed});await onRefresh();}catch(e){setError(e.message);}finally{setBusy('');}}
 async function permanentlyDelete(){if(!deleting)return;setBusy(deleting.id);setError('');try{await post(`/projects/${deleting.id}/delete`,{confirmDelete:true});setDeleting(null);await onRefresh();}catch(e){setError(e.message);}finally{setBusy('');}}
 return <>{error&&<p className="error-box">{error}</p>}<div className={gallery?'site-grid personal-site-grid':'website-rows'}>{projects.map(p=>{
 const canVisitUpdatedDraft=gallery&&!p.trashed&&p.owner===me.id&&p.published_id&&p.has_draft_update;
 const visit=p.published_id?`/c/${p.classSlug}/${p.slug}`:'/draft/'+p.id;
 const visitAction=!p.trashed&&(p.published_id||gallery)&&(
  <button className="button" onClick={()=>go(visit)}>{p.published_id?(gallery?'Visit live':'Visit'):'Visit draft'}</button>
 );
 const draftAction=canVisitUpdatedDraft&&<button className="button" onClick={()=>go('/draft/'+p.id)}>Visit draft</button>;
 const editAction=!p.trashed&&p.owner===me.id&&<button className="button primary" onClick={()=>go('/studio/'+p.id)}>Edit</button>;
 const fileActions=<>
  <button className="button" onClick={()=>setCode('/projects/'+p.id+'/inspect')}>View {p.trashed?'saved':'draft'} code</button>
  <button className="button" disabled={busy===p.id} onClick={()=>trash(p,!p.trashed)}>{p.trashed?'Restore to drafts':'Move to trash'}</button>
  {!!p.trashed&&<button className="button" disabled={busy===p.id} onClick={()=>setDeleting(p)}>Delete permanently</button>}
 </>;
 return <article className={gallery?`site-card ${p.colour}`:'website-row'} key={p.id}>
 {gallery&&<div className="card-window">
  <div className={`card-placeholder ${p.colour}`}><strong>{p.title}</strong><small>{p.published_id?'Published website':'Private draft'}</small></div>
  {p.published_id&&p.has_thumbnail?<img className="site-thumbnail" src={withBase(`/api/thumbnails/${p.id}/${p.published_id}`)} alt="" loading="lazy" onError={e=>{e.currentTarget.hidden=true;}}/>:!p.published_id&&<DraftThumbnail id={p.id} api={api} Preview={Preview}/>}
  <button className="window-hit" aria-label={`Visit ${p.title}${p.published_id?'':' draft'}`} onClick={()=>go(visit)}><span>{p.published_id?'Visit website':'Visit draft'}</span></button>
 </div>}
 <div className={gallery?'card-details':undefined}><div><h3>{p.title}</h3><p>{p.className} · {p.trashed?'In trash':p.pending_review_id?(p.published_id?'Published · update waiting for approval':'Waiting for teacher approval'):p.published_id?'Published':'Draft'}</p></div>
 {gallery?<div className="personal-card-actions">
  <div className="personal-card-main-actions">{editAction}{visitAction}{draftAction}</div>
  <details className="personal-card-more">
   <summary>More actions</summary>
   <div className="personal-card-extra-actions">{fileActions}</div>
  </details>
 </div>:<div className="toolbar-actions">{visitAction}{draftAction}{editAction}{fileActions}</div>}
 </div></article>;})}</div>{!projects.length&&<p className="empty-state">No websites here yet.</p>}{deleting&&<Modal title="Delete website permanently?" onClose={()=>{if(!busy)setDeleting(null);}}><p>Delete <strong>{deleting.title}</strong>, including its code, uploads, history and leaderboard scores?</p><p>This cannot be undone. Its current and previous addresses become available for new websites, so old links could lead to a different website later.</p>{error&&<p className="error-box">{error}</p>}<div className="modal-actions"><button className="button" disabled={!!busy} onClick={()=>setDeleting(null)}>Keep website</button><button className="button primary" disabled={!!busy} onClick={permanentlyDelete}>{busy?'Deleting…':'Delete permanently'}</button></div></Modal>}{code&&<CodeViewer Preview={Preview} path={code} api={api} Modal={Modal} onClose={()=>setCode(null)}/>}</>;
}
export function PersonalSites({me,classId,setClassId,api,post,go,Modal,NewProject,Preview}){
 const [projects,setProjects]=useState([]),[error,setError]=useState(''),[trash,setTrash]=useState(false),[create,setCreate]=useState(false);
 async function load(){setProjects((await api('/my-projects')).projects);}useEffect(()=>{load().catch(e=>setError(e.message));},[me.user.id]);
 const shown=projects.filter(p=>!!p.trashed===trash);
 return <main className="gallery-layout"><section className="gallery-hero"><div><h1>{trash?'My trash':'My websites'}</h1><p>{trash?'Restore a website to keep working on it, or delete it permanently. Restored sites are private drafts.':'Your published websites and private drafts.'}</p></div><button className="button" onClick={()=>setTrash(!trash)}>{trash?'Back to my websites':`Trash (${projects.filter(p=>p.trashed).length})`}</button></section>{!trash&&<div className="gallery-toolbar"><label>New website classroom<select aria-label="New website classroom" value={classId} onChange={e=>setClassId(e.target.value)}>{me.classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><button className="button primary" disabled={!classId} onClick={()=>setCreate(true)}>Create a website</button></div>}{error&&<p className="error-box">{error}</p>}{trash?<WebsiteRows Preview={Preview} projects={shown} me={me.user} api={api} post={post} go={go} Modal={Modal} onRefresh={load}/>:<>{[['Published',shown.filter(p=>p.published_id)],['Drafts',shown.filter(p=>!p.published_id)]].map(([title,items])=><section className="personal-group" key={title}><h2>{title} ({items.length})</h2><WebsiteRows gallery Preview={Preview} projects={items} me={me.user} api={api} post={post} go={go} Modal={Modal} onRefresh={load}/></section>)}</>}{create&&<NewProject classId={classId} onClose={()=>setCreate(false)}/>}</main>;
}
export function StudentSites({me,api,post,go,Modal,Preview}){
 const [cid,setCid]=useState(me.classes[0]?.id||''),[students,setStudents]=useState([]),[selected,setSelected]=useState(null),[data,setData]=useState(null),[error,setError]=useState('');
 useEffect(()=>{setSelected(null);setData(null);setError('');let stop=false;if(cid)api('/classes/'+cid+'/roster').then(d=>!stop&&setStudents(d.users)).catch(e=>!stop&&setError(e.message));return()=>{stop=true;};},[cid]);
 async function load(uid=selected){if(uid)setData(await api('/users/'+uid+'/projects'));}
 async function open(uid){setSelected(uid);setData(null);setError('');try{await load(uid);}catch(e){setError(e.message);}}
 return <main className="gallery-layout"><section className="gallery-hero"><div><h1>{data?data.user.name+'’s websites':'Students'}</h1><p>Published websites, private drafts and trash in your classrooms.</p></div>{selected?<button className="button" onClick={()=>{setSelected(null);setData(null);}}>Back to students</button>:<label>Classroom<select value={cid} onChange={e=>setCid(e.target.value)}>{me.classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}</section>{error&&<p className="error-box">{error}</p>}{!selected?<div className="website-rows">{students.map(u=><button className="website-row student-row" key={u.id} onClick={()=>open(u.id)}><strong>{u.name}</strong><span className={'heyotto-roster '+(u.keySaved?'saved':'missing')}>{u.keySaved?'HeyOtto key saved':'No HeyOtto key'}</span><span>{u.username} → View websites</span></button>)}{!students.length&&<p>No students in this classroom yet.</p>}</div>:data?<>{[['Published',data.projects.filter(p=>!p.trashed&&p.published_id)],['Drafts',data.projects.filter(p=>!p.trashed&&!p.published_id)],['Trash',data.projects.filter(p=>p.trashed)]].map(([title,items])=><section className="personal-group" key={title}><h2>{title} ({items.length})</h2><WebsiteRows projects={items} me={me.user} api={api} post={post} go={go} Modal={Modal} onRefresh={()=>load()}/></section>)}</>:!error&&<p>Loading websites…</p>}</main>;
}
