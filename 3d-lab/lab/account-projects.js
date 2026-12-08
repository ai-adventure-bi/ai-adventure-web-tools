import {readStoredProject} from './files.js';

const endpoint = '/web-hq/api/studio/lab3d';
async function request(path, data) {
  const response = await fetch(endpoint+path,{
    method:data ? 'POST' : 'GET',
    headers:data ? {'content-type':'application/json'} : undefined,
    body:data ? JSON.stringify(data) : undefined,
    signal:AbortSignal.timeout(60000)
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error || 'Workshop account saves are unavailable.');
  }
  return response;
}

export async function mountAccountProjects({read, opened, beforeOpen, saved, showWorkshop}) {
  const start = document.getElementById('accountWorkshop');
  const panel = document.getElementById('accountProjects');
  const title = panel.querySelector('input');
  const select = panel.querySelector('select');
  const notice = panel.querySelector('[role=status]');
  const actions = panel.querySelector('fieldset');
  const signIn = panel.querySelector('a');
  const open = panel.querySelector('[data-open-model]');
  const more = panel.querySelector('[data-more-models]');
  let offset = null;
  let pending;
  let busy = false;

  const status = async () => (await request('?status=1')).json();

  async function list(page=0) {
    const data = await (await request('?offset='+page)).json();
    if (!page) select.replaceChildren();
    const previous = new Set(Array.from(select.options, option => option.value));
    for (const project of data.projects) {
      if (!previous.has(project.id)) select.add(new Option(project.title,project.id));
    }
    open.disabled = !select.options.length;
    offset = data.nextOffset;
    more.hidden = offset === null;
  }

  async function run(task) {
    if (busy) return;
    busy = true;
    actions.disabled = true;
    notice.textContent = '';
    try { await task(); }
    catch (error) { notice.textContent = error.message; }
    finally { busy = false; actions.disabled = false; }
  }

  async function refresh() {
    const mode = await status();
    signIn.hidden = mode.signedIn;
    actions.hidden = !mode.student;
    if (mode.student) await list();
    else if (mode.signedIn) notice.textContent = 'Sign in with a student account to use account saves.';
  }

  start.addEventListener('click', () => run(async () => {
    showWorkshop();
    panel.open = true;
    await refresh();
  }));
  panel.querySelector('[data-refresh-models]').addEventListener('click', () => run(refresh));
  more.addEventListener('click', () => run(() => list(offset)));
  panel.querySelector('[data-save-model]').addEventListener('click', () => run(async () => {
    const name = title.value.trim();
    if (!name) throw new Error('Enter a name for this model.');
    const snapshot = read();
    if (pending?.json !== snapshot.json || pending.title !== name) {
      pending = {json:snapshot.json,title:name,id:crypto.randomUUID(),packed:null};
    }
    const operation = pending;
    const packed = operation.packed ??= await snapshot.pack();
    const result = await (await request('',{id:operation.id,title:name,packed})).json();
    saved(snapshot);
    notice.textContent = 'Model saved to your account.';
    await list();
    select.value = result.id;
  }));
  open.addEventListener('click', () => run(async () => {
    if (!select.value) return;
    const apply = beforeOpen();
    if (!apply) return;
    const data = await readStoredProject(await request('/'+encodeURIComponent(select.value)));
    apply(data);
    opened();
    title.value = select.selectedOptions[0].textContent;
    notice.textContent = 'Saved model opened.';
  }));

  try {
    const mode = await status();
    if (!mode.enabled) return;
    start.hidden = panel.hidden = false;
    await run(refresh);
  } catch {
    // The Workshop and device exports also work without an account server.
  }
}
