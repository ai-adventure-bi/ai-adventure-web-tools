import {classroomCards} from '/studio-collections.js';
import {readStoredProject} from './files.js';
import {unpackObjects} from './mesh.js';
import {exportWorkshopSTL} from './print-export.js';

export async function mountWorkshopPrintRoom({request,download}) {
  const panel = document.getElementById('accountWorkshopPrintRoom');
  const controls = panel.querySelector('fieldset');
  const classroom = panel.querySelector('select');
  const list = panel.querySelector('ul');
  const notice = panel.querySelector('[role=status]');
  const more = panel.querySelector('[data-more-print]');
  let nextOffset = null;
  let busy = false;

  async function run(task) {
    if (busy) return;
    busy = controls.disabled = true;
    notice.textContent = '';
    try { await task(); }
    catch (error) { notice.textContent = error.message; }
    finally { busy = controls.disabled = false; }
  }

  function render(job) {
    const row = document.createElement('li');
    row.dataset.key = job.owner_id+'/'+job.id;
    const heading = document.createElement('strong');
    heading.textContent = job.title+' · '+job.student_name+' ';
    const status = document.createElement('span');
    status.className='studio-job-state';
    const stl = document.createElement('button');
    const toggle = document.createElement('button');
    stl.type = toggle.type = 'button';
    stl.textContent = 'Download STL';
    let printed = job.printed_at !== null;
    function show() {
      status.textContent = printed ? 'Printed' : 'Waiting';
      toggle.textContent = printed ? 'Move back to waiting' : 'Mark printed';
    }
    show();
    const path = '/print-room?'+new URLSearchParams({class:classroom.value,id:job.id,owner:job.owner_id});
    stl.onclick = () => run(async () => {
      const project = await readStoredProject(await request(path));
      const meshes = unpackObjects(project);
      try {
        const clean = value => value.replace(/[^a-z0-9_-]+/gi,'-').slice(0,45);
        const className = classroom.selectedOptions[0].textContent;
        const name = [className,job.student_name,job.title,job.id.slice(0,8)].map(clean).join('_');
        download(new Blob([exportWorkshopSTL(meshes)],{type:'model/stl'}),name+'.stl');
      } finally {
        for (const mesh of meshes) {mesh.geometry.dispose(); mesh.material.dispose();}
      }
    });
    toggle.onclick = () => run(async () => {
      const result = await (await request(path,{printed:!printed})).json();
      printed = result.printed;
      show();
    });
    row.append(heading,status,stl,toggle);
    return row;
  }

  async function load(offset=0) {
    if (!offset) list.replaceChildren();
    nextOffset = null;
    more.hidden = true;
    if (!classroom.value) {
      notice.textContent = 'No classrooms are assigned to this account.';
      return;
    }
    const path = '/print-room?'+new URLSearchParams({class:classroom.value,offset});
    const data = await (await request(path)).json();
    const existing = new Set(Array.from(list.children,row=>row.dataset.key));
    for (const job of data.jobs) {
      if (!existing.has(job.owner_id+'/'+job.id)) list.append(render(job));
    }
    nextOffset = data.nextOffset;
    more.hidden = nextOffset === null;
    if (!list.children.length) notice.textContent = 'No Workshop print requests for this classroom.';
  }

  panel.hidden = !panel.closest('dialog');
  classroom.onchange = () => run(load);
  panel.querySelector('[data-refresh-print]').onclick = () => run(load);
  more.onclick = () => run(() => load(nextOffset));
  await run(async () => {
    const response = await fetch('/web-hq/api/me');
    if (!response.ok) throw Error('Sign in to Web HQ to see your classrooms.');
    const {classes} = await response.json();
    for (const group of classes) classroom.add(new Option(group.name,group.id));
    classroomCards({panel,classroom,classes,onSelect:()=>run(load),action:'View models'});
  });
}
