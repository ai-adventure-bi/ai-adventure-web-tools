const studioApi = '/web-hq/api';
const endpoint = studioApi+'/studio/lab3d/images';
const labels = {pending:'Awaiting review',approved:'Approved',rejected:'Rejected'};

async function jsonRequest(url,data) {
  const response = await fetch(url,{
    method:data ? 'POST' : 'GET',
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

export async function mountAccountImageReview() {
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

  function render(image) {
    const row = document.createElement('li');
    const heading = document.createElement('strong');
    heading.textContent = image.student_name ? image.title+' · '+image.student_name : image.title;
    const state = document.createElement('span');
    state.textContent = labels[image.status];
    const picture = document.createElement('img');
    picture.alt = image.title;
    picture.loading = 'lazy';
    row.append(heading,state,picture);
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
        row.append(button);
      }
    }
    picture.src = endpoint+'/'+image.id+'/file?'+parameters();
    return row;
  }

  async function load(offset=0) {
    if (!offset) list.replaceChildren();
    more.hidden = true;
    nextOffset = null;
    if (!student && !classPicker.value) {
      notice.textContent = 'No classrooms are assigned to this account.';
      return;
    }
    const query = parameters();
    query.set('offset',offset);
    const page = await jsonRequest(endpoint+'?'+query);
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
  classPicker.onchange = () => run(load);
  panel.querySelector('[data-refresh-images]').onclick = () => run(load);
  more.onclick = () => run(() => load(nextOffset));

  try {
    const mode = await jsonRequest(studioApi+'/studio/lab3d?status=1');
    if (!mode.enabled || !mode.signedIn) return;
    student = mode.student;
    form.hidden = !student;
    classPicker.closest('label').hidden = student;
    panel.hidden = false;
    await run(async () => {
      if (!student) {
        const {classes} = await jsonRequest(studioApi+'/me');
        for (const classroom of classes) classPicker.add(new Option(classroom.name,classroom.id));
      }
      await load();
    });
  } catch {
    // Account review is optional for the standalone Workshop.
  }
}
