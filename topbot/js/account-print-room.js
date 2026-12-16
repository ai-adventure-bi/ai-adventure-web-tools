import {classroomCards} from '/studio-collections.js';
export function mountAccountPrintRoom({panel, request, download}) {
  const classroom = panel.querySelector('select');
  const results = panel.querySelector('[data-jobs]');
  const status = panel.querySelector('[role=status]');
  const more = panel.querySelector('[data-more-jobs]');
  let offset = null;
  let busy = false;

  async function run(task) {
    if (busy) return;
    busy = true;
    panel.querySelector('fieldset').disabled = true;
    status.textContent = '';
    try { await task(); }
    catch (error) { status.textContent = error.message; }
    finally { panel.querySelector('fieldset').disabled = false; busy = false; }
  }

  function renderJob(job) {
    const row = document.createElement('li');
    const label = document.createElement('span');
    const state = document.createElement('strong');
    state.className='studio-job-state';
    const getFile = document.createElement('button');
    const toggle = document.createElement('button');
    const filament = {pastel:'Glow-in-the-dark rainbow',vivid:'Vivid rainbow',white:'White'};
    label.textContent = job.student_name + ' · ' + job.title + ' · ' + filament[job.filament] + ' ';
    const path = '/print-room?' + new URLSearchParams({class:classroom.value,id:job.id,owner:job.owner_id});
    let printed;
    const showState = value => {
      printed = value;
      state.textContent = printed ? 'Printed' : 'Waiting';
      toggle.textContent = printed ? 'Move back to waiting' : 'Mark printed';
    };
    showState(job.printed_at !== null);
    getFile.type = toggle.type = 'button';
    getFile.textContent = 'Download STL';
    getFile.addEventListener('click', () => run(async () => { await download(await request(path)); }));
    toggle.addEventListener('click', () => run(async () => {
      const updated = await request(path,{printed:!printed});
      showState(updated.printed);
    }));
    row.append(label,state,getFile,toggle);
    return row;
  }

  async function load(page = 0) {
    if (page === 0) results.replaceChildren();
    more.hidden = true;
    offset = null;
    if (!classroom.value) return;
    const data = await request('/print-room?' + new URLSearchParams({class:classroom.value,offset:page}));
    results.append(...data.jobs.map(renderJob));
    offset = data.nextOffset;
    more.hidden = offset === null;
    if (!results.children.length) status.textContent = 'No print requests for this classroom.';
  }

  classroom.addEventListener('change', () => run(() => load()));
  panel.querySelector('[data-refresh-jobs]').addEventListener('click', () => run(() => load()));
  more.addEventListener('click', () => run(() => load(offset)));
  return run(async () => {
    const {classes} = await request('/print-room');
    for (const c of classes) classroom.add(new Option(c.name,c.id));
    classroomCards({panel,classroom,classes,onSelect:()=>run(load),action:'View tops'});
  });
}
