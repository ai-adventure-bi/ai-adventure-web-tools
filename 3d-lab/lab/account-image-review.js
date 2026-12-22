import {classroomCards} from '/studio-collections.js';
const studioApi = '/web-hq/api';
const endpoint = studioApi+'/studio/lab3d/images';
const labels = {pending:'Awaiting review',approved:'Approved',rejected:'Rejected'};

async function jsonRequest(url,data) {
  const response = await fetch(url,{
    method:data ? 'POST' : 'GET',
    cache:'no-store',
    headers:data ? {'content-type':'application/json'} : undefined,
    body:data ? JSON.stringify(data) : undefined,
    signal:AbortSignal.timeout(30000)
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw Error(result.error || 'Image review is unavailable. Try again.');
  return result;
}

function readImage(file) {
  return new Promise((resolve,reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(Error('This image could not be opened.'));
    reader.readAsDataURL(file);
  });
}

export async function mountAccountImageReview({openGenerated}={}) {
  const panel = document.getElementById('accountImageReview');
  const form = panel.querySelector('form');
  const title = form.elements.title;
  const file = form.elements.image;
  const preview = form.querySelector('img');
  const classPicker = panel.querySelector('select');
  const list = panel.querySelector('ul');
  const notice = panel.querySelector('[role=status]');
  const more = panel.querySelector('[data-more-images]');
  const controls = panel.querySelector('fieldset');
  const creditPanel = panel.querySelector('[data-generation-credits]');
  const balance = creditPanel.querySelector('[data-credit-balance]');
  const roster=creditPanel.querySelector('[data-credit-roster]');
  const teacherButton=document.getElementById('teacherReview');
  const progressButton=document.getElementById('myLabImages');
  const previewDialog=document.createElement('dialog');
  previewDialog.className='lab-review-preview';
  previewDialog.setAttribute('aria-label','Submitted image preview');
  const fullImage=document.createElement('img');
  const closePreview=document.createElement('button');
  closePreview.type='button';closePreview.textContent='Close preview';
  closePreview.onclick=()=>previewDialog.close();
  previewDialog.append(closePreview,fullImage);document.body.append(previewDialog);
  let generationEnabled=false;
  let student = false;
  let busy = false;
  let nextOffset = null;
  let pending;
  let previewUrl;

  async function run(task) {
    if (busy) return;
    busy = controls.disabled = true;
    notice.textContent = '';
    try { await task(); }
    catch (error) { notice.textContent = error.message; }
    finally { busy = controls.disabled = false; }
  }

  const parameters = () => student ? new URLSearchParams() : new URLSearchParams({class:classPicker.value});

  async function loadCredits() {
    if (!generationEnabled || (!student && !classPicker.value)) return;
    const credits = await jsonRequest(studioApi+'/studio/lab3d/credits?'+parameters());
    if (student) {
      balance.textContent = 'Generation credits available: '+credits.remaining;
      return;
    }
    const heading=document.createElement('h3');heading.textContent='Generation credits';
    const rows=document.createElement('ul');rows.className='studio-credit-list';
    for(const person of credits.students){
      const row=document.createElement('li'),name=document.createElement('strong');
      name.textContent=person.name;
      const label=document.createElement('label');label.textContent='Credits';
      const input=document.createElement('input');
      input.type='number';input.min='0';input.max='100';input.step='1';input.required=true;input.value=person.remaining;
      input.setAttribute('aria-label','Credits for '+person.name);label.append(input);
      const save=document.createElement('button');save.type='button';save.textContent='Save';save.disabled=true;
      input.oninput=()=>{save.disabled=!input.checkValidity()||Number(input.value)===person.remaining;};
      save.onclick=()=>run(async()=>{
        if(!input.checkValidity())throw Error('Enter a balance from 0 to 100.');
        const remaining=Number(input.value);
        await jsonRequest(studioApi+'/studio/lab3d/credits?'+parameters(),{studentId:person.id,remaining});
        person.remaining=remaining;save.disabled=true;notice.textContent='Credit balance saved for '+person.name+'.';
      });
      row.append(name,label,save);rows.append(row);
    }
    if(!rows.children.length){const empty=document.createElement('p');empty.textContent='No students in this classroom.';roster.replaceChildren(heading,empty);return;}
    roster.replaceChildren(heading,rows);
  }

  function renderGeneration(row,image) {
    const result = document.createElement('p');
    result.setAttribute('role','status');
    const actions = document.createElement('div');
    const path = studioApi+'/studio/lab3d/generation/'+image.id;
    const query = '?'+parameters();
    const labels = {none:'Ready to generate', starting:'Starting generation',
      processing:'Generating', ready:'Model generated', failed:'Generation failed',
      uncertain:'Ask your teacher to check the Tripo task history',upload_failed:'Image upload failed. You can retry.'};
    function button(label,task) {
      const control = document.createElement('button');
      control.type = 'button';
      control.textContent = label;
      control.onclick = () => run(task);
      actions.append(control);
    }
    function show(job) {
      result.textContent = job.state === 'ready' && !job.released ? 'Model generated. Awaiting teacher release.' : labels[job.state];
      actions.replaceChildren();
      if (student && ['none','upload_failed'].includes(job.state)) button('Generate model',async () => {
        if (!confirm('Use one classroom generation credit and send this approved image to Tripo?')) return;
        show(await jsonRequest(path,{confirm:true}));
        await loadCredits();
      });
      if (['ready','processing','starting','uncertain'].includes(job.state)) button('Check generation',refresh);
      if (job.state === 'ready' && (!student || job.released)) {
        const link = document.createElement('a');
        link.href = path+'/model'+query;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = 'Download generated GLB';
        actions.append(link);
        if(student&&openGenerated)button('Open in Workshop',()=>openGenerated(link.href));
      }
      if (!student && job.state === 'ready' && !job.released) button('Release model',async () => {
        if (!confirm('Release this model after inspecting it?')) return;
        show(await jsonRequest(path+'/release'+query,{confirm:true}));
      });
    }
    async function refresh() { show(await jsonRequest(path+query)); }
    row.append(result,actions);
    button('Show generation options',refresh);
  }

  function render(image) {
    const row = document.createElement('li');
    const heading = document.createElement('strong');
    heading.textContent = image.student_name ? image.title+' · '+image.student_name : image.title;
    const state = document.createElement('span');
    state.textContent = labels[image.status];
    const picture = document.createElement('img');
    picture.alt = image.title;
    picture.loading = 'lazy';
    const info=document.createElement('div');info.className='studio-approval-info';
    const approvalActions=document.createElement('div');approvalActions.className='studio-approval-actions';
    state.className='studio-job-state';info.append(heading,state);
    const enlarge=document.createElement('button');
    enlarge.type='button';enlarge.className='lab-review-enlarge';
    enlarge.setAttribute('aria-label','Enlarge '+image.title);
    enlarge.append(picture);
    enlarge.onclick=()=>{
      fullImage.alt=image.title;fullImage.src=picture.src;
      previewDialog.showModal();
    };
    row.className='studio-approval-row';row.append(enlarge,info,approvalActions);
    if (!student && image.status === 'pending') {
      for (const [decision,label] of [['approved','Approve'],['rejected','Reject']]) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        button.disabled = decision === 'approved';
        if (button.disabled) picture.addEventListener('load',()=>{button.disabled = false;},{once:true});
        button.onclick = () => run(async () => {
          await jsonRequest(endpoint+'/'+image.id+'?'+parameters(),{status:decision});
          await load();
          notice.textContent = labels[decision];
        });
        approvalActions.append(button);
      }
    }
    if (generationEnabled && image.status === 'approved') renderGeneration(row,image);
    picture.src = endpoint+'/'+image.id+'/file?'+parameters();
    return row;
  }

  async function load(offset=0) {
    more.hidden = true;
    nextOffset = null;
    if (!student && !classPicker.value) {
      notice.textContent = 'No classrooms are assigned to this account.';
      return;
    }
    const query = parameters();
    query.set('offset',offset);
    const page = await jsonRequest(endpoint+'?'+query);
    if (!offset) list.replaceChildren();
    const existing = new Set(Array.from(list.children,row=>row.dataset.id));
    for (const image of page.images) {
      if (existing.has(image.id)) continue;
      const row = render(image);
      row.dataset.id = image.id;
      list.append(row);
    }
    nextOffset = page.nextOffset;
    more.hidden = nextOffset === null;
    if (!list.children.length) notice.textContent = 'No images submitted yet.';
  }

  file.onchange = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const image = file.files[0];
    preview.hidden = !image;
    if (image) preview.src = previewUrl = URL.createObjectURL(image);
    else preview.removeAttribute('src');
  };
  form.onsubmit = event => {
    event.preventDefault();
    void run(async () => {
      const image = file.files[0];
      if (!image || !title.value.trim()) throw Error('Choose an image and give it a name.');
      if (!['image/png','image/jpeg','image/webp'].includes(image.type) || image.size > 2*1024*1024) {
        throw Error('Choose a PNG, JPEG or WebP image up to 2 MB.');
      }
      const name = title.value.trim();
      if (pending?.image !== image || pending.name !== name) {
        pending = {image,name,id:crypto.randomUUID(),dataUrl:await readImage(image)};
      }
      const saved = await jsonRequest(endpoint,{id:pending.id,title:name,dataUrl:pending.dataUrl});
      pending = null;
      form.reset();
      file.onchange();
      await load();
      notice.textContent = labels[saved.status];
    });
  };
  const refreshPanel = async () => { await load(); await loadCredits(); };
  progressButton.onclick=()=>{
    panel.hidden=false;panel.open=true;
    panel.scrollIntoView({block:'nearest'});
    void run(refreshPanel);
  };
  classPicker.onchange = () => run(refreshPanel);
  panel.querySelector('[data-refresh-images]').onclick = () => run(refreshPanel);
  more.onclick = () => run(() => load(nextOffset));

  let staffPage;
  function mountStaffPage(){
    if(staffPage)return;
    const page=document.createElement('main');
    page.className='studio-print-room lab-review-page';
    page.hidden=true;
    const toolbar=document.createElement('div');toolbar.className='print-room-toolbar';
    const label=document.createElement('div');label.className='print-room-tool';label.textContent='3D Lab';
    const close=document.createElement('button');close.type='button';close.textContent='Close';
    toolbar.append(label,close);
    const heading=document.createElement('h1');heading.textContent='Approvals & credits';heading.tabIndex=-1;
    const tabs=document.createElement('div');tabs.className='studio-review-tabs';tabs.setAttribute('aria-label','Review sections');
    const approvals=document.createElement('button');approvals.type='button';approvals.textContent='Approvals';
    const credits=document.createElement('button');credits.type='button';credits.textContent='Credits';
    const refresh=panel.querySelector('[data-refresh-images]');
    const images=document.createElement('section');
    refresh.before(tabs,images);tabs.append(approvals,credits);
    images.append(refresh,list,more);
    const unavailable=document.createElement('p');unavailable.textContent='Generation credits are unavailable for this deployment.';
    creditPanel.append(unavailable);
    function selectSection(section){
      const showingCredits=section==='credits';
      approvals.setAttribute('aria-pressed',String(!showingCredits));
      credits.setAttribute('aria-pressed',String(showingCredits));
      images.hidden=showingCredits;creditPanel.hidden=!showingCredits;
      unavailable.hidden=generationEnabled;
    }
    approvals.onclick=()=>selectSection('approvals');
    credits.onclick=()=>selectSection('credits');
    panel.classList.add('print-room-card');panel.open=true;
    page.append(toolbar,heading,panel);document.body.append(page);
    function syncPage(){
      const active=new URL(location.href).searchParams.get('view')==='approvals';
      page.hidden=!active;panel.hidden=!active;
      document.body.classList.toggle('lab-review-mode',active);
      if(active){selectSection('approvals');heading.focus();}
    }
    function navigate(active){
      const url=new URL(location.href);
      if(active)url.searchParams.set('view','approvals');else url.searchParams.delete('view');
      history.pushState(null,'',url);syncPage();window.scrollTo(0,0);
      if(!active)teacherButton.focus();
    }
    close.onclick=()=>navigate(false);
    teacherButton.onclick=()=>navigate(true);
    window.addEventListener('popstate',syncPage);
    staffPage=page;
    syncPage();
  }

  let accessRequest=0;
  async function syncAccess(){
    const request=++accessRequest;
    try {
      const [{user,classes},mode]=await Promise.all([
        jsonRequest(studioApi+'/me'),
        jsonRequest(studioApi+'/studio/lab3d?status=1')
      ]);
      if (request!==accessRequest || !mode.enabled || !user) return;

      const staff=user.role==='teacher' || user.role==='admin';
      student=user.role==='student';
      if (!staff && !student) return;
      generationEnabled=mode.generationEnabled;
      creditPanel.hidden=!generationEnabled;
      form.hidden=staff;
      progressButton.hidden=!student;
      classPicker.closest('label').hidden=student;

      if (staff) {
        if (!staffPage) {
          classPicker.replaceChildren(...classes.map(classroom=>new Option(classroom.name,classroom.id)));
          classroomCards({panel,classroom:classPicker,classes,onSelect:()=>run(refreshPanel),action:'View approvals & credits'});
          mountStaffPage();
        }
        teacherButton.hidden=false;
      } else {
        teacherButton.hidden=true;
        panel.hidden=false;
        await run(refreshPanel);
      }
    } catch {
      // A signed-out visitor can still use the standalone Workshop.
    }
  }
  window.addEventListener('studio-login',()=>void syncAccess());
  await syncAccess();
}
