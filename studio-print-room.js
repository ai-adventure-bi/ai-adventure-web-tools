import {zipFiles} from './studio-zip.js';

const materials = {white:'White',pastel:'Glow-in-the-dark rainbow',vivid:'Vivid rainbow'};
const key = job => JSON.stringify([job.owner_id,job.id]);
const clean = value => String(value).replace(/[^a-z0-9_-]+/gi,'-').slice(0,60);
function element(tag, content, className) {
  const node = document.createElement(tag);
  if (content) node.textContent = content;
  if (className) node.className = className;
  return node;
}
function button(label, action, className) {
  const node = element('button',label,className);
  node.type = 'button';
  node.onclick = action;
  return node;
}
function saveFile(blob,name) {
  const link = element('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href),2000);
}

export function mountPrintRoom({entry,tool,noun,request,load,preview,exportSTL,filament=false}) {
  const page = element('main',null,'studio-print-room');
  page.hidden = true;
  document.body.append(page);
  const toolbar = element('div',null,'print-room-toolbar');
  const title = element('h1','Print Room');
  title.tabIndex = -1;
  toolbar.append(element('div',tool,'print-room-tool'),button('Close',() => navigate(false)));
  const notice = element('p');
  notice.setAttribute('role','status');
  const refresh = button('Refresh',() => void renderRoute());
  const content = element('section');
  page.append(toolbar,title,notice,refresh,content);

  let epoch = 0;
  let disposePreview;
  let statusFilter = 'all';
  let materialFilter = 'all';
  const selected = new Set();

  function route() {
    return new URL(location.href).searchParams;
  }
  function navigate(open,classId='',job) {
    const url = new URL(location.href);
    for (const name of ['view','class','owner','job']) url.searchParams.delete(name);
    if (open) url.searchParams.set('view','print-room');
    if (classId) url.searchParams.set('class',classId);
    if (job) {
      url.searchParams.set('owner',job.owner_id);
      url.searchParams.set('job',job.id);
    }
    history.pushState(null,'',url);
    selected.clear();
    if (!classId) statusFilter = materialFilter = 'all';
    void renderRoute().then(() => {
      if (page.hidden) entry.focus();
      else title.focus({preventScroll:true});
    });
    window.scrollTo(0,0);
  }
  function itemPath(group,job) {
    return '/print-room?'+new URLSearchParams({class:group.id,id:job.id,owner:job.owner_id});
  }

  async function renderRoute() {
    const current = ++epoch;
    disposePreview?.();
    disposePreview = null;
    const params = route();
    const active = params.get('view') === 'print-room';
    page.hidden = !active;
    document.body.classList.toggle('studio-print-mode',active);
    if (!active) return;
    notice.textContent = 'Loading print requests…';
    content.replaceChildren();
    refresh.disabled = true;

    try {
      const {classes} = await request('/print-room');
      if (current !== epoch) return;
      const totals = classes.reduce((sum,group) => [sum[0]+group.submitted,sum[1]+group.waiting], [0,0]);
      const stats = element('div',null,'print-room-stats');
      for (const [value,label] of [[classes.length,'Classrooms'],[totals[0],noun],[totals[1],'Waiting'],[totals[0]-totals[1],'Printed']]) {
        const card = element('div',null,'print-room-card');
        card.append(element('strong',String(value)),element('small',label));
        stats.append(card);
      }
      content.append(stats);
      const classId = params.get('class');
      const group = classes.find(candidate => candidate.id === classId);
      if (!classId) {
        for (const classroom of classes) {
          const card = element('div',null,'print-room-card print-room-line');
          const summary = element('div');
          summary.append(element('h2',classroom.name),element('small',classroom.submitted+' submitted'));
          const waiting = element('div',null,'print-room-count');
          waiting.append(element('strong',String(classroom.waiting)),element('small','Waiting to print'));
          card.append(summary,waiting,button('View '+noun.toLowerCase(),() => navigate(true,classroom.id)));
          content.append(card);
        }
        if (!classes.length) content.append(element('p','No classrooms are available to this account.'));
        return;
      }
      content.append(button('← All classrooms',() => navigate(true)));
      if (!group) throw Error('That classroom is not available.');
      const heading = element('div',null,'print-room-card print-room-line');
      heading.append(element('h2',group.name),element('strong',group.submitted+' submitted'));
      content.append(heading);
      const jobs = [];
      let offset = 0;
      const jobId = params.get('job');
      const owner = params.get('owner');
      do {
        const data = await request('/print-room?'+new URLSearchParams({class:group.id,offset}));
        if (current !== epoch) return;
        jobs.push(...data.jobs);
        offset = data.nextOffset;
      } while (offset != null && (!jobId || !jobs.some(job => job.id === jobId && job.owner_id === owner)));

      async function act(control,action) {
        control.disabled = true;
        notice.textContent = '';
        try { await action(); }
        catch (error) { if (current === epoch) notice.textContent = error.message; }
        finally { control.disabled = false; }
      }
      async function file(job) {
        const data = await load(itemPath(group,job));
        const filename = [group.name,job.student_name,job.title,job.owner_id,job.id,...(filament?[materials[job.filament]]:[])].map(clean).join('_');
        return [filename+'.stl',await exportSTL(data)];
      }
      function printStatus(job) {
        const control = button(job.printed_at == null?'Mark printed':'Move back to waiting',() => act(control,async () => {
          await request(itemPath(group,job),{printed:job.printed_at == null});
          if (current === epoch) await renderRoute();
        }));
        return control;
      }
      const download = job => {
        const control = button('Download STL',() => act(control,async () => {
          const [name,data] = await file(job);
          saveFile(new Blob([data],{type:'model/stl'}),name);
        }));
        return control;
      };
      if (jobId) {
        content.append(button('← Back to queue',() => navigate(true,group.id)));
        const job = jobs.find(item => item.id === jobId && item.owner_id === owner);
        if (!job) throw Error('Print request not found.');
        const detail = element('article',null,'print-room-card');
        detail.append(element('h2',job.title),element('p',job.student_name+(filament?' · '+materials[job.filament]:'')));
        const viewport = element('div',null,'print-room-preview');
        detail.append(viewport,download(job),printStatus(job));
        content.append(detail);
        const data = await load(itemPath(group,job));
        if (current === epoch) disposePreview = preview(viewport,data);
        return;
      }
      const controls = element('div',null,'print-room-controls');
      const rows = element('div',null,'print-room-jobs');
      content.append(controls,rows);
      function drawQueue() {
        controls.replaceChildren();
        rows.replaceChildren();
        const shown = jobs.filter(job => (statusFilter === 'all' || statusFilter === (job.printed_at == null?'waiting':'printed')) &&
          (materialFilter === 'all' || materialFilter === job.filament));
        const checked = shown.filter(job => selected.has(key(job)));
        const select = (label,onChange) => {
          const field = element('label',label);
          const input = element('input');
          input.type = 'checkbox';
          input.onchange = () => onChange(input.checked);
          field.prepend(input);
          return {field,input};
        };
        const all = select('Select all shown',value => {
          for (const job of shown) {
            if (value) selected.add(key(job));
            else selected.delete(key(job));
          }
          drawQueue();
          controls.querySelector('input').focus();
        });
        all.input.disabled = !shown.length;
        all.input.checked = Boolean(shown.length && checked.length === shown.length);
        all.input.indeterminate = checked.length > 0 && checked.length < shown.length;
        controls.append(all.field);
        const filters = (title,options,value,change) => {
          const field = element('label',title);
          const input = element('select');
          for (const [id,label] of Object.entries(options)) input.add(new Option(label,id));
          input.value = value;
          input.onchange = () => {
            selected.clear();
            change(input.value);
            drawQueue();
            controls.querySelector('[aria-label="'+title+'"]').focus();
          };
          input.setAttribute('aria-label',title);
          field.append(input);
          controls.append(field);
        };
        if (filament) filters('Filament',{all:'All',...materials},materialFilter,value => materialFilter = value);
        filters('Status',{all:'All',waiting:'Waiting',printed:'Printed'},statusFilter,value => statusFilter = value);
        const bulk = button('Download selected STLs ('+checked.length+')',() => act(bulk,async () => {
          notice.textContent = 'Preparing '+checked.length+' STL files…';
          const files = [];
          for (const job of checked) {
            files.push(await file(job));
            if (current !== epoch) return;
          }
          saveFile(zipFiles(files),clean(group.name)+'-print-queue.zip');
          notice.textContent = 'Download ready.';
        }));
        bulk.disabled = !checked.length;
        controls.append(bulk);
        if (!shown.length) rows.append(element('p',jobs.length?'No requests match these filters.':'No print requests for this classroom.'));
        for (const job of shown) {
          const row = element('div',null,'print-room-job print-room-line');
          const checkbox = select(job.title,value => {
            if (value) selected.add(key(job));
            else selected.delete(key(job));
            drawQueue();
            rows.querySelectorAll('input')[shown.indexOf(job)].focus();
          });
          checkbox.input.checked = selected.has(key(job));
          const summary = element('div');
          summary.append(checkbox.field,element('small',job.student_name+(filament?' · '+materials[job.filament]:'')));
          const state = element('span',job.printed_at == null?'Waiting':'Printed','print-room-status');
          state.dataset.printed = String(job.printed_at != null);
          row.append(summary,state,button('Open',() => navigate(true,group.id,job),'print-room-open'),printStatus(job));
          rows.append(row);
        }
      }
      drawQueue();
    } catch (error) {
      if (current === epoch) notice.textContent = error.message;
    } finally {
      if (current === epoch) {
        refresh.disabled = false;
        if (notice.textContent.startsWith('Loading')) notice.textContent = '';
      }
    }
  }

  entry.onclick = () => navigate(true);
  window.addEventListener('popstate',() => {
    selected.clear();
    void renderRoute();
  });
  if (route().get('view') === 'print-room') void renderRoute();
}

export function mountPrintPreview(THREE,OrbitControls,viewport,meshes) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#eeece0');
  scene.add(...meshes,new THREE.HemisphereLight(0xffffff,0x8d7b69,2));
  let renderer, controls, observer;
  const dispose = () => {
    observer?.disconnect();
    controls?.dispose();
    renderer?.dispose();
    renderer?.forceContextLoss();
    for (const mesh of meshes) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  };
  try {
    const bounds = new THREE.Box3().setFromObject(scene);
    if (bounds.isEmpty()) throw Error('This submission has no visible geometry.');
    const center = bounds.getCenter(new THREE.Vector3());
    const radius = Math.max(bounds.getSize(new THREE.Vector3()).length()/2,.01);
    const light = new THREE.DirectionalLight(0xffffff,3);
    light.position.set(3,5,4);
    scene.add(light);
    const camera = new THREE.PerspectiveCamera(40,1,radius*.01,radius*50);
    camera.position.copy(center).add(new THREE.Vector3(2,1.35,2).multiplyScalar(radius));
    renderer = new THREE.WebGLRenderer({antialias:true});
    renderer.setPixelRatio(Math.min(devicePixelRatio,2));
    viewport.replaceChildren(renderer.domElement);
    controls = new OrbitControls(camera,renderer.domElement);
    controls.target.copy(center);
    controls.enablePan = false;
    controls.minDistance = radius*.75;
    controls.maxDistance = radius*10;
    const render = () => renderer.render(scene,camera);
    controls.addEventListener('change',render);
    controls.update();
    observer = new ResizeObserver(() => {
      camera.aspect = viewport.clientWidth/Math.max(1,viewport.clientHeight);
      camera.updateProjectionMatrix();
      renderer.setSize(viewport.clientWidth,viewport.clientHeight,false);
      render();
    });
    observer.observe(viewport);
    return dispose;
  } catch (error) {
    dispose();
    throw error;
  }
}
