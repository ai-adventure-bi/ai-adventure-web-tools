import React,{useEffect,useRef,useState} from 'react';
import {api} from './api-client.mjs';
import {attachModel,attachedModel} from './ml-contract.mjs';

export function ModelPicker({projectId,source,kind,onChange,onPrompt}){
 const [open,setOpen]=useState(false),[models,setModels]=useState([]),[notice,setNotice]=useState('');
 const selected=attachedModel(source);
 async function choose(){setOpen(true);setNotice('Loading models…');try{const data=await api('/projects/'+projectId+'/ml-list');setModels(data.models);setNotice(data.models.length?'':'Train and save a model in Machine Learning Studio first.');}catch(e){setNotice(e.message);}}
 return <div className="ml-picker"><button type="button" className="button" onClick={()=>open?setOpen(false):choose()}>{selected?'AI model attached':'Attach AI model'}</button>{open&&<div className="ml-picker-panel"><strong>Use a trained model</strong><p>Choose a model, then save your draft. Its attachment is part of your website version.</p><p role="status">{notice}</p>{models.map(m=><button className="button" key={m.id} onClick={()=>{onChange(attachModel(source,kind,m.id));setOpen(false);onPrompt?.('Use my attached '+m.title+' '+m.mode+' model to make an interactive visualisation.');}}>{m.title} · {m.mode}</button>)}{selected&&<button className="button" onClick={()=>{onChange(attachModel(source,kind,null));setOpen(false);}}>Detach model</button>}<a href="/machine-learning/">Machine Learning Studio</a></div>}</div>;
}

export function ModelInput({projectId,modelId,published=false,reviewId,send}){
 const [meta,setMeta]=useState(null),[message,setMessage]=useState('Checking attached model…'),[active,setActive]=useState(false);
 const engine=useRef(null),job=useRef(0),alive=useRef(true),sound=useRef(null),busy=useRef(false),sendRef=useRef(send);sendRef.current=send;
 const path='/projects/'+projectId+'/ml-'+(reviewId?'review':published?'published':'draft')+(reviewId?'?review='+encodeURIComponent(reviewId):'');
 const checkPath=path+(reviewId?'&':'?')+'check=1';
 function stop(msg){job.current++;busy.current=false;const a=sound.current;sound.current=null;if(a){clearInterval(a.timer);a.source?.disconnect();a.stream?.getTracks().forEach(t=>t.stop());a.audio?.close().catch(()=>{});}sendRef.current(null);if(alive.current){setActive(false);if(msg)setMessage(msg);}}
 useEffect(()=>{alive.current=true;let gone=false;
  api(path).then(data=>{if(gone)return;if(data.id!==modelId)throw Error('Save your draft to activate this attachment.');setMeta(data);setMessage('Ready — choose an input to test your model.');}).catch(e=>{if(!gone)setMessage(e.message);});
  const hide=()=>{if(document.hidden)stop('Input stopped. Start again when ready.');};document.addEventListener('visibilitychange',hide);
  return()=>{gone=true;alive.current=false;document.removeEventListener('visibilitychange',hide);stop();engine.current?.model.dispose();engine.current=null;};
 },[path,modelId]);
 useEffect(()=>{if(!meta)return;let gone=false;const check=async()=>{try{const d=await api(checkPath+(sound.current?'&microphone=1':''));if(d.id!==modelId)throw Error('Model changed. Reload the preview.');}catch(e){if(!gone){stop(e.message);setMeta(null);}}};const timer=setInterval(check,5000);return()=>{gone=true;clearInterval(timer);};},[meta,path,modelId]);
 async function load(generation){
  if(engine.current)return engine.current;
  const lib=await import('../../ml-preview/neural-engine.js');
  const model=await lib.restoreNeural(meta.mode,meta.classes,meta.neural);
  if(!alive.current||job.current!==generation){model.dispose();throw Error('Input cancelled.');}
  return engine.current={lib,model};
 }
 async function publish(vector,loaded,generation){
  const result=await loaded.lib.predictNeural(loaded.model,vector);
  if(!result||!alive.current||generation!==job.current)return;
  const scores=result.scores.map(c=>({id:c.id,name:c.name,score:c.score}));
  sendRef.current({modelId:meta.id,modelName:meta.title,mode:meta.mode,scores,uncertain:result.uncertain});
  setMessage((result.uncertain?'Not sure: ':'Recognised: ')+scores[0].name+' '+Math.round(scores[0].score*100)+'%');
 }
 async function image(file){
  if(!meta||busy.current||!file)return;
  if(file.size>12*1024*1024||!/^image\/(jpeg|png|webp|gif|bmp|avif|heic|heif)$/.test(file.type)){setMessage('Choose a supported image under 12 MB.');return;}
  const generation=++job.current;busy.current=true;setActive(true);setMessage('Loading model and analysing image…');
  try{const checked=await api(checkPath);if(checked.id!==modelId)throw Error('Model changed.');
   const loaded=await load(generation),img=new Image();const dataUrl=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('Image could not be read.'));reader.readAsDataURL(file);});await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error('Image could not be opened.'));img.src=dataUrl;});
   if(!img.naturalWidth||img.naturalWidth*img.naturalHeight>40e6)throw Error('Choose a smaller image.');
   const canvas=document.createElement('canvas');canvas.width=canvas.height=224;const c=canvas.getContext('2d');const side=Math.min(img.naturalWidth,img.naturalHeight);c.fillStyle='#fff';c.fillRect(0,0,224,224);c.drawImage(img,(img.naturalWidth-side)/2,(img.naturalHeight-side)/2,side,side,0,0,224,224);
   const vector=await loaded.lib.embedImage(canvas);await publish(vector,loaded,generation);
  }catch(e){if(alive.current&&generation===job.current)setMessage(e.message);}
  finally{if(alive.current&&generation===job.current){busy.current=false;setActive(false);}}
 }
 async function microphone(){
  if(!meta||busy.current||sound.current)return;const generation=++job.current;busy.current=true;setActive(true);setMessage('Loading sound model…');
  let audio,stream;
  try{const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw Error('Web Audio unavailable.');try{audio=new Audio({sampleRate:44100});}catch{audio=new Audio();}await audio.resume();
   const check=await api(checkPath+'&microphone=1');if(check.id!==modelId)throw Error('Model changed.');
   const loaded=await load(generation),info=await loaded.lib.prepareEngine('sound');
   if(!alive.current||generation!==job.current||document.hidden)throw Error('Input cancelled.');
   stream=await navigator.mediaDevices.getUserMedia({video:false,audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
   await api(checkPath+'&microphone=1');
   if(!alive.current||generation!==job.current||document.hidden)throw Error('Input cancelled.');
   const analyser=audio.createAnalyser();analyser.fftSize=2048;analyser.smoothingTimeConstant=0;const source=audio.createMediaStreamSource(stream);source.connect(analyser);
   const history=[];let predicting=false,last=0;const a={audio,stream,source,timer:null};sound.current=a;audio=null;stream=null;
   a.stream.getTracks().forEach(t=>t.addEventListener('ended',()=>{if(sound.current===a)stop('Microphone disconnected.');}));
   a.timer=setInterval(()=>{if(sound.current!==a||job.current!==generation)return;
    const raw=new Float32Array(analyser.frequencyBinCount);analyser.getFloatFrequencyData(raw);
    const f=Array.from({length:info.bins},(_,i)=>{const at=i*44100/a.audio.sampleRate,lo=Math.floor(at),x=Number.isFinite(raw[lo])?Math.max(-140,raw[lo]):-140,y=Number.isFinite(raw[lo+1])?Math.max(-140,raw[lo+1]):x;return x+(y-x)*(at-lo);});
    history.push(f);if(history.length>info.frames)history.shift();if(predicting||history.length!==info.frames||performance.now()-last<180)return;predicting=true;last=performance.now();
    void (async()=>{try{const vector=await loaded.lib.embedSound(history.slice());await publish(vector,loaded,generation);}catch(e){if(job.current===generation)stop(e.message);}finally{predicting=false;}})();
   },1024/44100*1000);setMessage('Microphone active. Make a sound.');
  }catch(e){if(alive.current&&generation===job.current)stop(e.message);}
  finally{stream?.getTracks().forEach(t=>t.stop());audio?.close().catch(()=>{});if(generation===job.current)busy.current=false;}
 }
 return <div className="ml-input-panel"><strong>AI model {meta?'· '+meta.title:''}</strong><span role="status">{message}</span>{meta?.mode==='image'&&<label>Test image <input type="file" accept="image/*" disabled={active} onChange={e=>{const f=e.target.files[0];e.target.value='';image(f);}}/></label>}{meta?.mode==='sound'&&<button className="button" onClick={()=>active?stop('Microphone stopped.'):microphone()}>{active?'Stop microphone':'Start microphone'}</button>}</div>;
}
