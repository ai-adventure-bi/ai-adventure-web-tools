import {imageFeatures,audioFeatures,soundWindow,train,predict} from './model.js';
const $=id=>document.getElementById(id);
let mode='image',classes=[],model=null,stream=null,audio=null,analyser=null,timer=null,epoch=0,account=null,starting=false,checking=false,history=[],collecting=null,ready=false,uploading=false,datasetBusy=false,dirty=false,liveSpectrum=[];
const canvas=document.createElement('canvas');canvas.width=canvas.height=32;
const ctx=canvas.getContext('2d',{willReadFrequently:true});
const makeClass=name=>({id:crypto.randomUUID(),name,examples:[],previews:[]});
function reset(){classes=[makeClass('Class 1'),makeClass('Class 2')];model=null;dirty=false;renderClasses();renderModel();}
async function access(capability=''){
 const response=await fetch('/web-hq/api/studio/ml/access'+(capability?'?capability='+capability:''),{cache:'no-store'});
 if(!response.ok)throw new Error(response.status===401?'Sign in to Web HQ first.':'Machine Learning Studio or this capture type is unavailable for your classroom.');
 return response.json();
}
function status(text){$('status').textContent=text;}
function renderClasses(){
 $('classes').replaceChildren(...classes.map(c=>{
  const card=document.createElement('div');card.className='class';
  const input=document.createElement('input');input.value=c.name;input.maxLength=40;input.setAttribute('aria-label','Class name');
  input.oninput=()=>{c.name=input.value.trim()||'Unnamed';invalidate();};input.disabled=!!collecting||uploading||datasetBusy;
  const controls=document.createElement('div');controls.className='controls';
  const count=document.createElement('span');count.textContent=c.examples.length+' examples';
  let capture;
  if(mode==='image'){
   capture=document.createElement('input');capture.type='file';capture.accept='image/*';capture.multiple=true;
   capture.setAttribute('aria-label','Upload images for '+c.name);capture.disabled=uploading||datasetBusy||c.examples.length>=100;
   capture.onchange=()=>uploadExamples(c,[...capture.files]);
  }else{
   capture=document.createElement('button');capture.textContent='Record 1 second';capture.disabled=!ready||!!collecting||datasetBusy||c.examples.length>=100;
   capture.onclick=()=>{collecting={target:c,frames:[],spectra:[]};renderClasses();status('Recording now - make your sound!');};
  }
  const remove=document.createElement('button');remove.textContent='Undo example';remove.disabled=!!collecting||uploading||datasetBusy||!c.examples.length;
  remove.onclick=()=>{c.examples.pop();c.previews.pop();invalidate();renderClasses();};
  const del=document.createElement('button');del.textContent='Remove class';del.disabled=!!collecting||uploading||datasetBusy||classes.length<=2;
  del.onclick=()=>{classes=classes.filter(i=>i.id!==c.id);invalidate();renderClasses();};
  const gallery=document.createElement('div');gallery.className='samples';
  c.previews.forEach((src,i)=>{
   const figure=document.createElement('div');figure.className='sample';
   const img=document.createElement('img');img.src=src;img.alt=(mode==='image'?'Image ':'Spectrogram ')+(i+1);img.loading='lazy';const view=document.createElement('button');view.className='sample-view';view.title='Inspect '+img.alt;view.onclick=()=>inspectSample(src,img.alt);view.append(img);
   const x=document.createElement('button');x.textContent='×';x.title='Remove sample '+(i+1);x.disabled=uploading||datasetBusy||!!collecting;x.onclick=()=>{c.examples.splice(i,1);c.previews.splice(i,1);invalidate();renderClasses();};
   figure.append(view,x);gallery.append(figure);
  });
  const download=document.createElement('button');download.textContent='Download class';download.disabled=!c.examples.length;download.onclick=()=>downloadJson(c.name+'-dataset.json',{type:'studio-ml-class',version:3,mode,name:c.name,examples:c.examples.map(encode),previews:c.previews});
  const importFile=document.createElement('input');importFile.type='file';importFile.accept='.json,application/json';importFile.setAttribute('aria-label','Import class dataset');importFile.disabled=uploading||datasetBusy||!!collecting;importFile.onchange=()=>importClass(c,importFile.files[0]);
  controls.append(count,capture,remove,del,download);card.append(input,controls,gallery);
  const label=document.createElement('label');label.textContent='Import saved class';label.append(importFile);card.append(label);return card;
 }));
 $('add').disabled=!!collecting||uploading||datasetBusy||classes.length>=6;
 $('save-dataset').disabled=datasetBusy||uploading||!!collecting||!classes.some(c=>c.examples.length);
 $('train').disabled=!!collecting||uploading||datasetBusy||classes.some(c=>c.examples.length<5);
}
function renderModel(){ $('export-model').disabled=!model; $('test-file').disabled=!model||uploading||datasetBusy;$('test-image').hidden=true; if(!model)$('test-spectrum').hidden=true; $('trained').textContent=model?'Model trained. Example check: '+Math.round(model.accuracy*100)+'% correctly classified. '+(model.accuracy<.8?'Collect more varied examples and retrain.':'Try fresh examples to test it.'):'Collect examples or retrain after changes.';if(!model){$('predictions').replaceChildren();$('winner').textContent='';}}
function invalidate(){model=null;dirty=true;renderModel();}
function resetCapture(){epoch++;starting=false;ready=false;collecting=null;clearInterval(timer);timer=null;stream?.getTracks().forEach(t=>t.stop());stream=null;audio?.close().catch(()=>{});audio=null;analyser=null;history=[];liveSpectrum=[];uploading=false;$('test-image').hidden=true;$('meter').hidden=true;$('sound-label').hidden=true;$('test-spectrum').hidden=true;$('stop').disabled=true;$('start').disabled=false;$('predictions').replaceChildren();$('winner').textContent='';renderClasses();}
function clearAccount(){resetCapture();classes=[];model=null;account=null;['saved-datasets','teacher-datasets','shared-datasets','pending-datasets'].forEach(id=>$(id).replaceChildren());$('studio').hidden=true;$('account').textContent='';}
function setMode(next){
 resetCapture();mode=next;
 $('image').setAttribute('aria-pressed',String(mode==='image'));
 $('sound').setAttribute('aria-pressed',String(mode==='sound'));
 $('audio-controls').hidden=mode!=='sound';$('image-test').hidden=mode!=='image';
 $('capture-note').textContent=mode==='image'?'Upload different angles and backgrounds for each class.':'Click Record 1 second, then make your sound. Include a quiet/background class.';
}
function changeMode(next){if(mode===next||datasetBusy||uploading)return;if(dirty&&classes.some(c=>c.examples.length)&&!confirm('Switching model type clears unsaved examples. Continue?'))return;setMode(next);reset();$('dataset-title').value='';}
function thumbnail(source){
 let size=256;
 const c=document.createElement('canvas'),g=c.getContext('2d');
 while(size>=32){const scale=size/Math.max(source.width,source.height);c.width=Math.max(1,Math.round(source.width*scale));c.height=Math.max(1,Math.round(source.height*scale));g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(source,0,0,c.width,c.height);
 for(const quality of [.8,.55,.3,.15]){const result=c.toDataURL('image/jpeg',quality);if(result.length<=4200)return result;}size/=2;}
 throw new Error('Sample preview is too large.');
}
function inspectSample(src,alt){const d=document.createElement('dialog'),img=document.createElement('img'),close=document.createElement('button');img.src=src;img.alt=alt;close.textContent='Close';close.onclick=()=>d.close();d.append(img,close);document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();}
function downloadJson(name,data){const url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=name.replace(/[^a-z0-9_.-]/gi,'_');a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);}
async function importClass(c,file){
 if(!file||file.size>500000||uploading||datasetBusy)return;
 const generation=epoch;try{const data=JSON.parse(await file.text());const dim=mode==='image'?368:57;
 if(data.type!=='studio-ml-class'||data.version!==3||data.mode!==mode||typeof data.name!=='string'||!Array.isArray(data.examples)||!data.examples.length||data.examples.length>100||!Array.isArray(data.previews)||data.previews.length!==data.examples.length)throw Error('Choose a matching class dataset.');
 const examples=data.examples.map(e=>{if(typeof e!=='string'||e.length!==4*Math.ceil(dim/3))throw Error('Invalid features.');const f=decode(e);if(f.length!==dim)throw Error('Invalid features.');return f;});
 if(!data.previews.every(v=>typeof v==='string'&&v.length<=4200&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(v)))throw Error('Invalid previews.');
 if(epoch!==generation||!classes.includes(c))return;
 if(c.examples.length&&!confirm('Replace this class with imported examples?'))return;
 c.name=data.name.trim().slice(0,40)||'Imported class';c.examples=examples;c.previews=data.previews;invalidate();renderClasses();status('Class imported.');
 }catch(error){status(error.message);}
}
async function decodeImage(file,preview=false){
 if(!file||file.size>12*1024*1024||!(file.type.startsWith('image/')&&!file.type.includes('svg')))throw new Error('Choose an image file under 12 MB (no SVG).');
 const url=URL.createObjectURL(file);
 try{
  const image=new Image();await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(new Error('This image format could not be opened. Try JPEG or PNG.'));image.src=url;});
  const size=Math.min(image.naturalWidth,image.naturalHeight);
  if(!size||image.naturalWidth*image.naturalHeight>40e6)throw new Error('Choose a smaller image.');
  const x=(image.naturalWidth-size)/2,y=(image.naturalHeight-size)/2;
  ctx.fillStyle='#fff';ctx.fillRect(0,0,32,32);ctx.drawImage(image,x,y,size,size,0,0,32,32);
  const vector=imageFeatures(ctx.getImageData(0,0,32,32).data);
  if(preview){const target=$('test-image');const view=target.getContext('2d');view.fillStyle='#fff';view.fillRect(0,0,192,192);view.drawImage(image,x,y,size,size,0,0,192,192);}
  const source=document.createElement('canvas');const scale=Math.min(1,256/Math.max(image.naturalWidth,image.naturalHeight));source.width=Math.max(1,Math.round(image.naturalWidth*scale));source.height=Math.max(1,Math.round(image.naturalHeight*scale));const sg=source.getContext('2d');sg.fillStyle='#fff';sg.fillRect(0,0,source.width,source.height);sg.drawImage(image,0,0,source.width,source.height);
  return {vector,preview:thumbnail(source)};
 }finally{URL.revokeObjectURL(url);}
}
async function uploadExamples(c,files){
 if(uploading||datasetBusy||mode!=='image'||!account)return;
 const generation=epoch;uploading=true;renderClasses();let added=0,failed=0;
 try{
  for(const file of files.slice(0,100-c.examples.length)){
   try{const sample=await decodeImage(file);if(epoch!==generation||!account)return;c.examples.push(sample.vector);c.previews.push(sample.preview);added++;}
   catch{failed++;}
  }
  if(added)invalidate();status(added+' images added to '+c.name+(failed?'; '+failed+' files could not be opened.':''));
 }finally{if(epoch===generation){uploading=false;renderClasses();renderModel();}}
}
function currentFeatures(){return mode==='sound'&&history.length>=20?soundWindow(history):null;}
function paintSpectrum(c,frames,width){const g=c.getContext('2d');g.fillStyle='#101321';g.fillRect(0,0,c.width,c.height);const w=c.width/width,h=c.height/64;frames.forEach((column,x)=>column.forEach((v,y)=>{g.fillStyle='hsl('+Math.round(250-205*v)+' 90% '+Math.round(8+72*v)+'%)';g.fillRect(Math.floor(x*w),Math.floor(c.height-(y+1)*h),Math.ceil(w),Math.ceil(h));}));}
function tick(){
 if(analyser){
 const spectrum=new Uint8Array(analyser.frequencyBinCount);const wave=new Float32Array(analyser.fftSize);
 analyser.getByteFrequencyData(spectrum);analyser.getFloatTimeDomainData(wave);
 const rms=Math.sqrt(wave.reduce((sum,v)=>sum+v*v,0)/wave.length);
 const f=audioFeatures(spectrum,audio.sampleRate,analyser.fftSize,rms);
 history.push(f);if(history.length>20)history.shift();
 const bands=Array.from({length:64},(_,i)=>{const lo=Math.floor(i*spectrum.length/128),hi=Math.max(lo+1,Math.floor((i+1)*spectrum.length/128));return Math.max(...spectrum.slice(lo,hi))/255;});
 liveSpectrum.push(bands);if(liveSpectrum.length>80)liveSpectrum.shift();paintSpectrum($('meter'),liveSpectrum,80);if(model){$('test-spectrum').hidden=false;paintSpectrum($('test-spectrum'),liveSpectrum,80);}
 if(collecting){collecting.frames.push(f);collecting.spectra.push(bands);if(collecting.frames.length>=20){const sample=collecting;collecting=null;const c=document.createElement('canvas');c.width=160;c.height=80;paintSpectrum(c,sample.spectra,20);try{const preview=thumbnail(c);sample.target.examples.push(soundWindow(sample.frames));sample.target.previews.push(preview);invalidate();status('Recorded example for '+sample.target.name+'.');}catch(error){status(error.message);}renderClasses();}}
 }
 if(!model)return;
 const f=currentFeatures();if(!f)return;
 showPrediction(f);
}
function showPrediction(f){
 const result=predict(model,f);if(!result)return;const scores=result.scores;
 $('predictions').replaceChildren(...scores.map(c=>{const row=document.createElement('div');row.className='score';const label=document.createElement('label');const name=document.createElement('span');name.textContent=c.name;const score=document.createElement('span');score.textContent=Math.round(c.score*100)+'%';label.append(name,score);const bar=document.createElement('div');bar.className='bar';const fill=document.createElement('span');fill.style.width=(c.score*100)+'%';bar.append(fill);row.append(label,bar);return row;}));
 $('winner').textContent=result.uncertain?'Not sure — try another example.':'Closest class: '+scores[0].name;
}
async function start(){
 if(starting||stream||!account||datasetBusy||mode!=='sound')return;
 const generation=++epoch;starting=true;$('start').disabled=true;
 let acquired=null;let context=null;
 try{
  if(!navigator.mediaDevices?.getUserMedia)throw new Error('This browser needs HTTPS and media permissions.');
  // Resume Web Audio in the tap handler, before the asynchronous permission check.
  const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw new Error('Web Audio is unavailable.');context=new Audio();await context.resume();
  const identity=await access('microphone');
  if(generation!==epoch||document.hidden)return;
  if(!sameAccount(identity,account)){clearAccount();return;}
  acquired=await navigator.mediaDevices.getUserMedia({video:false,audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
  if(generation!==epoch||document.hidden)return;
  const after=await access('microphone');
  if(generation!==epoch||document.hidden)return;
  if(!sameAccount(after,account)){clearAccount();return;}
  stream=acquired;acquired=null;audio=context;context=null;
  analyser=audio.createAnalyser();analyser.fftSize=2048;analyser.smoothingTimeConstant=0;audio.createMediaStreamSource(stream).connect(analyser);$('meter').hidden=false;$('sound-label').hidden=false;
  if(generation!==epoch)return;
  stream.getTracks().forEach(t=>t.addEventListener('ended',()=>{if(generation===epoch)resetCapture();}));
  ready=true;$('stop').disabled=false;renderClasses();status('Capture ready.');timer=setInterval(tick,50);
 }catch(error){if(generation===epoch){resetCapture();status(error.message||'Capture could not start.');}}
 finally{acquired?.getTracks().forEach(t=>t.stop());context?.close().catch(()=>{});if(generation===epoch){starting=false;$('start').disabled=!!stream;}}
}
function sameAccount(identity,previous){return identity.id===previous.id&&(identity.role==='student'?identity.classId===previous.classId:identity.classes?.some(c=>c.id===previous.classId));}
async function recheck(){
 if(checking||!account)return;checking=true;const previous=account,active=stream||starting;
 try{const identity=await access(active?'microphone':'');if(account===previous&&!sameAccount(identity,previous)){clearAccount();status('Your account changed. Reload to continue.');}}
 catch(error){if(account===previous){resetCapture();try{const identity=await access();if(!sameAccount(identity,previous))clearAccount();}catch{clearAccount();}status(error.message);}}
 finally{checking=false;}
}
const encode=vector=>btoa(String.fromCharCode(...vector.map(v=>Math.round(Math.max(0,Math.min(1,v))*255))));
const decode=value=>Array.from(atob(value),c=>c.charCodeAt(0)/255);
async function datasetRequest(path='',method='GET',body){
 const response=await fetch('/web-hq/api/studio/ml/datasets'+path+'?class='+encodeURIComponent(account.classId),{method,cache:'no-store',headers:{'X-Studio-Account':account.id,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
 const data=await response.json();
 if(!response.ok)throw new Error(data.error||'Dataset request failed.');
 return data;
}
const datasetStatus=text=>{$('dataset-status').textContent=text;};
async function listDatasets(){
 const owner=account;
 try{
  const {datasets}=await datasetRequest();
  if(!owner||account!==owner)return;
  const buckets={'saved-datasets':[], 'teacher-datasets':[], 'shared-datasets':[], 'pending-datasets':[]};
  for(const d of datasets){
   const row=document.createElement('div');row.className='saved-row';
   const name=document.createElement('strong');name.textContent=d.title+' | '+d.mode+' | '+(d.mine?'You':d.owner_name)+' | '+d.visibility;
   const button=(label,fn)=>{const b=document.createElement('button');b.textContent=label;b.onclick=fn;row.append(b);};
   row.append(name);button('Open group',()=>openDataset(d.id));
   if(d.mine){button('Delete',()=>deleteDataset(d.id));if(account.role==='student')button(d.visibility==='private'?'Request sharing':'Withdraw sharing',()=>shareDataset(d.id,d.visibility==='private'?'share':'withdraw'));}
   if(account.role!=='student'&&d.visibility==='pending'){button('Approve',()=>shareDataset(d.id,'approve'));button('Decline',()=>shareDataset(d.id,'reject'));}
   if(account.role!=='student'&&d.visibility==='shared')button('Remove from classroom',()=>shareDataset(d.id,'unshare'));
   buckets[d.mine?'saved-datasets':d.visibility==='teacher'?'teacher-datasets':d.visibility==='pending'?'pending-datasets':'shared-datasets'].push(row);
  }
  for(const [key,rows] of Object.entries(buckets)){ $(key).replaceChildren(...rows);if(!rows.length)$(key).textContent='No models yet.';}
 }catch(error){datasetStatus(error.message);}
}
function shareDataset(id,action){return datasetOperation(async()=>{await datasetRequest('/'+id,'PATCH',{action});datasetStatus('Sharing status updated.');await listDatasets();});}
async function datasetOperation(operation){
 if(datasetBusy||uploading||collecting||!account)return;
 const owner=account;datasetBusy=true;renderClasses();renderModel();
 try{await operation(owner);}catch(error){if(account===owner)datasetStatus(error.message);}
 finally{datasetBusy=false;renderClasses();renderModel();}
}
$('save-dataset').onclick=()=>datasetOperation(async owner=>{
 const title=$('dataset-title').value.trim();if(!title)throw new Error('Enter a dataset name.');
 const data={id:crypto.randomUUID(),title,mode,version:3,trained:!!model,classes:classes.map(c=>({id:c.id,name:c.name,examples:c.examples.map(encode),previews:c.previews}))};
 await datasetRequest('','POST',data);if(account!==owner)return;dirty=false;datasetStatus(account.role==='student'?'Model group saved to your account.':'Model group provided to the selected classroom.');await listDatasets();
});
function openDataset(id){
 if(dirty&&classes.some(c=>c.examples.length)&&!confirm('Replace your unsaved examples?'))return;
 return datasetOperation(async owner=>{
  const d=await datasetRequest('/'+id);if(account!==owner)return;
  if(d.version!==3)throw Error('This is an older dataset without sample previews.');setMode(d.mode);classes=d.classes.map(c=>({id:c.id,name:c.name,examples:c.examples.map(decode),previews:c.previews}));model=d.trained?train(classes):null;dirty=false;$('dataset-title').value=d.title;renderClasses();renderModel();datasetStatus(d.trained?'Saved model restored and ready to test.':'Dataset opened. Train your model to test it.');
 });
}
function deleteDataset(id){
 if(!confirm('Delete this saved dataset?'))return;
 return datasetOperation(async owner=>{await datasetRequest('/'+id,'DELETE');if(account!==owner)return;datasetStatus('Dataset deleted.');await listDatasets();});
}
$('test-file').onchange=async event=>{
 const file=event.target.files[0];event.target.value='';if(!file||!model||uploading||datasetBusy)return;
 const generation=epoch,trained=model;uploading=true;renderClasses();$('test-file').disabled=true;
 try{const {vector}=await decodeImage(file,true);if(generation===epoch&&model===trained&&account){$('test-image').hidden=false;showPrediction(vector);}}
 catch(error){status(error.message);}
 finally{if(generation===epoch){uploading=false;renderClasses();$('test-file').disabled=!model;}}
};
$('image').onclick=()=>changeMode('image');$('sound').onclick=()=>changeMode('sound');
$('add').onclick=()=>{if(classes.length<6){classes.push(makeClass('Class '+(classes.length+1)));invalidate();renderClasses();}};
$('start').onclick=start;$('stop').onclick=()=>{resetCapture();status('Capture stopped.');};
$('train').onclick=()=>{try{model=train(classes);dirty=true;renderModel();status('Model trained.');}catch(error){status(error.message);}};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='sound')resetCapture();else if(!document.hidden)recheck();});
window.addEventListener('pagehide',resetCapture);
$('export-model').onclick=()=>{if(model)downloadJson(($('dataset-title').value.trim()||'model')+'.json',{type:'studio-ml-model',version:3,mode,classes:model.classes.map(c=>({id:c.id,name:c.name,examples:c.examples})),threshold:model.threshold,dimensions:model.dimensions});};
try{account=await access();if(account.role!=='student'){
 if(!account.classes?.length)throw Error('No assigned classrooms.');
 const select=$('class-choice');for(const c of account.classes){const o=document.createElement('option');o.value=c.id;o.textContent=c.name;select.append(o);}
 account.classId=select.value;$('teacher-class').hidden=false;$('pending-section').hidden=false;
 select.onchange=async()=>{if(datasetBusy||uploading||collecting||(dirty&&classes.some(c=>c.examples.length)&&!confirm('Discard unsaved examples and switch classroom?'))){select.value=account.classId;return;}account={...account,classId:select.value};setMode('image');reset();$('dataset-title').value='';await listDatasets();};
 }$('account').textContent=account.name;$('studio').hidden=false;setMode('image');reset();await listDatasets();status('Ready. Choose a model type.');setInterval(recheck,5000);}catch(error){status(error.message);}
