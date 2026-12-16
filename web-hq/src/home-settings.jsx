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

function Settings({initialTab,onClose,onChanged,onSignedOut}){
 const [me,setMe]=useState(null),[error,setError]=useState('');
 const refresh=async()=>{setMe(await api('/me'));onChanged();};
 useEffect(()=>{api('/me').then(setMe).catch(e=>setError(e.message));},[]);
 if(!me)return <Modal title="Studio settings" onClose={onClose}><p role="status">{error||'Loading settings…'}</p></Modal>;
 if(me.user.role==='student')return <SelfAccount user={me.user} post={post} Modal={Modal} onClose={onClose} onSaved={refresh} onPasswordChanged={onSignedOut}/>;
 return <Management me={me} api={api} post={post} Modal={Modal} Button={Button} initialTab={initialTab} onClose={onClose} onRefresh={refresh} onPasswordChanged={onSignedOut}/>;
}

export function openSettings(initialTab,onChanged){
 const host=document.createElement('div');
 document.body.append(host);
 const root=createRoot(host);
 function close(){root.unmount();host.remove();}
 root.render(<Settings initialTab={initialTab} onClose={close} onChanged={onChanged} onSignedOut={()=>{close();onChanged();}}/>);
}

export function mountDraftPreview(host,id){
 const root=createRoot(host);
 root.render(<DraftThumbnail id={id} api={api} Preview={Preview}/>);
 return ()=>root.unmount();
}
