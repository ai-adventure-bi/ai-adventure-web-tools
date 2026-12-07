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

export async function mountAccountSaves({readDesign, openDesign}) {
  const panel = document.querySelector('#topbotAccountSaves');
  const title = panel.querySelector('input');
  const select = panel.querySelector('select');
  const status = panel.querySelector('[role=status]');
  const save = panel.querySelector('[data-save]');
  const open = panel.querySelector('[data-open]');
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
    for (const design of page.designs) select.add(new Option(design.title, design.id));
    nextOffset = page.nextOffset;
    more.hidden = nextOffset === null;
    open.disabled = select.options.length === 0;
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

  more.addEventListener('click', () => run(() => list(nextOffset)));
  panel.querySelector('[data-refresh]').addEventListener('click', () => run(() => list()));

  try {
    const mode = await request('?status=1');
    if (!mode.enabled) return;
    for (const element of document.querySelectorAll('[data-legacy-topbot-save]')) element.classList.add('hidden');
    document.querySelector('#topSavePanel summary strong').textContent = 'Save your top';
    document.querySelector('#topSavePanel summary small').textContent = 'Save or reopen a design in your account';
    signIn.hidden = mode.signedIn;
    panel.hidden = false;
    await run(() => list());
  } catch {
    // The local designer and exports do not need an account server.
  }
}
