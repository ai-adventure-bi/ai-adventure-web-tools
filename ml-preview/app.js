import {renderPredictionBars} from './prediction-bars.js';
import {MIN_EXAMPLES,BACKGROUND_NAME,isBackground,trainingIssue} from './training-rules.js';
import {prepareEngine,embedImage,embedSound,trainNeural,predictNeural,exportNeural,restoreNeural} from './neural-engine.js';
import {ENGINE,MAX_EXAMPLES,encodeEmbedding as encode,decodeEmbedding as decode} from './neural-format.js';
const $=id=>document.getElementById(id);
let imageUpload=null;
function imageUploadProgress(message){
 imageUpload.message=message;
 const notice=$('image-upload-message');
 if(notice)notice.textContent=message;
}
let mode='image',classes=[],model=null,stream=null,audio=null,analyser=null,timer=null,epoch=0,account=null,starting=false,checking=false,history=[],collecting=null,ready=false,uploading=false,datasetBusy=false,dirty=false,liveSpectrum=[],training=false,cancelTraining=false,soundInfo=null,predicting=false,lastPrediction=0,activeClass=null,audioSource=null;
const canvas=document.createElement('canvas');canvas.width=canvas.height=224;
const ctx=canvas.getContext('2d',{willReadFrequently:true});
const makeClass=name=>({id:crypto.randomUUID(),name,examples:[],previews:[]});
const expandedClasses=new Set();
const sampleScrollOffsets=new Map();
function clearClassPanels(){activeClass=null;expandedClasses.clear();sampleScrollOffsets.clear();}
function reset(){clearClassPanels();classes=mode==='sound'?[makeClass(BACKGROUND_NAME),makeClass('Class 1')]:[makeClass('Class 1'),makeClass('Class 2')];releaseModel();dirty=false;renderClasses();renderModel();}
async function access(capability=''){
 const response=await fetch('/web-hq/api/studio/ml/access'+(capability?'?capability='+capability:''),{cache:'no-store'});
 if(!response.ok)throw new Error(response.status===401?'Sign in to Web HQ first.':'Teach-A-Machine or this capture type is unavailable for your classroom.');
 return response.json();
}
function status(text){$('status').textContent=text;$('status').hidden=!text;}
function renderClasses(){
 const audioControls=$('audio-controls');$('audio-home').append(audioControls);
 $('classes').replaceChildren(...classes.map(c=>{
  const card=document.createElement('div');card.className='class'+(mode==='sound'?' sound-class':'')+(mode==='sound'&&isBackground(c.name)?' background':'');
  const expanded=expandedClasses.has(c.id);card.classList.toggle('expanded',expanded);
  const background=mode==='sound'&&classes.find(x=>isBackground(x.name))===c;
  const input=document.createElement('input');input.value=c.name;input.maxLength=40;input.setAttribute('aria-label','Class name');
  input.onchange=()=>{const name=input.value.trim()||'Unnamed';if(mode==='sound'&&isBackground(name)&&classes.some(x=>x!==c&&isBackground(x.name))){input.value=c.name;status('Only one Background noise class is allowed.');return;}c.name=name;invalidate();if(mode==='sound'&&isBackground(name))renderClasses();};input.disabled=background||!!collecting||uploading||datasetBusy;
  const controls=document.createElement('div');controls.className='controls';
  const count=document.createElement('span');count.className='sample-count'+(c.examples.length>=MIN_EXAMPLES?' complete':'');count.textContent=c.examples.length+' / '+MIN_EXAMPLES+' examples';
  let capture;
  if(mode==='image'){
   capture=document.createElement('input');capture.type='file';capture.accept='image/*';capture.multiple=true;
   capture.setAttribute('aria-label','Upload images for '+c.name);capture.disabled=uploading||datasetBusy||c.examples.length>=MAX_EXAMPLES;
   capture.onchange=()=>uploadExamples(c,[...capture.files]);
  }else{
   capture=document.createElement('button');capture.textContent=background?'Record '+Math.min(20,MAX_EXAMPLES-c.examples.length)+' seconds':'Record 1 second';capture.disabled=!ready||!!collecting||uploading||datasetBusy||c.examples.length>=MAX_EXAMPLES;
   capture.onclick=()=>{const windows=background?Math.min(20,MAX_EXAMPLES-c.examples.length):1;collecting={target:c,frames:[],spectra:[],windows};renderClasses();status(background?'Recording the room. Stay quiet for '+windows+' seconds.':'Recording now - make your sound!');};
  }
  const remove=document.createElement('button');remove.textContent='Undo example';remove.disabled=!!collecting||uploading||datasetBusy||!c.examples.length;
  remove.onclick=()=>{c.examples.pop();c.previews.pop();invalidate();renderClasses();};
  const del=document.createElement('button');del.className='class-remove';del.textContent='Remove class';del.setAttribute('aria-label','Remove '+c.name+' class');del.hidden=background||classes.length<=2;del.disabled=!!collecting||uploading||datasetBusy||training;
  del.onclick=()=>{if(del.disabled||del.hidden)return;if(c.examples.length&&!confirm('Remove '+c.name+' and its '+c.examples.length+' examples from this project?'))return;expandedClasses.delete(c.id);sampleScrollOffsets.delete(c.id);if(activeClass===c.id){activeClass=[...expandedClasses].at(-1)||null;if(!activeClass&&(stream||starting))resetCapture();}classes=classes.filter(i=>i.id!==c.id);invalidate();renderClasses();status('Removed '+c.name+'.');};
  const gallery=document.createElement('div');gallery.className=mode==='image'?'samples image-samples':'samples';
  if(mode==='image'&&c.previews.length){
   gallery.tabIndex=0;
   gallery.setAttribute('role','region');
   gallery.setAttribute('aria-label','Image samples for '+c.name);
   gallery.dataset.sampleClass=c.id;
   gallery.onscroll=()=>{if(!gallery.closest('[hidden]'))sampleScrollOffsets.set(c.id,gallery.scrollLeft);};
  }
  c.previews.forEach((src,i)=>{
   const figure=document.createElement('div');figure.className='sample';
   const img=document.createElement('img');img.src=src;img.alt=(mode==='image'?'Image ':'Spectrogram ')+(i+1);img.loading='lazy';const view=document.createElement('button');view.className='sample-view';view.title='Inspect '+img.alt;view.onclick=()=>inspectSample(src,img.alt);view.append(img);
   const x=document.createElement('button');x.textContent='×';x.title='Remove sample '+(i+1);x.disabled=uploading||datasetBusy||!!collecting;x.onclick=()=>{c.examples.splice(i,1);c.previews.splice(i,1);invalidate();renderClasses();};
   figure.append(view,x);gallery.append(figure);
  });
  if(collecting?.target===c){const live=document.createElement('div');live.className='sample recording';const cv=document.createElement('canvas');cv.id='recording-spectrum';cv.width=320;cv.height=150;const badge=document.createElement('small');badge.id='recording-label';badge.textContent='Recording…';live.append(cv,badge);gallery.prepend(live);paintSpectrum(cv,collecting.spectra.slice(-soundInfo.frames),soundInfo.frames);}
  const download=document.createElement('button');download.textContent='Download class';download.disabled=!c.examples.length;download.onclick=()=>downloadJson(c.name+'-dataset.json',{type:'studio-ml-class',version:4,engine:ENGINE[mode],dim:c.examples[0].length,mode,name:c.name,examples:c.examples.map(encode),previews:c.previews});
  const importFile=document.createElement('input');importFile.type='file';importFile.accept='.json,application/json';importFile.setAttribute('aria-label','Import class dataset');importFile.disabled=uploading||datasetBusy||!!collecting;importFile.onchange=()=>importClass(c,importFile.files[0]);
  const head=document.createElement('div');head.className='class-head';head.append(input,count);card.append(head);
  const toggle=document.createElement('button');toggle.className='class-toggle';toggle.id='class-toggle-'+c.id;toggle.textContent=expanded?'Done':mode==='image'?'Add images':'Add sounds';toggle.setAttribute('aria-expanded',String(expanded));toggle.disabled=!!collecting||uploading||datasetBusy;
  toggle.onclick=()=>{
   if(expanded){
    expandedClasses.delete(c.id);
    if(activeClass===c.id)activeClass=[...expandedClasses].at(-1)||null;
    if(!activeClass&&mode==='sound'&&(stream||starting)){resetCapture();renderModel();return;}
   }else{
    expandedClasses.add(c.id);
    activeClass=c.id;
   }
   renderClasses();
   document.getElementById(toggle.id)?.focus();
  };const actions=document.createElement('div');actions.className='class-actions';actions.append(toggle,del);card.append(actions);
  const body=document.createElement('div');body.className='class-body';body.hidden=!expanded;
  if(background){const hint=document.createElement('p');hint.className='class-hint';hint.textContent='Record ordinary room sounds in one go. Each second becomes a training example.';body.append(hint);}
  if(mode==='sound'&&activeClass===c.id){audioControls.hidden=false;body.append(audioControls);}
  if(mode==='image'){
   const label=document.createElement('label');label.className='file-drop';label.textContent='Choose images from your device';label.append(capture);controls.append(label);
   label.ondragover=e=>{e.preventDefault();if(!capture.disabled)label.classList.add('dragging');};label.ondragleave=()=>label.classList.remove('dragging');label.ondrop=e=>{e.preventDefault();label.classList.remove('dragging');if(!capture.disabled)uploadExamples(c,[...e.dataTransfer.files]);};
  }else controls.append(capture);
  body.append(controls);
  if(imageUpload?.classId===c.id){
   const notice=document.createElement('div');
   notice.className='image-upload-notice';notice.setAttribute('role','status');
   const spinner=document.createElement('span');
   spinner.className='image-upload-spinner';spinner.setAttribute('aria-hidden','true');
   const message=document.createElement('span');
   message.id='image-upload-message';message.textContent=imageUpload.message;
   notice.append(spinner,message);body.append(notice);
  }
  body.append(gallery);if(mode==='sound'&&c.previews.length){const axis=document.createElement('p');axis.className='spectrum-axis';axis.textContent='Each picture: frequency (bottom to top) · time (left to right)';body.append(axis);}
  const options=document.createElement('details'),summary=document.createElement('summary');summary.textContent='Class options';options.append(summary,remove,download);
  const label=document.createElement('label');label.textContent='Import saved class';label.append(importFile);options.append(label);body.append(options);card.append(body);return card;
 }));
 for(const gallery of $('classes').querySelectorAll('.image-samples[data-sample-class]')){
  gallery.scrollLeft=sampleScrollOffsets.get(gallery.dataset.sampleClass)||0;
 }
 if(!activeClass||mode!=='sound')audioControls.hidden=true;
 $('save-shell').hidden=account?.role==='guest'||!classes.some(c=>c.examples.length);
 $('add').disabled=!!collecting||uploading||datasetBusy||classes.length>=6;
 $('save-dataset').disabled=datasetBusy||uploading||!!collecting||!classes.some(c=>c.examples.length);
 scheduleWires();
 const issue=trainingIssue(mode,classes);
 $('train').disabled=!!collecting||uploading||datasetBusy||!!issue;
 $('train-hint').textContent=issue?(issue.includes('Background noise')?issue:'Add 8 examples to every class.'):'Your examples are ready!';$('advanced').hidden=!!issue;$('trained').hidden=!training&&!model;
 const counts=classes.map(c=>c.examples.length),min=Math.min(...counts),max=Math.max(...counts);$('balance-note').textContent=issue|| (max>min*2?'Try to collect similar numbers in each class.':'Ready to train — 20+ samples per class is even better.');
}
function releaseModel(){const old=model;model=null;old?.dispose();}
function renderModel(){
 $('test-ready').hidden=!model;$('save-from-test').hidden=account?.role==='guest';$('export-model').hidden=!model;$('trained').hidden=!training&&!model;$('export-model').disabled=!model||datasetBusy;$('test-file').disabled=!model||uploading||datasetBusy;$('test-image').hidden=true;
 if(!model)$('test-spectrum').hidden=true;
 if(!training){$('trained').textContent=model?'Ready to test!':'';$('metrics-summary').hidden=!model;if(model){$('training-accuracy').textContent=Math.round((model.history.at(-1)?.accuracy||0)*100)+'%';$('validation-accuracy').textContent=Math.round(model.accuracy*100)+'%';}}
 $('test-hint').textContent=model?(mode==='sound'?'Play a sound and watch the predictions.':'Upload an image the model has never seen.'):'Train a model to try it here.';
 $('test-start').disabled=datasetBusy||!model; $('test-start').textContent=stream?'Stop microphone':'Start microphone';
 if(!model){$('predictions').replaceChildren();$('winner').textContent='';if(!training)showMetrics([],null);}
 else if(!training)showMetrics(model.history,model.confusion);
}
function invalidate(){releaseModel();dirty=true;renderModel();}
function showMetrics(history,confusion){
 const canvas=$('training-chart'),g=canvas.getContext('2d');canvas.hidden=!history.length;g.clearRect(0,0,canvas.width,canvas.height);
 if(history.length){const w=canvas.width,h=canvas.height;g.fillStyle='#f5f3e9';g.fillRect(0,0,w,h);g.strokeStyle='#bec6b9';g.beginPath();g.moveTo(24,8);g.lineTo(24,h-20);g.lineTo(w-8,h-20);g.stroke();
 const maxLoss=Math.max(1,...history.map(p=>p.loss||0),...history.map(p=>p.valLoss||0));
 for(const [key,color,scale] of [['accuracy','#24713b',1],['valAccuracy','#176b91',1],['loss','#ba6434',maxLoss],['valLoss','#b62f6b',maxLoss]]){g.strokeStyle=color;g.lineWidth=2;g.beginPath();history.forEach((p,i)=>{const x=24+(w-32)*i/Math.max(1,history.length-1),y=h-20-(h-28)*Math.max(0,Math.min(1,(p[key]||0)/scale));i?g.lineTo(x,y):g.moveTo(x,y);});g.stroke();}
 }
 const table=$('confusion');table.replaceChildren();if(confusion){const caption=document.createElement('caption');caption.textContent='Validation: actual rows, predicted columns';table.append(caption);const header=document.createElement('tr');header.append(document.createElement('th'));classes.forEach(c=>{const th=document.createElement('th');th.textContent=c.name;header.append(th);});table.append(header);confusion.forEach((row,i)=>{const tr=document.createElement('tr'),th=document.createElement('th');th.textContent=classes[i].name;tr.append(th);row.forEach((v,j)=>{const td=document.createElement('td');td.textContent=v;if(i===j)td.className='correct';tr.append(td);});table.append(tr);});}
 $('chart-legend').hidden=!history.length;table.hidden=!confusion;$('diagnostics').hidden=!history.length;
}
function microphoneStartup(message=''){
 $('mic-startup-message').textContent=message;
 $('mic-startup').hidden=!message;
 $('start').textContent=message?'Starting microphone…':'Start microphone';
 if(message)$('test-start').textContent=message;
}
function resetCapture(){microphoneStartup();epoch++;imageUpload=null;if(training)cancelTraining=true;starting=false;ready=false;collecting=null;clearInterval(timer);timer=null;stream?.getTracks().forEach(t=>t.stop());stream=null;audioSource?.disconnect();audioSource=null;audio?.close().catch(()=>{});audio=null;analyser=null;history=[];liveSpectrum=[];uploading=false;$('test-image').hidden=true;$('meter').hidden=true;$('sound-label').hidden=true;$('time-axis').hidden=true;$('test-spectrum').hidden=true;$('stop').disabled=true;$('start').disabled=false;$('predictions').replaceChildren();$('winner').textContent='';renderClasses();$('test-start').textContent='Start microphone';}
function clearAccount(){resetCapture();classes=[];releaseModel();account=null;['saved-datasets','teacher-datasets','shared-datasets','pending-datasets'].forEach(id=>$(id).replaceChildren());$('studio').hidden=true;$('save-shell').hidden=true;if($('save-dialog').open)$('save-dialog').close();$('account').textContent='';}
function setMode(next){
 clearClassPanels();resetCapture();mode=next;
 $('image').setAttribute('aria-pressed',String(mode==='image'));
 $('sound').setAttribute('aria-pressed',String(mode==='sound'));
 $('audio-controls').hidden=mode!=='sound';$('image-test').hidden=mode!=='image';$('sound-test').hidden=mode!=='sound';
 $('capture-note').textContent=mode==='image'?'Add pictures of each thing you want the AI to recognise.':'Add examples of each sound.';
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
 if(!file||file.size>1000000||uploading||datasetBusy)return;
 const generation=epoch;uploading=true;renderClasses();try{const data=JSON.parse(await file.text());const {dim}=await prepareEngine(mode);
 if(data.type!=='studio-ml-class'||![3,4].includes(data.version)||data.mode!==mode||typeof data.name!=='string'||!Array.isArray(data.examples)||!data.examples.length||data.examples.length>100||!Array.isArray(data.previews)||data.previews.length!==data.examples.length)throw Error('Choose a matching class dataset.');
 if(data.version===4&&(data.engine!==ENGINE[mode]||data.dim!==dim))throw Error('Incompatible model engine.');
 if(!data.previews.every(v=>typeof v==='string'&&v.length<=4200&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(v)))throw Error('Invalid previews.');
 const examples=data.version===4?data.examples.map(e=>decode(e,dim)):await convertLegacy(data.previews,mode);
 if(epoch!==generation||!classes.includes(c))return;
 if(c.examples.length&&!confirm('Replace this class with imported examples?'))return;
 if(mode==='sound'&&isBackground(c.name)!==isBackground(data.name))throw Error('Import background noise only into the Background noise class, and other samples into ordinary classes.');
 c.name=data.name.trim().slice(0,40)||'Imported class';c.examples=examples;c.previews=data.previews;invalidate();renderClasses();status('Class imported.');
 }catch(error){status(error.message);}finally{if(epoch===generation){uploading=false;renderClasses();renderModel();}}
}
async function convertLegacy(previews,kind){if(kind!=='image')throw Error('Old sound samples cannot be converted. Record new sounds; your old saved group is unchanged.');const out=[];for(const src of previews){const blob=await (await fetch(src)).blob();out.push((await decodeImage(blob)).vector);}return out;}
async function decodeImage(file,preview=false){
 if(!file||file.size>12*1024*1024||!(file.type.startsWith('image/')&&!file.type.includes('svg')))throw new Error('Choose an image file under 12 MB (no SVG).');
 const url=URL.createObjectURL(file);
 try{
  const image=new Image();await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(new Error('This image format could not be opened. Try JPEG or PNG.'));image.src=url;});
  const size=Math.min(image.naturalWidth,image.naturalHeight);
  if(!size||image.naturalWidth*image.naturalHeight>40e6)throw new Error('Choose a smaller image.');
  const x=(image.naturalWidth-size)/2,y=(image.naturalHeight-size)/2;
  ctx.fillStyle='#fff';ctx.fillRect(0,0,224,224);ctx.drawImage(image,x,y,size,size,0,0,224,224);
  const vector=await embedImage(canvas);
  if(preview){const target=$('test-image');const view=target.getContext('2d');view.fillStyle='#fff';view.fillRect(0,0,192,192);view.drawImage(image,x,y,size,size,0,0,192,192);}
  const source=document.createElement('canvas');const scale=Math.min(1,256/Math.max(image.naturalWidth,image.naturalHeight));source.width=Math.max(1,Math.round(image.naturalWidth*scale));source.height=Math.max(1,Math.round(image.naturalHeight*scale));const sg=source.getContext('2d');sg.fillStyle='#fff';sg.fillRect(0,0,source.width,source.height);sg.drawImage(image,0,0,source.width,source.height);
  return {vector,preview:thumbnail(source)};
 }finally{URL.revokeObjectURL(url);}
}
async function uploadExamples(c,files){
 if(uploading||datasetBusy||mode!=='image'||!account)return;
 const batch=files.slice(0,MAX_EXAMPLES-c.examples.length);
 if(!batch.length)return;
 const generation=epoch;
 imageUpload={classId:c.id,message:'Getting the image model ready…'};
 uploading=true;renderClasses();
 let added=0,failed=0;
 try{
  await prepareEngine('image');
  if(epoch!==generation||!account)return;
  for(const [index,file] of batch.entries()){
   imageUploadProgress('Preparing image '+(index+1)+' of '+batch.length+'…');
   try{
    const sample=await decodeImage(file);
    if(epoch!==generation||!account)return;
    c.examples.push(sample.vector);c.previews.push(sample.preview);added++;
   }catch(error){
    if(epoch!==generation||!account)return;
    failed++;if(failed===1)status(error.message);
   }
  }
  if(added)invalidate();
  status(added+' images added to '+c.name+(failed?'; '+failed+' files could not be opened.':''));
 }catch(error){if(epoch===generation)status(error.message);}
 finally{if(epoch===generation){imageUpload=null;uploading=false;renderClasses();renderModel();}}
}
function paintSpectrum(c,frames,width){const g=c.getContext('2d');g.fillStyle='#101321';g.fillRect(0,0,c.width,c.height);const w=c.width/width,h=c.height/64;frames.forEach((column,x)=>column.forEach((v,y)=>{g.fillStyle='hsl('+Math.round(250-205*v)+' 90% '+Math.round(8+72*v)+'%)';g.fillRect(Math.floor(x*w),Math.floor(c.height-(y+1)*h),Math.ceil(w),Math.ceil(h));}));}
async function finishRecording(sample,generation){
 uploading=true;
 const label=$('recording-label'),count=soundInfo.frames,results=[];
 try{
  for(let i=0;i<sample.windows;i++){
   if(generation!==epoch||!account)return;
   if(label)label.textContent='Preparing sample '+(i+1)+' / '+sample.windows;
   const start=i*count,end=start+count,frames=sample.frames.slice(start,end),spectra=sample.spectra.slice(start,end);
   const vector=await embedSound(frames);if(generation!==epoch||!account)return;
   const c=document.createElement('canvas');c.width=320;c.height=150;paintSpectrum(c,spectra,spectra.length);
   results.push({vector,preview:thumbnail(c)});
  }
  if(generation!==epoch||!account)return;
  for(const item of results){sample.target.examples.push(item.vector);sample.target.previews.push(item.preview);}
  invalidate();status('Added '+results.length+' sound '+(results.length===1?'sample':'samples')+' to '+sample.target.name+'.');
 }catch(error){if(generation===epoch)status(error.message);}
 finally{if(generation===epoch){uploading=false;renderClasses();renderModel();}}
}
function tick(){
 if(!analyser||!soundInfo)return;
 const spectrum=new Float32Array(analyser.frequencyBinCount);analyser.getFloatFrequencyData(spectrum);
 const frame=Array.from({length:soundInfo.bins},(_,i)=>{const at=i*44100/audio.sampleRate,lo=Math.floor(at),a=Number.isFinite(spectrum[lo])?Math.max(-140,spectrum[lo]):-140,b=Number.isFinite(spectrum[lo+1])?Math.max(-140,spectrum[lo+1]):a;return a+(b-a)*(at-lo);});
 history.push(frame);if(history.length>soundInfo.frames)history.shift();
 const bands=Array.from({length:64},(_,i)=>{const lo=Math.floor(i*frame.length/64),hi=Math.max(lo+1,Math.floor((i+1)*frame.length/64));return Math.max(0,Math.min(1,(Math.max(...frame.slice(lo,hi))+125)/95));});
 liveSpectrum.push(bands);if(liveSpectrum.length>80)liveSpectrum.shift();paintSpectrum($('meter'),liveSpectrum,80);
 if(model){$('test-spectrum').hidden=false;paintSpectrum($('test-spectrum'),liveSpectrum,80);}
 if(collecting){collecting.frames.push(frame);collecting.spectra.push(bands);const total=soundInfo.frames*collecting.windows,cv=$('recording-spectrum');if(cv){paintSpectrum(cv,collecting.spectra.slice(-soundInfo.frames),soundInfo.frames);$('recording-label').textContent='Recording '+Math.max(0,Math.ceil((total-collecting.frames.length)/soundInfo.frames))+' s left';}if(collecting.frames.length>=total){const sample=collecting;collecting=null;void finishRecording(sample,epoch);}}
 if(!model||datasetBusy||uploading||collecting||predicting||history.length!==soundInfo.frames||performance.now()-lastPrediction<180)return;
 const generation=epoch,trained=model,frames=history.slice();predicting=true;lastPrediction=performance.now();
 void (async()=>{try{const vector=await embedSound(frames);if(generation===epoch&&trained===model)await showPrediction(vector,trained,generation);}catch(error){if(generation===epoch)status(error.message);}finally{predicting=false;}})();
}
async function showPrediction(f,trained=model,generation=epoch){
 const result=await predictNeural(trained,f);if(!result||model!==trained||generation!==epoch)return;const scores=result.scores;
 renderPredictionBars($('predictions'),trained.classes,scores);
 $('winner').textContent=result.uncertain?'Not sure - try another example.':'Closest class: '+scores[0].name;
}
async function start(){
 if(starting||stream||!account||datasetBusy||mode!=='sound')return;
 const generation=++epoch;starting=true;microphoneStartup('Starting microphone…');$('start').disabled=true;
 let acquired=null;let context=null;
 try{
  if(!navigator.mediaDevices?.getUserMedia)throw new Error('This browser needs HTTPS and media permissions.');
  // Resume Web Audio in the tap handler, before the asynchronous permission check.
  const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw new Error('Web Audio is unavailable.');try{context=new Audio({sampleRate:44100});}catch{context=new Audio();}await context.resume();
  const identity=await access('microphone');
  if(generation!==epoch||document.hidden)return;
  if(!sameAccount(identity,account)){clearAccount();return;}
  microphoneStartup('Loading the speech network…');status('Loading pretrained Speech Commands network...');soundInfo=await prepareEngine('sound');if(generation!==epoch||document.hidden)return;
  microphoneStartup('Waiting for microphone access…');
  acquired=await navigator.mediaDevices.getUserMedia({video:false,audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
  if(generation!==epoch||document.hidden)return;
  const after=await access('microphone');
  if(generation!==epoch||document.hidden)return;
  if(!sameAccount(after,account)){clearAccount();return;}
  stream=acquired;acquired=null;audio=context;context=null;
  analyser=audio.createAnalyser();analyser.fftSize=2048;analyser.smoothingTimeConstant=0;audioSource=audio.createMediaStreamSource(stream);audioSource.connect(analyser);await audio.resume();if(generation!==epoch||!stream)return;$('meter').hidden=false;$('sound-label').hidden=false;$('time-axis').hidden=false;
  if(generation!==epoch)return;
  stream.getTracks().forEach(t=>t.addEventListener('ended',()=>{if(generation===epoch)resetCapture();}));
  ready=true;$('stop').disabled=false;renderClasses();status('Capture ready.');renderModel();timer=setInterval(tick,1024/44100*1000);
 }catch(error){if(generation===epoch){resetCapture();status(error.message||'Capture could not start.');}}
 finally{acquired?.getTracks().forEach(t=>t.stop());context?.close().catch(()=>{});if(generation===epoch){starting=false;microphoneStartup();$('start').disabled=!!stream;renderModel();}}
}
function sameAccount(identity,previous){return identity.role==='guest'?previous.role==='guest':identity.id===previous.id&&(identity.role==='student'?identity.classId===previous.classId:identity.classes?.some(c=>c.id===previous.classId));}
async function recheck(){
 if(checking||!account)return;checking=true;const previous=account,active=stream||starting;
 try{const identity=await access(active?'microphone':'');if(account===previous&&!sameAccount(identity,previous)){clearAccount();status('Your account changed. Reload to continue.');}}
 catch(error){if(account===previous){resetCapture();try{const identity=await access();if(!sameAccount(identity,previous))clearAccount();}catch{clearAccount();}status(error.message);}}
 finally{checking=false;}
}
async function datasetRequest(path='',method='GET',body){
 const response=await fetch('/web-hq/api/studio/ml/datasets'+path+'?class='+encodeURIComponent(account.classId),{method,cache:'no-store',headers:{'X-Studio-Account':account.id,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
 const data=await response.json().catch(()=>null);
 if(!response.ok||!data)throw new Error(data?.error||'The model library could not complete the request (HTTP '+response.status+'). Try again.');
 return data;
}
const datasetStatus=text=>{$('dataset-status').textContent=text;$('save-feedback').textContent=text;};
function libraryButton(label,action){
 const button=document.createElement('button');
 button.type='button';button.textContent=label;button.onclick=action;
 return button;
}
function datasetClassBrowser(id,owner){
 const details=document.createElement('details');
 details.className='library-class-browser';
 const summary=document.createElement('summary');
 summary.textContent='Browse classes';
 const content=document.createElement('div');
 details.append(summary,content);
 let loading=false;
 details.ontoggle=async()=>{
  if(!details.open){content.replaceChildren();return;}
  if(loading||account!==owner)return;
  loading=true;content.textContent='Loading classes…';
  try{
   const dataset=await datasetRequest('/'+id);
   if(account!==owner||!details.isConnected||!details.open)return;
   content.replaceChildren(...dataset.classes.map(group=>libraryClass(dataset,group,owner)));
  }catch(error){
   if(account===owner&&details.open)content.textContent=error.message;
  }finally{loading=false;}
 };
 return details;
}
function libraryClass(dataset,group,owner){
 const details=document.createElement('details');
 const summary=document.createElement('summary');
 summary.textContent=group.name+' · '+group.examples.length+' samples';
 const panel=document.createElement('div');
 details.append(summary,panel);
 if(!group.examples.length){panel.textContent='No samples in this class.';return details;}
 const selected=new Set();
 const gallery=document.createElement('div');
 gallery.className='library-sample-grid';
 const controls=document.createElement('div');
 controls.className='library-sample-actions';
 const notice=document.createElement('p');
 notice.setAttribute('role','status');
 let busy=false;
 const use=libraryButton('Use whole class',()=>copy(false));
 const download=libraryButton('Download whole class',()=>copy(true));
 function update(){
  const label=selected.size?selected.size+' selected':'whole class';
  use.textContent='Use '+label;download.textContent='Download '+label;
 }
 details.ontoggle=()=>{
  if(!details.open||gallery.childElementCount)return;
  group.previews.forEach((src,index)=>{
   const tile=document.createElement('label');
   const check=document.createElement('input');
   check.type='checkbox';check.setAttribute('aria-label','Select sample '+(index+1)+' from '+group.name);
   const img=document.createElement('img');
   img.src=src;img.loading='lazy';img.alt=(dataset.mode==='image'?'Image ':'Spectrogram ')+(index+1);
   check.onchange=()=>{if(check.checked)selected.add(index);else selected.delete(index);update();};
   tile.append(check,img);gallery.append(tile);
  });
 };
 async function copy(downloadOnly){
  if(busy||datasetBusy||uploading||training||account!==owner)return;
  const indices=selected.size?[...selected].sort((a,b)=>a-b):group.examples.map((_,i)=>i);
  busy=true;use.disabled=download.disabled=true;
  await datasetOperation(async()=>{
   try{
    notice.textContent=downloadOnly?'Preparing class download…':'Copying samples…';
    const current=await datasetRequest('/'+dataset.id);
    if(account!==owner||!panel.isConnected)return;
    const source=current.classes.find(c=>c.id===group.id);
    if(!source||indices.some(i=>i>=source.examples.length))throw Error('This class changed. Reopen the class browser.');
    const data={type:'studio-ml-class',version:current.version,engine:current.engine,dim:current.dim,mode:current.mode,name:source.name,
     examples:indices.map(i=>source.examples[i]),previews:indices.map(i=>source.previews[i])};
    if(downloadOnly){
     downloadJson(data.name+'-dataset.json',data);notice.textContent='Class download ready.';return;
    }
    if(data.mode!==mode)throw Error('Choose the matching '+data.mode+' model type first, then return to the library.');
    const background=mode==='sound'&&isBackground(data.name);
    const matching=classes.find(c=>background?isBackground(c.name):c.name.trim().toLowerCase()===data.name.trim().toLowerCase());
    const target=matching||classes.find(c=>!c.examples.length&&/^Class \d+$/.test(c.name));
    if(!target&&classes.length>=6)throw Error('This project already has six classes.');
    if((target?.examples.length||0)+data.examples.length>MAX_EXAMPLES)throw Error('This class would exceed '+MAX_EXAMPLES+' samples. Select fewer samples.');
    const generation=epoch;
    const {dim}=await prepareEngine(mode);
    if(data.version===4&&(data.engine!==ENGINE[mode]||data.dim!==dim))throw Error('Incompatible model engine.');
    const examples=data.version===4?data.examples.map(value=>decode(value,dim)):await convertLegacy(data.previews,mode);
    if(account!==owner||generation!==epoch)return;
    const destination=target||makeClass(data.name);
    if(!target)classes.push(destination);
    destination.name=data.name;
    destination.examples.push(...examples);destination.previews.push(...data.previews);
    expandedClasses.add(destination.id);activeClass=destination.id;invalidate();renderClasses();showView('workspace');setStep('collect');
    status('Added '+examples.length+' samples to '+destination.name+'.');
   }catch(error){if(account===owner)notice.textContent=error.message;}
  });
  busy=false;use.disabled=download.disabled=false;
 }
 controls.append(use,download);panel.append(gallery,controls,notice);
 return details;
}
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
   name.textContent=d.title;const meta=document.createElement('small');meta.textContent=(d.mode==='sound'?'Sound model':'Image model')+' · '+(d.mine?'You':d.owner_name)+' · '+d.visibility;row.append(name,meta);button('Open group',()=>openDataset(d.id));row.append(datasetClassBrowser(d.id,owner));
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
 if(datasetBusy||uploading||collecting||!account||account.role==='guest')return;
 const owner=account;datasetBusy=true;renderClasses();renderModel();
 try{await operation(owner);}catch(error){if(account===owner)datasetStatus(error.message);}
 finally{datasetBusy=false;renderClasses();renderModel();}
}
$('save-dataset').onclick=()=>datasetOperation(async owner=>{
 const title=$('dataset-title').value.trim();if(!title)throw new Error('Enter a dataset name.');
 const dim=classes.find(c=>c.examples.length).examples[0].length;
 const data={id:crypto.randomUUID(),title,mode,version:4,engine:ENGINE[mode],dim,trained:!!model,neural:model?await exportNeural(model):null,classes:classes.map(c=>({id:c.id,name:c.name,examples:c.examples.map(encode),previews:c.previews}))};
 if(account!==owner)return;if(JSON.stringify(data).length>3900000)throw Error('Group too large to save. Download individual classes or remove some samples.');
 datasetStatus('Saving your project…');const saved=await datasetRequest('','POST',data);if(account!==owner)return;if(saved.id!==data.id)throw Error('Save was not confirmed. Please try again.');const verified=await datasetRequest('/'+saved.id);if(account!==owner)return;if(verified.id!==saved.id)throw Error('The save could not be reopened. Please check the library.');dirty=false;datasetStatus('Saved and checked: '+saved.title);$('save-dialog').close();showView('library');await listDatasets();
});
function openDataset(id){
 if(dirty&&classes.some(c=>c.examples.length)&&!confirm('Replace your unsaved examples?'))return;
 return datasetOperation(async owner=>{
  const d=await datasetRequest('/'+id);if(account!==owner)return;
  if(![3,4].includes(d.version))throw Error('Unsupported dataset format.');
  const generation=epoch;status('Loading saved model group...');
  const base=await prepareEngine(d.mode);
  if(d.version===4&&(d.engine!==ENGINE[d.mode]||d.dim!==base.dim))throw Error('Incompatible neural model.');
  const restored=[];for(const c of d.classes)restored.push({id:c.id,name:c.name,examples:d.version===4?c.examples.map(e=>decode(e,base.dim)):await convertLegacy(c.previews,d.mode),previews:c.previews});
  const issue=trainingIssue(d.mode,restored);const loaded=d.version===4&&d.trained&&!issue?await restoreNeural(d.mode,restored,d.neural):null;
  if(d.mode==='sound'&&!restored.some(c=>isBackground(c.name))&&restored.length<6)restored.unshift(makeClass(BACKGROUND_NAME));
  if(account!==owner||epoch!==generation){loaded?.dispose();return;}
  setMode(d.mode);releaseModel();clearClassPanels();classes=restored;model=loaded;dirty=d.version===3||!!(d.trained&&issue);$('dataset-title').value=d.title;renderClasses();renderModel();datasetStatus(loaded?'Saved neural weights restored.':d.version===3?'Legacy images converted. Train and save a new copy.':issue?'Dataset opened. '+issue+' Train a new copy when ready.':'Dataset opened. Train the model.');showView('workspace');setStep('collect');

 });
}
function deleteDataset(id){
 if(!confirm('Delete this saved dataset?'))return;
 return datasetOperation(async owner=>{await datasetRequest('/'+id,'DELETE');if(account!==owner)return;datasetStatus('Dataset deleted.');await listDatasets();});
}
$('test-file').onchange=async event=>{
 const file=event.target.files[0];event.target.value='';if(!file||!model||uploading||datasetBusy)return;
 const generation=epoch,trained=model;uploading=true;renderClasses();$('test-file').disabled=true;
 try{const {vector}=await decodeImage(file,true);if(generation===epoch&&model===trained&&account){$('test-image').hidden=false;await showPrediction(vector,trained,generation);}}
 catch(error){status(error.message);}
 finally{if(generation===epoch){uploading=false;renderClasses();$('test-file').disabled=!model;}}
};
function openSave(){if($('save-dialog').open)return;datasetStatus('');$('save-dialog').showModal();$('dataset-title').focus();}
$('save-shell').onclick=openSave;$('save-from-test').onclick=openSave;$('close-save').onclick=()=>{if(!datasetBusy)$('save-dialog').close();};$('save-dialog').addEventListener('cancel',e=>{if(datasetBusy)e.preventDefault();});
function showView(view){if(collecting||uploading||training)return;const library=view==='library';if(library&&(stream||starting)){resetCapture();renderModel();}$('work-area').hidden=library;$('library-area').hidden=!library;$('workspace-view').setAttribute('aria-pressed',String(!library));$('library-view').setAttribute('aria-pressed',String(library));$('image').setAttribute('aria-pressed',String(!library&&mode==='image'));$('sound').setAttribute('aria-pressed',String(!library&&mode==='sound'));scheduleWires();}
let wireFrame=0;
function scheduleWires(){cancelAnimationFrame(wireFrame);wireFrame=requestAnimationFrame(drawWires);}
function drawWires(){const svg=$('flow-lines'),work=document.querySelector('.workspace');if(!svg||!work||work.clientWidth===0)return;const bounds=work.getBoundingClientRect(),train=work.querySelector('[data-panel=train]').getBoundingClientRect(),test=work.querySelector('[data-panel=test]').getBoundingClientRect();svg.setAttribute('viewBox','0 0 '+bounds.width+' '+bounds.height);svg.replaceChildren();if(window.innerWidth<=1000)return;const ns='http://www.w3.org/2000/svg';function line(a,b){const path=document.createElementNS(ns,'path'),x=a.right-bounds.left,y=(a.top+a.bottom)/2-bounds.top,tx=b.left-bounds.left,ty=(b.top+b.bottom)/2-bounds.top,m=(x+tx)/2;path.setAttribute('d','M'+x+' '+y+' C'+m+' '+y+' '+m+' '+ty+' '+tx+' '+ty);svg.append(path);}for(const c of work.querySelectorAll('.class'))line(c.getBoundingClientRect(),train);line(train,test);}
if(typeof ResizeObserver!=='undefined'){const observer=new ResizeObserver(scheduleWires);observer.observe(document.querySelector('.workspace'));for(const el of document.querySelectorAll('.workspace section'))observer.observe(el);}
window.addEventListener('resize',scheduleWires);
function setStep(step){if(!training&&(collecting||uploading))return;if(!training&&step!=='collect'&&step!=='test'&&(stream||starting)){resetCapture();renderModel();}if(!training&&step==='test'&&!model&&(stream||starting)){resetCapture();renderModel();}document.querySelector('.workspace').dataset.step=step;document.querySelectorAll('[data-step]').forEach(b=>{if(b.tagName==='BUTTON')b.setAttribute('aria-pressed',String(b.dataset.step===step));});}
$('workspace-view').onclick=()=>showView('workspace');$('library-view').onclick=()=>{showView('library');if(!$('library-area').hidden)listDatasets();};
document.querySelectorAll('button[data-step]').forEach(b=>b.onclick=()=>setStep(b.dataset.step));document.querySelectorAll('[data-next]').forEach(b=>b.onclick=()=>setStep(b.dataset.next));
$('image').onclick=()=>{changeMode('image');if(mode==='image')showView('workspace');};$('sound').onclick=()=>{changeMode('sound');if(mode==='sound')showView('workspace');};
$('add').onclick=()=>{if(classes.length<6){let n=1;while(classes.some(c=>c.name.toLowerCase()==='class '+n))n++;classes.push(makeClass('Class '+n));invalidate();renderClasses();}};
$('start').onclick=start;$('stop').onclick=()=>{resetCapture();status('Capture stopped.');renderModel();};
$('test-start').onclick=()=>{if(stream){resetCapture();renderModel();status('Capture stopped.');}else start();};
$('train').onclick=async()=>{
 if(datasetBusy||uploading||collecting||training)return;
 const issue=trainingIssue(mode,classes);if(issue){status(issue);return;}
 const generation=epoch,owner=account;training=true;datasetBusy=true;$('metrics-summary').hidden=true;cancelTraining=false;renderClasses();renderModel();$('cancel-train').hidden=false;
 const options={epochs:Math.max(1,Math.min(100,Number($('epochs').value)||50)),batchSize:Math.max(1,Math.min(64,Number($('batch-size').value)||16)),learningRate:Math.max(.0001,Math.min(.01,Number($('learning-rate').value)||.001)),validation:.2};
 $('training-progress').hidden=false;$('training-progress').max=options.epochs;$('training-progress').value=0;
 const history=[];status('Preparing neural classifier and validation samples...');
 try{const trained=await trainNeural(mode,classes,options,(point,total)=>{history.push(point);$('training-progress').value=point.epoch;$('trained').textContent='Epoch '+point.epoch+'/'+total+' | training '+Math.round(point.accuracy*100)+'% | validation '+Math.round(point.valAccuracy*100)+'%';showMetrics(history,null);},()=>cancelTraining||generation!==epoch||account!==owner);
 if(generation!==epoch||account!==owner||cancelTraining){trained.dispose();return;}
 releaseModel();model=trained;dirty=true;setStep('test');status('Your AI is ready! Try a new example.');
 }catch(error){if(account===owner)status(error.message);}
 finally{training=false;datasetBusy=false;$('cancel-train').hidden=true;$('training-progress').hidden=true;renderClasses();renderModel();}
};
$('cancel-train').onclick=()=>{cancelTraining=true;status('Stopping training...');};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='sound')resetCapture();else if(!document.hidden)recheck();});
window.addEventListener('pagehide',resetCapture);
$('export-model').onclick=async()=>{if(model){const trained=model;try{const neural=await exportNeural(trained);if(model===trained)downloadJson(($('dataset-title').value.trim()||'model')+'.json',{type:'studio-ml-model',version:4,mode,classes:trained.classes,neural});}catch(error){status(error.message);}}};
try{account=await access();$('library-view').hidden=account.role==='guest';if(account.role!=='student'&&account.role!=='guest'){
 if(!account.classes?.length)throw Error('No assigned classrooms.');
 const select=$('class-choice');for(const c of account.classes){const o=document.createElement('option');o.value=c.id;o.textContent=c.name;select.append(o);}
 const requestedClass=new URLSearchParams(location.search).get('class');
 if(account.classes.some(c=>c.id===requestedClass))select.value=requestedClass;
 account.classId=select.value;$('teacher-class').hidden=false;$('pending-section').hidden=false;
 select.onchange=async()=>{if(datasetBusy||uploading||collecting||(dirty&&classes.some(c=>c.examples.length)&&!confirm('Discard unsaved examples and switch classroom?'))){select.value=account.classId;return;}account={...account,classId:select.value};setMode('image');reset();$('dataset-title').value='';await listDatasets();};
 }$('account').textContent=account.name;$('studio').hidden=false;setMode('image');reset();if(account.role!=='guest'){await listDatasets();if(new URLSearchParams(location.search).get('view')==='library')showView('library');}status(account.role==='guest'?'Guest mode. Train and test here, or sign in to save projects.':'');const target=new URL(location.href),creation=target.searchParams.get('creation');
 if(account.role!=='guest'&&/^[a-f0-9-]{36}$/.test(creation||'')){
  target.searchParams.delete('creation');history.replaceState(history.state,'',target);await openDataset(creation);
 }
 setInterval(recheck,5000);}catch(error){status(error.message);}
