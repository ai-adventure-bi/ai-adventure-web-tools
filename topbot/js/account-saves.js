import {requireStudioLogin} from '/studio-login.js';
import {mountAccountPrintRoom} from './account-print-room.js';

const endpoint = '/web-hq/api/studio/topbot';

async function request(path = '', data) {
  const response = await fetch(endpoint + path, {
    method: data ? 'POST' : 'GET',
    headers: data ? {'Content-Type':'application/json'} : undefined,
    body: data ? JSON.stringify(data) : undefined
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || 'Account saves are unavailable.');
  return payload;
}

export async function mountAccountSaves({readDesign, openDesign, downloadPrintJob}) {
  const panel = document.querySelector('#topbotAccountSaves');
  const title = panel.querySelector('input');
  const select = panel.querySelector('select');
  const status = panel.querySelector('[role=status]');
  const save = panel.querySelector('[data-save]');
  const open = panel.querySelector('[data-open]');
  const print = panel.querySelector('[data-print]');
  const more = panel.querySelector('[data-more]');
  const signIn = panel.querySelector('a');
  const controls = panel.querySelector('fieldset');
  let nextOffset = null;
  let pending;
  let busy = false;

  async function run(task) {
    if (busy) return;
    busy = true;
    controls.disabled = true;
    status.textContent = '';
    try {
      await task();
    } catch (error) {
      status.textContent = error.message;
    } finally {
      controls.disabled = false;
      busy = false;
    }
  }

  async function list(offset = 0) {
    const page = await request('?offset=' + offset);
    signIn.hidden = page.signedIn;
    controls.hidden = !page.signedIn;
    if (!page.signedIn) return;
    if (!offset) select.replaceChildren();
    const existing = new Set(Array.from(select.options, option => option.value));
    for (const design of page.designs) {
      if (existing.has(design.id)) continue;
      const suffix = design.printed_at !== null ? ' (printed)' : design.queued_at !== null ? ' (queued)' : '';
      select.add(new Option(design.title + suffix, design.id));
    }
    nextOffset = page.nextOffset;
    more.hidden = nextOffset === null;
    print.disabled = open.disabled = select.options.length === 0;
  }

  save.addEventListener('click', () => run(async () => {
    const name = title.value.trim();
    if (!name) throw new Error('Enter a name for your top.');
    const design = {title:name, ...readDesign()};
    const fingerprint = JSON.stringify(design);
    if (pending?.fingerprint !== fingerprint) pending = {fingerprint, id:crypto.randomUUID()};
    const saved = await request('', {...design, id:pending.id});
    await list();
    select.value = saved.id;
    status.textContent = 'Saved to your account.';
  }));

  open.addEventListener('click', () => run(async () => {
    if (!select.value) return;
    const design = await request('/' + encodeURIComponent(select.value));
    openDesign(design);
    title.value = design.title;
    status.textContent = 'Saved top opened.';
  }));

  print.addEventListener('click', () => run(async () => {
    const id = select.value;
    if (!id || !window.confirm('Send the selected saved design to your classroom print queue?')) return;
    const job = await request('/print',{id});
    await list();
    if (Array.from(select.options).some(option => option.value === id)) select.value = id;
    status.textContent = job.status === 'printed' ? 'This design is already marked printed.' : 'This design is in your classroom print queue.';
  }));

  more.addEventListener('click', () => run(() => list(nextOffset)));
  panel.querySelector('[data-refresh]').addEventListener('click', () => run(() => list()));

  let staffMounted=false;
  signIn.onclick=event=>{event.preventDefault();void requireStudioLogin().catch(error=>{status.textContent=error.message;});};
  window.addEventListener('studio-login',()=>void syncAccess());
  async function syncAccess(){
  try {
    const mode = await request('?status=1');
    if (!mode.enabled) return;
    for (const element of document.querySelectorAll('[data-legacy-topbot-save]')) element.classList.add('hidden');
    if (mode.staff) {
      document.querySelector('#topSavePanel summary strong').textContent = 'Account Print Room';
      document.querySelector('#topSavePanel summary small').textContent = 'View and download classroom print requests';
      const printRoom = document.querySelector('#topbotAccountPrintRoom');
      printRoom.hidden = false;
      if(staffMounted)return;
      staffMounted=true;
      await mountAccountPrintRoom({panel:printRoom,request,download:downloadPrintJob});
      return;
    }
    document.querySelector('#topSavePanel summary strong').textContent = 'Save your top';
    document.querySelector('#topSavePanel summary small').textContent = 'Save or reopen a design in your account';
    signIn.hidden = mode.signedIn;
    panel.hidden = false;
    await run(() => list());
  } catch {
    // The local designer and exports do not need an account server.
  }
  }
  await syncAccess();
}
