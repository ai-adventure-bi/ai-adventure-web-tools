import {requireStudioLogin} from '/studio-login.js';
import {importModelForEditor} from './model-import.js';
import {reviewSimplifiedModel} from './import-preview.js';
import {readStoredProject} from './files.js';
import {Workshop} from './workshop.js';
import {mountAccountImageReview} from './account-image-review.js';
import {mountAccountProjects} from './account-projects.js';
import {mountWorkshopPanel} from './workshop-panel.js';
mountWorkshopPanel();
const $=id=>document.getElementById(id);
let staffMode=false,localModel=false,localModelName='model',modelImportBusy=false;
let imageHistory=[],imageConversationId, imageConversationKey='';
let code='',token='',chosenImage=null,chosenImageUrl='',imageBusy=false,imagePreviewReady=false,teacherPreview=false,pollTimer,savedRevision=-1,feedbackTimer,currentStage=0,viewEpoch=0,loadedCode='',loadedVersion='',lastState=null,statusRequest=null,saveBusy=false;
const say=(text,error=false)=>{$('message').textContent=text;$('message').classList.toggle('error',error);const feedback=$('canvasFeedback');feedback.textContent=text;feedback.classList.toggle('error',error);feedback.hidden=false;clearTimeout(feedbackTimer);if(!error)feedbackTimer=setTimeout(()=>feedback.hidden=true,6000);};
const app=new Workshop($('viewport'),workshop=>{
 $('empty').hidden=workshop.objects.length>0;$('undo').disabled=!workshop.past.length;$('redo').disabled=!workshop.future.length;
 $('selection').textContent=workshop.selected?.name||'Tap a shape to select it';
 $('objectList').replaceChildren(new Option('Choose a shape',''),...workshop.objects.map((m,i)=>new Option(m.name,String(i))));
 if(workshop.selected)$('objectList').value=String(workshop.objects.indexOf(workshop.selected));
 document.querySelectorAll('[data-brush]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.brush===workshop.mode)));
 $('lookAround').setAttribute('aria-pressed',String(workshop.mode==='orbit'));
 document.querySelectorAll('[data-selection-kind]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.selectionKind===workshop.selectionCut?.kind)));
 $('saveState').textContent=localModel?'Local model · download your changes to keep them':teacherPreview?'Teacher editing · release when ready':!workshop.objects.length?'Start with a shape or your approved model':workshop.revision===savedRevision?'Saved':'Changes not saved';
 syncSaveButtons(workshop);if(!saveBusy&&workshop.revision!==savedRevision&&$('saveActivity').dataset.state==='success')$('saveActivity').hidden=true;
 renderSceneObjects(workshop);syncWorkTabs(workshop.workspace||'arrange');
});
function stage(n){currentStage=n;$('message').hidden=n===1;$('startScreen').hidden=true;$('labMain').hidden=false;$('journey').hidden=false;document.querySelector('.canvasPanel').hidden=n===0||n===1;$('labMain').classList.toggle('imageOnly',n===0||n===1);document.querySelectorAll('[data-panel]').forEach(el=>el.hidden=Number(el.dataset.panel)!==n);document.querySelectorAll('[data-stage]').forEach(el=>{if(Number(el.dataset.stage)===n)el.setAttribute('aria-current','step');else el.removeAttribute('aria-current');});}
async function accountRequest(path,data){
 const response=await fetch('/web-hq/api/studio/lab3d/'+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)});
 const result=await response.json().catch(()=>({}));
 if(!response.ok)throw Error(result.error||'3D Lab account service is unavailable.');
 return result;
}
async function beginImage(composer){
 try{
  studentOnly();
  const user=await requireStudioLogin();if(!user)return;
  if(user.role!=='student')throw Error('Use the classroom review panel to manage student images.');
  if(composer&&!user.keySaved)throw Error('Ask your teacher to link HeyOtto in Studio, or upload an image.');
  resetImageConversation();
  stage(0);
  $('imageComposer').hidden=!composer;
  document.querySelector('.imageUploadAlternative').open=!composer;
  $('imagePageTitle').textContent=composer?'Create an image':'Choose your image';
  $('imagePageIntro').textContent='Choose an image and send it to your teacher for review.';
  $(composer?'prompt':'imageFile').focus();
 }catch(error){$('startError').textContent=error.message;}
}
$('beginForm').onsubmit=event=>{event.preventDefault();void beginImage(true);};
$('startUpload').onclick=()=>void beginImage(false);
$('newWorkshop').onclick=()=>showAccountWorkshop();
$('teacherToggle').onclick=async()=>{
 try{
  const user=await requireStudioLogin();
  if(!user)return;
  if(user.role==='student')throw Error('The classroom Print Room is for teachers.');
  $('startAgain').click();
  const panel=$('accountWorkshopPrintRoom');panel.open=true;
  panel.scrollIntoView({block:'start'});
 }catch(error){$('startError').textContent=error.message;}
};
$('uploadModel').onclick=()=>{studentOnly();$('modelFile').click();};
$('modelFile').onchange=async()=>{const file=$('modelFile').files[0];if(!file)return;try{studentOnly();if(app.objects.length&&app.revision!==savedRevision&&!confirm('Open this model? Save a device copy first if you want to keep unsaved edits.'))return;modelImportBusy=true;$('uploadModel').disabled=true;$('uploadModel').textContent='Processing model…';$('uploadModel').classList.add('isBusy');$('modelUploadStatus').textContent='Opening model…';syncSaveButtons(app);const controller=new AbortController();$('cancelModelImport').hidden=false;$('cancelModelImport').onclick=()=>controller.abort();const data=await importModelForEditor(file,{signal:controller.signal,onProgress:message=>$('modelUploadStatus').textContent=message});$('cancelModelImport').hidden=true;if(data.importSummary&&!await reviewSimplifiedModel(data)){$('modelUploadStatus').textContent='Upload cancelled. Your current model is unchanged.';return;}app.loadProject(data);viewEpoch++;clearTimeout(pollTimer);localModel=true;staffMode=false;code='';document.querySelectorAll('.projectCode').forEach(el=>el.value='');loadedCode='';loadedVersion='';lastState=null;savedRevision=-1;localModelName=file.name.replace(/\.[^.]+$/,'').replace(/[^a-zA-Z0-9_-]/g,'-').slice(0,80)||'model';stage(2);document.querySelector('[data-stage="2"]').hidden=false;document.querySelector('[data-stage="2"]').disabled=false;app.setMode('orbit');$('staffGenerationNotice').hidden=true;say('Model opened on this device. Edit it, then use Download edited STL or Save project to device.');$('modelUploadStatus').textContent='';}catch(error){$('modelUploadStatus').textContent=error.message;say(error.message,true);}finally{modelImportBusy=false;$('cancelModelImport').hidden=true;$('uploadModel').disabled=false;$('uploadModel').textContent='Upload a 3D model →';$('uploadModel').classList.remove('isBusy');$('modelFile').value='';$('export').textContent=localModel?'Download edited STL':'Export STL';app.changed();}};
$('startAgain').onclick=()=>{$('startScreen').hidden=false;$('labMain').hidden=true;$('journey').hidden=true;};
async function resumeProject(){studentOnly();const requestCode=code,epoch=++viewEpoch,current=()=>!teacherPreview&&code===requestCode&&viewEpoch===epoch,file=await api('resume',{original:$('openOriginal').checked});if(!current())return;if(file.kind==='project'){const response=await fetch(file.url);if(!response.ok)throw Error('Could not open your saved Workshop. Try again.');const data=await readStoredProject(response);if(!current())return;app.loadProject(data);if(typeof data.metadata?.originalPrompt==='string')$('prompt').value=data.metadata.originalPrompt;}else await app.importGLB(file.url,current);if(!current())return;loadedCode=code;loadedVersion=file.version||lastState?.version||'';savedRevision=app.revision;stage(2);app.changed();say('Your saved model is open. Save project keeps your edits; Finish sends it for printing.');scheduleStatus();}

function button(id,action){$(id).addEventListener('click',async()=>{const b=$(id);b.disabled=true;try{await action();}catch(e){say(e.message,true);}finally{b.disabled=false;syncSaveButtons(app);if(id==='generateImage'||id==='toGenerate')syncImageControls();$('undo').disabled=!app.past.length;$('redo').disabled=!app.future.length;}});}
async function api(action,data={},admin=false){
 const response=await fetch('/api/3d-lab',{method:'POST',headers:{'content-type':'application/json',...((admin||staffMode)&&token?{Authorization:`Bearer ${token}`}:{}) ,},body:JSON.stringify({action,code,...(staffMode&&!admin?{staff:true}:{}),...data})});
 const body=await response.json();if(!response.ok)throw Error(body.error||'Something went wrong. Try again.');return body.result;
}
function studentOnly(){if(saveBusy||imageBusy||modelImportBusy)throw Error('Wait for the current request to finish first.');if(teacherPreview)throw Error('Close the teacher preview before opening a student project.');}
function renderSceneObjects(workshop){
 const list=$('sceneObjectList'),query=$('objectSearch').value.trim().toLowerCase();list.replaceChildren();$('objectCount').textContent=String(workshop.objects.length);
 workshop.objects.forEach((m,index)=>{if(query&&!m.name.toLowerCase().includes(query))return;const row=document.createElement('div');row.className='sceneObjectRow';row.classList.toggle('selected',m===workshop.selected);
  const choose=document.createElement('button');choose.textContent=`◇  ${m.name}`;choose.setAttribute('aria-pressed',String(m===workshop.selected));choose.title='Select this object, including if it is inside another';choose.onclick=()=>{app.select(m);};
  const eye=document.createElement('button');eye.textContent=m.visible?'◉':'○';eye.setAttribute('aria-label',`${m.visible?'Hide':'Show'} ${m.name}`);eye.title=m.visible?'Hide object in viewer':'Show object';eye.onclick=()=>{try{app.toggleVisibility(index);say(m.visible?'Object shown.':'Object hidden in the viewer. It remains in your saved project and STL.');}catch(e){say(e.message,true);}};row.append(choose,eye);list.append(row);
 });if(!list.children.length){const empty=document.createElement('p');empty.className='hint';empty.textContent=workshop.objects.length?'No matching objects.':'Your shapes will appear here.';list.append(empty);}
}
function syncWorkTabs(panel){if(panel==='arrange')panel='sculpt';document.querySelectorAll('[data-worktab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.worktab===panel)));document.querySelectorAll('[data-workpanel]').forEach(p=>p.hidden=p.dataset.workpanel!==panel);$('lookAround').hidden=panel!=='sculpt';}
document.querySelectorAll('[data-selection-kind]').forEach(b=>b.onclick=()=>{app.selectionCut.kind=b.dataset.selectionKind;app.orbit.enabled=true;document.querySelectorAll('[data-selection-kind]').forEach(other=>other.setAttribute('aria-pressed',String(other===b)));});
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
async function base64(blob){const b=new Uint8Array(await blob.arrayBuffer());let text='';for(let i=0;i<b.length;i+=16384)text+=String.fromCharCode(...b.subarray(i,i+16384));return btoa(text);}
async function packed(blob){if(!globalThis.CompressionStream)throw Error('This browser needs a newer version for classroom saving. You can still save a project to this device.');const result=await base64(await new Response(blob.stream().pipeThrough(new CompressionStream('gzip'))).blob());if(result.length>4e6)throw Error('This scene is too large for classroom upload. Save to this device and ask your teacher for help.');return result;}
function project(){return {...app.serialize(),metadata:{projectCode:code,originalPrompt:$('prompt').value,updatedAt:new Date().toISOString()}};}
function activity(state,title,detail=''){const box=$('saveActivity');box.hidden=false;box.dataset.state=state;$('saveActivityTitle').textContent=title;$('saveActivityDetail').textContent=detail;}
function syncSaveButtons(workshop){if(!teacherPreview)$('restoreApproved').hidden=localModel;if(localModel)$('submissionState').textContent='This model stays on this device. Download an edited STL or save an editable project to keep your changes.';for(const field of document.querySelectorAll('.projectCode'))field.disabled=saveBusy;$('startAgain').disabled=saveBusy||imageBusy||modelImportBusy;$('teacherToggle').disabled=saveBusy||imageBusy||modelImportBusy;$('cloudSave').disabled=saveBusy;$('cloudSave').classList.toggle('isBusy',saveBusy);$('cloudSave').textContent=saveBusy?'Saving…':localModel?'Save to Studio':'Save project';$('finishProject').disabled=saveBusy||!!lastState?.submitted&&workshop.revision===savedRevision;$('finishProject').classList.toggle('isBusy',saveBusy);$('finishProject').textContent=localModel?'Classroom printing':saveBusy&&$('saveActivity').dataset.operation==='send'?'Sending to Print Room…':$('finishProject').disabled&&!saveBusy?'✓ Sent to Print Room':'Send to Print Room →';}
async function persist(submit=false){
 studentOnly();if(localModel){const user=await requireStudioLogin();if(!user)return;if(user.role!=='student')throw Error('Use a student account to save and queue classroom models.');const panel=$('accountProjects');panel.hidden=false;panel.open=true;panel.scrollIntoView({block:'center'});return;}if(saveBusy)return;if(!code)throw Error('Enter your project code first.');if(!app.objects.length)throw Error('Create or open a sculpture first.');
 if(submit&&!app.reviewConnections())throw Error('Floating parts found. Attach or remove them before sending to print.');
 saveBusy=true;clearTimeout(pollTimer);$('saveActivity').dataset.operation=submit?'send':'save';activity('busy',submit?'Saving & sending your model…':'Saving your project…','Please keep this tab open. Your previous saved version is kept until this finishes.');syncSaveButtons(app);
 let revision=app.revision;try{await new Promise(resolve=>setTimeout(resolve,0));revision=app.revision;const reuseSaved=submit&&revision===savedRevision&&!!loadedVersion,payload=reuseSaved?undefined:await packed(new Blob([JSON.stringify(project())]));$('saveActivityDetail').textContent=submit?'Uploading your edits and preparing the print file…':'Uploading your edits…';const result=await api(submit?'submit':'save',{baseVersion:loadedVersion||undefined,packed:payload});savedRevision=revision;loadedVersion=result.version||loadedVersion;lastState={...lastState,submitted:submit,printed:false,version:loadedVersion,editsApproved:false};
 activity('success',submit?'✓ Sent to Print Room successfully':'✓ Project saved successfully',app.revision!==revision?'That version is saved. You have newer unsaved changes.':submit?'Your teacher can now open these edits. Sending again after more edits replaces this submission.':'Your latest edits are saved to project '+code+'.');$('submissionState').textContent=submit?'✓ Sent to Print Room · awaiting final print review':'Draft saved. Send to Print Room when you are ready.';say(submit?'✓ Your edited model is now in the Print Room.':'✓ Your latest edits have been saved.');if(!submit)app.reviewConnections();return result;
 }catch(error){activity('error',submit?'Sending did not finish':'Saving did not finish',error.message);throw error;}finally{saveBusy=false;app.changed();scheduleStatus();}
}
const save=()=>persist(false);
document.querySelectorAll('[data-stage]').forEach(el=>el.onclick=()=>stage(Number(el.dataset.stage)));
document.querySelectorAll('.projectCode').forEach(el=>{el.placeholder='e.g. A7B2K9';el.setAttribute('autocapitalize','characters');el.oninput=()=>{staffMode=false;localModel=false;$('staffGenerationNotice').hidden=true;code=el.value.toUpperCase().replace(/\s/g,'');document.querySelectorAll('.projectCode').forEach(other=>{if(other!==el)other.value=code;});viewEpoch++;loadedCode='';loadedVersion='';lastState=null;clearTimeout(pollTimer);renderMultiview({});if(code.length===6||code.length===24)scheduleStatus(500);};});
function syncImageControls(){ $('generateImage').disabled=imageBusy;$('generateImage').classList.toggle('isBusy',imageBusy);$('generateImage').textContent=imageBusy?'Working with your image…':imageHistory.length?'Send image edit to HeyOtto':'Generate image with HeyOtto';$('newImageConversation').disabled=imageBusy;$('editImage').disabled=imageBusy||!imageHistory.length;$('imageActions').hidden=!chosenImageUrl&&!chosenImage&&!imageHistory.length;$('imagePromptLabel').textContent=imageHistory.length?'What would you like to change?':'Describe your idea and art style';$('toGenerate').textContent=staffMode?'Use this image for my model →':'Send this image for teacher approval →';$('toGenerate').disabled=imageBusy||!imagePreviewReady||!chosenImage&&!chosenImageUrl;$('imageFile').disabled=imageBusy;$('prompt').disabled=imageBusy;syncSaveButtons(app);}
function imageActivity(state,title,detail=''){const box=$('imageGenerationActivity');box.hidden=false;box.dataset.state=state;$('imageGenerationTitle').textContent=title;$('imageGenerationDetail').textContent=detail;}
function setImageSource(url){const image=$('imagePreview'),previous=image.src;if(previous.startsWith('blob:'))URL.revokeObjectURL(previous);image.src=url;image.hidden=false;}
function chooseGeneratedImage(url){chosenImage=null;chosenImageUrl=url;imagePreviewReady=false;const image=$('imagePreview');image.onload=()=>{if(chosenImageUrl!==url)return;imagePreviewReady=true;syncImageControls();};image.onerror=()=>{if(chosenImageUrl!==url)return;imagePreviewReady=false;imageActivity('error','The preview could not load','No new image has been requested. Check your connection before sending this image.');syncImageControls();};setImageSource(url);for(const b of $('generatedImages').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.url===url));syncImageControls();}
button('generateImage',async()=>{studentOnly();const prompt=$('prompt').value.trim();if(!prompt)throw Error('Describe the image you want to create.');const requestId=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');imageBusy=true;imageActivity('busy','Otto is creating your image…','Please keep this tab open. The image will appear here when it is ready.');syncImageControls();
 try{const result=await accountRequest('otto-image',{prompt,requestId,confirm:true,history:imageHistory,selectedImage:imageHistory.length?chosenImageUrl:undefined});imageHistory=result.history||[...imageHistory,{role:'user',content:prompt},{role:'assistant',content:result.reply||'Your image is ready.'}];imageConversationId=result.conversationId;$('prompt').value='';if(!result.images.length){$('imageReply').textContent=(result.reply||'Please describe your change.').replace(/https?:\/\/[^\s<>]+/g,'').trim();$('imageReply').hidden=false;$('imageComposer').hidden=false;imageActivity('success','Otto replied','Your previous image is still selected.');return;}$('imageReply').hidden=true;$('imageComposer').hidden=true;const list=$('generatedImages');list.replaceChildren();list.hidden=result.images.length<2;chosenImage=null;chosenImageUrl='';imagePreviewReady=false;const old=$('imagePreview').src;if(old.startsWith('blob:'))URL.revokeObjectURL(old);$('imagePreview').hidden=true;$('imagePreview').removeAttribute('src');for(const [i,url] of result.images.entries()){const choose=document.createElement('button'),thumbnail=document.createElement('img'),label=document.createElement('span');choose.type='button';choose.dataset.url=url;choose.setAttribute('aria-pressed','false');thumbnail.src=url;thumbnail.alt='Image '+(i+1);thumbnail.referrerPolicy='no-referrer';label.textContent='Choose image '+(i+1);choose.append(thumbnail,label);choose.onclick=()=>chooseGeneratedImage(url);list.append(choose);}if(result.images.length===1){chooseGeneratedImage(result.images[0]);imageActivity('success','Your image is ready','Check the preview, then send it to your teacher for approval.');}else{imageActivity('success','Your images are ready','Choose the image you want to turn into a model.');}
 }catch(error){imageActivity('error','The image request could not finish',error.message);throw error;}finally{imageBusy=false;syncImageControls();}
});
function resetImageConversation(){imageHistory=[];imageConversationId=undefined;imageConversationKey='';$('imageReply').hidden=true;$('prompt').value='';syncImageControls();}
$('newImageConversation').onclick=()=>{if(imageBusy)return;resetImageConversation();$('imageComposer').hidden=false;$('prompt').focus();};
$('editImage').onclick=()=>{if(imageBusy||!imageHistory.length)return;$('imageComposer').hidden=false;$('prompt').placeholder='For example: make the wings smaller, keeping everything else the same';$('prompt').focus();};
$('imageFile').onchange=async()=>{try{const file=$('imageFile').files[0];if(!file)return;if(file.size>3e6)throw Error('Choose an image smaller than 3 MB.');resetImageConversation();chosenImage=file;chosenImageUrl='';imagePreviewReady=true;$('imagePreview').onload=null;$('imagePreview').onerror=null;setImageSource(URL.createObjectURL(file));$('imageComposer').hidden=true;$('generatedImages').replaceChildren();$('generatedImages').hidden=true;$('imageGenerationActivity').hidden=true;syncImageControls();say('Image chosen. Send it to your teacher for approval when ready.');}catch(e){say(e.message,true);}};
button('toGenerate',async()=>{
 studentOnly();
 if(!imagePreviewReady||(!chosenImage&&!chosenImageUrl))throw Error('Choose an image first.');
 const actor=await requireStudioLogin();if(!actor)return;
 const title=window.prompt('Name this image','My 3D Lab image')?.trim().slice(0,60);
 if(!title)return;
 imageBusy=true;syncImageControls();
 try{
  const image=chosenImageUrl?{generatedUrl:chosenImageUrl}:{dataUrl:'data:'+chosenImage.type+';base64,'+await base64(chosenImage)};
  await accountRequest('images',{id:crypto.randomUUID(),title,...image});
  $('startAgain').click();
  const panel=$('accountImageReview');panel.open=true;
  panel.querySelector('[data-refresh-images]').click();
  $('startError').textContent='Image sent for teacher review.';
 }finally{imageBusy=false;syncImageControls();}
});
button('explore',()=>stage(2));button('frame',()=>app.fit());button('undo',()=>app.undo());button('redo',()=>app.redo());
$('objectList').onchange=()=>{app.select($('objectList').value===''?null:app.objects[Number($('objectList').value)]);};
document.querySelectorAll('[data-transform]').forEach(el=>el.onclick=()=>{app.setTransform(el.dataset.transform);$('brush').value='orbit';document.querySelectorAll('[data-transform]').forEach(b=>b.setAttribute('aria-pressed',String(b===el)));setToolText('Arrange: drag a coloured handle to change your selected object.');});
document.querySelectorAll('[data-shape]').forEach(el=>el.onclick=()=>{try{app.add(el.dataset.shape);say('Shape added. Move it, resize it or try a sculpting brush.');}catch(e){say(e.message,true);}});
button('duplicate',()=>app.duplicate());button('delete',()=>{if(app.selected&&confirm(`Delete ${app.selected.name}? You can undo this.`))app.remove();});
button('focusObject',()=>app.focusSelected());$('objectSearch').oninput=()=>renderSceneObjects(app);
const brushHelp={orbit:'Look around: drag to turn; pinch or scroll to zoom.',pull:'Build up: draw over the surface to pull it out. Each stroke has its own Undo.',push:'Carve in: gently reshape inward along the surface. Small steps limit folding; use Select & cut to remove a region.',inflate:'Inflate: expand the surface to build up a fuller shape.',deflate:'Shrink: gently tuck the visible surface inward.',smooth:'Smooth: soften the outer surface with less overall shrinkage. Use a light strength to preserve detail.',flatten:'Flatten: the first touch sets the plane. Draw over a small area to level it.'};
function setToolText(text){$('brushHelp').textContent=text;$('navigationHint').textContent=app.mode==='orbit'?'Drag to turn · pinch or scroll to zoom':'Draw to sculpt · two fingers to pan / zoom';$('toolPill').textContent=app.mode==='orbit'?'LOOK AROUND':({pull:'BUILD UP',push:'CARVE IN',inflate:'INFLATE',deflate:'SHRINK',smooth:'SMOOTH',flatten:'FLATTEN'}[app.mode]||'WORKSHOP');}
function chooseBrush(mode){if(mode!=='orbit')app.workspace='sculpt';app.setMode(mode);$('brush').value=mode;setToolText(brushHelp[mode]);}
$('brush').onchange=()=>chooseBrush($('brush').value);
document.querySelectorAll('[data-brush]').forEach(el=>el.onclick=()=>{try{chooseBrush(el.dataset.brush);}catch(e){say(e.message,true);}});
button('lookAround',()=>chooseBrush('orbit'));
$('radius').oninput=()=>{app.radius=Number($('radius').value);$('radiusValue').textContent=`${app.radius} mm`;app.cursor.visible=false;app.render();};
$('strength').oninput=()=>{app.strength=Number($('strength').value)/5;$('strengthValue').textContent=Number($('strength').value)<=3?'Gentle':Number($('strength').value)<=6?'Medium':'Strong';};
let worktab='arrange';
function activateWorkspace(panel){worktab=panel;app.setWorkspace(panel);$('brush').value=app.mode;setToolText(brushHelp[app.mode]||brushHelp.orbit);syncWorkTabs(panel);}
document.querySelectorAll('[data-worktab]').forEach(el=>el.onclick=()=>{try{activateWorkspace(el.dataset.worktab);}catch(e){say(e.message,true);}});
window.addEventListener('keydown',e=>{if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||e.target.isContentEditable)return;if((e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase())){e.preventDefault();if(e.key.toLowerCase()==='y'||e.shiftKey)app.redo();else app.undo();}});
window.addEventListener('beforeunload',e=>{if(imageBusy||saveBusy||app.objects.length&&app.revision!==savedRevision){e.preventDefault();e.returnValue='';}});
button('inspect',()=>{const m=app.inspect();$('metrics').textContent=`${m.triangles.toLocaleString()} triangles · ${m.components} connected component(s) · ${m.boundaryEdges} boundary edges · ${m.nonManifoldEdges} edges shared by more than two triangles. Size: ${m.dimensions.map(v=>v.toFixed(1)).join(' × ')} mm. This does not prove printability.`;});
button('downloadProject',()=>{studentOnly();download(new Blob([JSON.stringify(project())],{type:'application/json'}),'3d-lab-project.json');const connected=app.reviewConnections();say(connected?'Editable project saved to your device.':'Draft saved to your device. Floating parts must be connected before printing.',!connected);});
$('projectFile').onchange=async()=>{try{studentOnly();const file=$('projectFile').files[0];if(!file)return;if(file.size>40*1024*1024)throw Error('This project is too large.');const data=JSON.parse(await file.text());app.loadProject(data);if(typeof data.metadata?.originalPrompt==='string')$('prompt').value=data.metadata.originalPrompt;say('Project opened.');}catch(e){say(e.message,true);}};
button('export',()=>{studentOnly();if(!localModel&&!app.reviewConnections())throw Error('Floating parts found. Attach or remove detached sections before exporting an STL.');download(new Blob([app.stl()],{type:'application/octet-stream'}),localModel?localModelName+'-edited.stl':'3d-lab-sculpture.stl');say('STL exported. Ask your teacher to check it in a slicer before printing.');});
button('cloudSave',save);
button('loadProject',async()=>{studentOnly();const {url}=await api('file',{kind:'project'});const response=await fetch(url);if(!response.ok)throw Error('Could not open the saved project.');app.loadProject(await readStoredProject(response));stage(2);say('Your editable project is open.');});
function scheduleStatus(delay=5000){clearTimeout(pollTimer);if(code&&!localModel&&!teacherPreview&&!saveBusy)pollTimer=setTimeout(()=>{if(!teacherPreview)void status();},delay);}
async function status({passive=false}={}){
 if(!code||localModel||teacherPreview||saveBusy)return {status:'changed'};const requestCode=code,epoch=viewEpoch,key=requestCode+':'+epoch+':'+passive;
 if(statusRequest?.key===key)return statusRequest.promise;
 const promise=(async()=>{try{const state=await api('status',{passive});if(code!==requestCode||teacherPreview||saveBusy||viewEpoch!==epoch)return {status:'changed'};lastState=state;$('progressError').textContent='';
 const running=state.status==='processing'&&!state.multiviewReady,reserved=state.status==='reserved',imageWaiting=state.imageSubmitted&&state.imageApproval==='pending',approved=(state.approval==='approved'&&state.status==='ready')||(staffMode&&['ready','review'].includes(state.status));
 const canGenerate=state.imageApproval==='approved'&&!['processing','reserved'].includes(state.status)&&(staffMode||!['review','ready'].includes(state.status)&&state.viewUsed<state.viewAllowance);
 for(const n of [2]){const step=document.querySelector('[data-stage="'+n+'"]');step.hidden=currentStage===1&&!approved;step.disabled=!!code&&!approved;}
 $('generate').hidden=!canGenerate;$('spendLabel').hidden=!canGenerate;$('generate').disabled=!canGenerate;$('openApproved').hidden=!approved;$('openApproved').disabled=!approved;
 let message=state.multiviewReady?'Your four views are ready. Check them below.':running?(state.phase==='views'?'Creating your four views…':'Building your 3D model…'):reserved?'Starting your generation. Please wait…':state.status==='review'&&!staffMode?'Model ready · pending teacher approval':approved?(staffMode?'✓ Model ready · open the Workshop or generate again':'✓ Model approved · ready for the Workshop'):imageWaiting?'Image pending teacher approval':state.imageApproval==='rejected'?'Your teacher has asked for a different image.':state.approval==='rejected'?'Your teacher has asked for model changes.':canGenerate?'✓ Image approved · ready to generate four views':state.status==='failed'?'Generation could not finish. Your teacher can check the saved job.':'Choose an image and send it to your teacher.';
 $('generationState').textContent=message;$('generationState').classList.toggle('approved',approved||canGenerate);$('generationProgress').hidden=!(running||reserved);const progress=$('modelProgress');if(Number.isFinite(state.progress))progress.value=Math.min(99,Math.max(0,state.progress));else progress.removeAttribute('value');$('progressDetail').textContent=state.progress>=99?'Finishing and saving your model. This can take a little longer.':running?'You can leave and return using your project code.':'';
 $('submissionState').textContent=state.printed?'✓ Marked as printed':state.submitted?(state.editsApproved?'✓ Approved for printing · in the Print Room':'✓ Sent to Print Room · awaiting final print review'):'Save project keeps your edits. Finish sends them to your teacher for printing.';
 if(!saveBusy)syncSaveButtons(app);
 renderMultiview(state);
 if(approved&&currentStage===2&&loadedCode===code&&loadedVersion&&state.version&&state.version!==loadedVersion&&state.editsApproved){if(app.revision===savedRevision)await resumeProject();else{$('submissionState').textContent='Your teacher released an updated model. Save a device copy of your current edits before reopening it.';}}
 return state;
 }catch(error){if(code===requestCode&&!teacherPreview&&viewEpoch===epoch)$('progressError').textContent=error.message+' Checking again shortly…';return {status:'unavailable'};}finally{if(statusRequest?.key===key)statusRequest=null;scheduleStatus();}})();statusRequest={key,promise};return promise;
}
let previewCode='',loadedViews=new Set(),previewImageApproved=false;
function renderMultiview(state){previewImageApproved=state.imageApproval==='approved';const ready=!!state.multiviewReady;$('multiviewReview').hidden=!ready;if(!ready){previewCode='';loadedViews.clear();$('multiviewImages').replaceChildren();$('approveViews').checked=false;$('continueViews').disabled=true;return;}const signature=code+JSON.stringify(Object.entries(state.images||{}).map(([n,u])=>[n,new URL(u,location.href).pathname]));if(signature!==previewCode||loadedViews.size!==4){previewCode=signature;loadedViews.clear();$('approveViews').checked=false;$('continueViews').disabled=true;$('multiviewProblem').textContent='';$('multiviewImages').replaceChildren();for(const [name,url] of Object.entries(state.images)){const figure=document.createElement('figure'),image=document.createElement('img'),caption=document.createElement('figcaption'),link=document.createElement('a');image.alt=name+' view';image.referrerPolicy='no-referrer';image.onload=()=>{if(previewCode!==signature)return;loadedViews.add(name);updateViewsApproval();};image.onerror=()=>{if(previewCode!==signature)return;loadedViews.delete(name);$('multiviewProblem').textContent='One or more images could not load. Check status again or ask your teacher. No model has been started.';updateViewsApproval();};image.src=url;caption.textContent=name[0].toUpperCase()+name.slice(1);link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.title='Open '+name+' view full size';link.append(image);figure.append(link,caption);$('multiviewImages').append(figure);}}updateViewsApproval();}
function updateViewsApproval(){$('continueViews').disabled=!previewImageApproved||!$('approveViews').checked||loadedViews.size!==4;}
$('approveViews').onchange=updateViewsApproval;
button('continueViews',async()=>{studentOnly();if(!$('approveViews').checked||loadedViews.size!==4)throw Error('Load and check all four images first.');if(!confirm('Build your 3D model from these four views?'))return;await api('continueViews',{confirm:true});await status();});
button('discardViews',async()=>{studentOnly();if(!confirm('Set these views aside? Ask your teacher before creating another set.'))return;await api('discardViews',{confirm:true});renderMultiview({});$('generationState').textContent='Views set aside. Ask your teacher about trying another image.';say('Views set aside. Choose another image when ready.');});

button('refresh',status);
button('generate',async()=>{studentOnly();if(!$('spend').checked)throw Error('Tick the box when you are ready.');if(!confirm(staffMode?'Generate four views using Tripo credits? This replaces this project’s previous model and edits when generation starts. Download a copy first if needed.':'Create four views of your approved image?'))return;$('generationState').textContent='Starting your four views…';$('generationProgress').hidden=false;await api('generate',{confirm:true,multiview:true,confirmMultiview:true});$('spend').checked=false;await status();});
button('openApproved',resumeProject);
button('finishProject',()=>persist(true));
button('restoreApproved',async()=>{studentOnly();if(saveBusy)return;if(!confirm('Restore your teacher-approved model? Your current changes can be recovered with Undo. Your saved draft is kept until you save again.'))return;const epoch=++viewEpoch,file=await api('restore');if(epoch!==viewEpoch||teacherPreview)return;if(file.kind==='project'){const data=await readStoredProject(await fetch(file.url));if(epoch!==viewEpoch||teacherPreview)return;app.loadProject(data);}else await app.importGLB(file.url,()=>epoch===viewEpoch&&!teacherPreview);loadedVersion=file.version||loadedVersion;say('Teacher-approved model restored. Undo recovers your previous edits. Choose Save project or Send when ready.');});

function showAccountWorkshop() {
  studentOnly();
  if (!code) localModel = true;
  stage(2);
  document.querySelector('[data-stage="2"]').hidden = false;
  document.querySelector('[data-stage="2"]').disabled = false;
  app.changed();
}

void mountAccountImageReview({async openGenerated(url){
 studentOnly();
 if(app.objects.length&&app.revision!==savedRevision&&!confirm('Open this generated model? Save a device copy first if needed.'))return;
 const epoch=++viewEpoch;
 await app.importGLB(url,()=>epoch===viewEpoch);
 if(epoch!==viewEpoch)return;
 localModelName='generated-model';
 showAccountWorkshop();
 say('Generated model opened. Save it to your Studio account from My saved models.');
}});
void mountAccountProjects({
  showWorkshop:showAccountWorkshop,
  download,
  read() {
    studentOnly();
    if (!app.objects.length) throw Error('Create or open a model first.');
    const json = JSON.stringify(app.serialize());
    return {json,revision:app.revision,epoch:viewEpoch,pack:() => packed(new Blob([json]))};
  },
  saved(snapshot) {
    if (viewEpoch === snapshot.epoch && app.revision === snapshot.revision) {
      savedRevision = snapshot.revision;
      app.changed();
    }
  },
  beforeOpen() {
    studentOnly();
    if (app.objects.length && app.revision !== savedRevision &&
        !confirm('Open this model? Save a copy first if you want to keep unsaved edits.')) return;
    const revision = app.revision, epoch = viewEpoch;
    return data => {
      studentOnly();
      if (app.revision !== revision || viewEpoch !== epoch) throw Error('The Workshop changed. Choose the saved model again.');
      app.loadProject(data);
      viewEpoch++;
      clearTimeout(pollTimer);
      code = loadedCode = loadedVersion = '';
      staffMode = false;
      localModelName = 'model';
      lastState = null;
      document.querySelectorAll('.projectCode').forEach(field => field.value = '');
      $('staffGenerationNotice').hidden = true;
      $('export').textContent = 'Download edited STL';
      savedRevision = app.revision;
    };
  },
  opened:showAccountWorkshop
});
