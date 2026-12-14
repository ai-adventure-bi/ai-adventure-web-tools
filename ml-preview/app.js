import {imageFeatures,audioFeatures,train,predict} from './model.js';
const $=id=>document.getElementById(id);
let mode='image',classes=[],model=[],stream=null,audio=null,analyser=null,timer=null,epoch=0,account=null,starting=false,checking=false,history=[];
const canvas=document.createElement('canvas');canvas.width=canvas.height=16;
const ctx=canvas.getContext('2d',{willReadFrequently:true});
const makeClass=name=>({id:crypto.randomUUID(),name,examples:[]});
function reset(){classes=[makeClass('Class 1'),makeClass('Class 2')];model=[];renderClasses();renderModel();}
async function access(capability=''){
 const response=await fetch('/web-hq/api/studio/ml/access'+(capability?'?capability='+capability:''),{cache:'no-store'});
 if(!response.ok)throw new Error(response.status===401?'Sign in to Web HQ as a student first.':'Machine Learning Studio or this capture type is unavailable for your classroom.');
 return response.json();
}
function status(text){$('status').textContent=text;}
function renderClasses(){
 $('classes').replaceChildren(...classes.map(c=>{
  const card=document.createElement('div');card.className='class';
  const input=document.createElement('input');input.value=c.name;input.maxLength=40;input.setAttribute('aria-label','Class name');
  input.onchange=()=>{c.name=input.value.trim()||'Unnamed';invalidate();renderClasses();};
  const controls=document.createElement('div');controls.className='controls';
  const count=document.createElement('span');count.textContent=c.examples.length+' examples';
  const capture=document.createElement('button');capture.textContent='Add example';capture.disabled=!stream||c.examples.length>=100;
  capture.onclick=()=>{const features=currentFeatures();if(!features){status('Wait for the capture to be ready.');return;}c.examples.push(features);invalidate();renderClasses();};
  const remove=document.createElement('button');remove.textContent='Undo example';remove.disabled=!c.examples.length;
  remove.onclick=()=>{c.examples.pop();invalidate();renderClasses();};
  const del=document.createElement('button');del.textContent='Remove class';del.disabled=classes.length<=2;
  del.onclick=()=>{classes=classes.filter(i=>i.id!==c.id);invalidate();renderClasses();};
  controls.append(count,capture,remove,del);card.append(input,controls);return card;
 }));
 $('add').disabled=classes.length>=6;
 $('train').disabled=classes.some(c=>c.examples.length<5);
}
function renderModel(){ $('trained').textContent=model.length?'Model trained. Start capture to test it.':'Collect examples or retrain after changes.';if(!model.length){$('predictions').replaceChildren();$('winner').textContent='';}}
function invalidate(){model=[];renderModel();}
function resetCapture(){epoch++;starting=false;clearInterval(timer);timer=null;stream?.getTracks().forEach(t=>t.stop());stream=null;audio?.close().catch(()=>{});audio=null;analyser=null;history=[];$('video').srcObject=null;$('video').hidden=true;$('meter').hidden=true;$('stop').disabled=true;$('start').disabled=false;renderClasses();}
function clearAccount(){resetCapture();classes=[];model=[];account=null;$('studio').hidden=true;$('account').textContent='';}
function changeMode(next){if(mode===next)return;if(classes.some(c=>c.examples.length)&&!confirm('Switching model type clears the current examples. Continue?'))return;resetCapture();mode=next;$('image').setAttribute('aria-pressed',String(mode==='image'));$('sound').setAttribute('aria-pressed',String(mode==='sound'));$('start').textContent=mode==='image'?'Start camera':'Start microphone';$('capture-note').textContent=mode==='image'?'Capture different angles and backgrounds for each class.':'Hold a sound for about one second, then add an example. Include a quiet/background class.';reset();}
function currentFeatures(){
 if(mode==='image'&&stream&&$('video').readyState>=2){ctx.drawImage($('video'),0,0,16,16);return imageFeatures(ctx.getImageData(0,0,16,16).data);}
 if(mode==='sound'&&history.length>=5)return history[0].map((_,i)=>history.reduce((sum,f)=>sum+f[i],0)/history.length);
 return null;
}
function tick(){
 if(analyser){const spectrum=new Uint8Array(analyser.frequencyBinCount);analyser.getByteFrequencyData(spectrum);const f=audioFeatures(spectrum,audio.sampleRate,analyser.fftSize);history.push(f);if(history.length>5)history.shift();
 const m=$('meter').getContext('2d');m.clearRect(0,0,240,70);m.fillStyle='#96cd9a';f.forEach((v,i)=>m.fillRect(i*34+4,70-v*70,24,v*70));}
 if(!model.length)return;
 const f=currentFeatures();if(!f)return;
 const scores=predict(model,f);
 $('predictions').replaceChildren(...scores.map(c=>{const row=document.createElement('div');row.className='score';const label=document.createElement('label');const name=document.createElement('span');name.textContent=c.name;const score=document.createElement('span');score.textContent=Math.round(c.score*100)+'%';label.append(name,score);const bar=document.createElement('div');bar.className='bar';const fill=document.createElement('span');fill.style.width=(c.score*100)+'%';bar.append(fill);row.append(label,bar);return row;}));
 $('winner').textContent=scores[0]?'Closest class: '+scores[0].name:'';
}
async function start(){
 if(starting||stream||!account)return;
 const generation=++epoch;starting=true;$('start').disabled=true;
 let acquired=null;let context=null;
 try{
  if(!navigator.mediaDevices?.getUserMedia)throw new Error('This browser needs HTTPS and media permissions.');
  // Resume Web Audio in the tap handler, before the asynchronous permission check.
  if(mode==='sound'){const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw new Error('Web Audio is unavailable.');context=new Audio();await context.resume();}
  const identity=await access(mode==='image'?'camera':'microphone');
  if(generation!==epoch||document.hidden)return;
  if(identity.id!==account.id||identity.classId!==account.classId){clearAccount();return;}
  acquired=await navigator.mediaDevices.getUserMedia(mode==='image'?{video:{facingMode:'environment',width:{ideal:320},height:{ideal:240}},audio:false}:{video:false,audio:true});
  if(generation!==epoch||document.hidden)return;
  const after=await access(mode==='image'?'camera':'microphone');
  if(generation!==epoch||document.hidden)return;
  if(after.id!==account.id||after.classId!==account.classId){clearAccount();return;}
  stream=acquired;acquired=null;audio=context;context=null;
  if(mode==='image'){$('video').srcObject=stream;$('video').hidden=false;await $('video').play();}
  else{analyser=audio.createAnalyser();analyser.fftSize=2048;analyser.smoothingTimeConstant=0;audio.createMediaStreamSource(stream).connect(analyser);$('meter').hidden=false;}
  if(generation!==epoch)return;
  stream.getTracks().forEach(t=>t.addEventListener('ended',()=>{if(generation===epoch)resetCapture();}));
  $('stop').disabled=false;renderClasses();status('Capture ready.');timer=setInterval(tick,150);
 }catch(error){if(generation===epoch){resetCapture();status(error.message||'Capture could not start.');}}
 finally{acquired?.getTracks().forEach(t=>t.stop());context?.close().catch(()=>{});if(generation===epoch){starting=false;$('start').disabled=!!stream;}}
}
async function recheck(){
 if(checking||!account)return;checking=true;const previous=account,active=stream||starting;
 try{const identity=await access(active?(mode==='image'?'camera':'microphone'):'');if(account===previous&&(identity.id!==previous.id||identity.classId!==previous.classId)){clearAccount();status('Your account changed. Reload to continue.');}}
 catch(error){if(account===previous){resetCapture();try{const identity=await access();if(identity.id!==previous.id||identity.classId!==previous.classId)clearAccount();}catch{clearAccount();}status(error.message);}}
 finally{checking=false;}
}
$('image').onclick=()=>changeMode('image');$('sound').onclick=()=>changeMode('sound');
$('add').onclick=()=>{if(classes.length<6){classes.push(makeClass('Class '+(classes.length+1)));invalidate();renderClasses();}};
$('start').onclick=start;$('stop').onclick=()=>{resetCapture();status('Capture stopped.');};
$('train').onclick=()=>{try{model=train(classes);renderModel();status('Model trained.');}catch(error){status(error.message);}};
document.addEventListener('visibilitychange',()=>{if(document.hidden)resetCapture();else recheck();});
window.addEventListener('pagehide',resetCapture);
try{account=await access();$('account').textContent=account.name;$('studio').hidden=false;reset();status('Ready. Choose a model type.');setInterval(recheck,5000);}catch(error){status(error.message);}
