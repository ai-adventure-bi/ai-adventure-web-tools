import {DraftThumbnail} from './website-lists.jsx';
import {Preview} from './preview.jsx';
import React,{useState,useEffect} from 'react';
import {createRoot} from 'react-dom/client';
import {api,post} from './api-client.mjs';
import {Management} from './management.jsx';
import {SelfAccount} from './self-account.jsx';
import {Button,Modal} from './dialog.jsx';
import './style.css';
import './lab-theme.css';

function SettingsPage({title,children}){
 return <main className="studio-settings-page">
  <header className="studio-settings-heading"><h1>{title}</h1><a className="button" href="/">Back to Studio</a></header>
  <section className="studio-settings-content" aria-label={title}>{children}</section>
 </main>;
}

function Settings({initialTab,onClose,onSignedOut}){
 const [me,setMe]=useState(null),[error,setError]=useState('');
 const refresh=async()=>{setMe(await api('/me'));};
 useEffect(()=>{api('/me').then(setMe).catch(e=>setError(e.message));},[]);
 if(!me)return <Modal title="Studio settings" onClose={onClose}><p role="status">{error||'Loading settings…'}</p></Modal>;
 if(me.user.role==='student')return <SelfAccount user={me.user} post={post} Modal={SettingsPage} onClose={onClose} onSaved={refresh} onPasswordChanged={onSignedOut}/>;
 return <Management me={me} api={api} post={post} Modal={Modal} Layout={SettingsPage} Button={Button} initialTab={initialTab} onClose={onClose} onRefresh={refresh} onPasswordChanged={onSignedOut}/>;
}

export function openSettings(initialTab){
 const host=document.createElement('div');
 document.querySelector('.studio-home').replaceWith(host);
 document.title='Studio Settings | AI Adventure Studio';
 const root=createRoot(host);
 function close(){location.replace('/');}
 root.render(<Settings initialTab={initialTab} onClose={close} onSignedOut={close}/>);
}

export function mountDraftPreview(host,id){
 const root=createRoot(host);
 root.render(<DraftThumbnail id={id} api={api} Preview={Preview}/>);
 return ()=>root.unmount();
}
