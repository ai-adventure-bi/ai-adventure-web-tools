import {requireStudentCapability} from './studio-policy.mjs';

const base = '/api/studio/lab3d';
const routes = new RegExp('^'+base+'/(credits|generation)(?:/([a-f0-9-]{36})(?:/(model|release))?)?$');
export const labGenerationRoute = path => path.match(routes);

export async function studioLabGeneration({req,url,match,env,user,db,json,fail,body,limit,manages}) {
  if (env.STUDIO_LAB_ACCOUNTS !== '1' || !env.labTripo) fail(404,'Account generation is unavailable.');
  if (!user) fail(401,'Sign in to Web HQ.');
  const [,type,id,action] = match;
  const query = (sql,...values) => db.prepare(sql).bind(...values);
  const student = user.role === 'student';
  if (!student && !['teacher','admin'].includes(user.role)) fail(403,'This account cannot access generation.');
  const cid = student ? user.class_id : url.searchParams.get('class');
  if (!cid || (!student && !await manages(cid))) fail(404,'That classroom is not available.');

  if (type === 'credits' && !id) {
    if (student && req.method === 'GET') {
      const row = await query('SELECT remaining FROM lab_generation_credits WHERE owner_id=? AND class_id=?',user.id,cid).first();
      return json({remaining:row?.remaining ?? 0});
    }
    if (student) fail(403,'Only staff can allocate generation credits.');
    if (req.method === 'GET') {
      const {results} = await query(`SELECT u.id,u.name,COALESCE(c.remaining,0) AS remaining
        FROM users u LEFT JOIN lab_generation_credits c ON c.owner_id=u.id AND c.class_id=u.class_id
        WHERE u.class_id=? AND u.role='student' AND u.disabled=0 ORDER BY u.name,u.id`,cid).all();
      return json({students:results});
    }
    if (req.method !== 'POST') fail(405,'Method not allowed.');
    const input = await body(req,2000);
    if (!Number.isSafeInteger(input?.remaining) || input.remaining < 0 || input.remaining > 100) fail(400,'Enter a balance from 0 to 100.');
    const result = await query(`INSERT INTO lab_generation_credits(owner_id,class_id,remaining,updated_by,updated_at)
      SELECT id,class_id,?,?,? FROM users WHERE id=? AND class_id=? AND role='student' AND disabled=0
      ON CONFLICT(owner_id,class_id) DO UPDATE SET remaining=excluded.remaining,updated_by=excluded.updated_by,updated_at=excluded.updated_at`,
      input.remaining,user.id,Date.now(),typeof input.studentId==='string'?input.studentId:'',cid).run();
    if (!result.meta.changes) fail(404,'Student not found in this classroom.');
    return json({remaining:input.remaining});
  }
  if (type !== 'generation' || !id) fail(404,'Generation not found.');

  const owned = student ? ' AND owner_id=?' : '';
  const scope = student ? [id,cid,user.id] : [id,cid];
  const jobFor = () => query('SELECT state,task_id,released_at,created FROM lab_generation_jobs WHERE image_id=? AND class_id=?'+owned,...scope).first();
  const view = job => ({state:job?.state === 'uploading' || job?.state === 'submitting'
    ? (Date.now()-Number(job.created)>120000 ? 'uncertain' : 'starting') : job?.state ?? 'none',released:Boolean(job?.released_at)});

  if (!action && req.method === 'POST') {
    if (!student) fail(403,'Use a student account to generate a model.');
    await requireStudentCapability(db,user,'lab3d','tripo',fail);
    const input = await body(req,2000);
    if (input?.confirm !== true) fail(400,'Confirm the generation credit before continuing.');
    const image = await query('SELECT mime,data_url FROM lab_image_reviews WHERE id=? AND class_id=? AND owner_id=? AND status=?',id,cid,user.id,'approved').first();
    if (!image) fail(403,'Ask your teacher to approve this exact image.');
    if (!['image/png','image/jpeg'].includes(image.mime)) fail(400,'Submit a PNG or JPEG copy for approval to generate a model.');
    const previous = await jobFor();
    if (previous && previous.state !== 'upload_failed') return json(view(previous));
    await limit(db,'studio-lab-generation:'+user.id,10,60000);
    const claim = crypto.randomUUID(), now = Date.now();
    const reserved = await db.batch([
      query('UPDATE lab_generation_credits SET last_claim=? WHERE owner_id=? AND class_id=? AND remaining>0',claim,user.id,cid),
      query(`INSERT INTO lab_generation_jobs(image_id,owner_id,class_id,claim,state,created)
        SELECT ?,owner_id,class_id,?,'uploading',? FROM lab_generation_credits WHERE owner_id=? AND class_id=? AND last_claim=?
        ON CONFLICT(image_id) DO UPDATE SET claim=excluded.claim,state=excluded.state,created=excluded.created
        WHERE lab_generation_jobs.state='upload_failed'`,id,claim,now,user.id,cid,claim),
      query(`UPDATE lab_generation_credits SET remaining=remaining-1 WHERE owner_id=? AND class_id=? AND last_claim=?
        AND EXISTS (SELECT 1 FROM lab_generation_jobs WHERE image_id=? AND claim=?)`,user.id,cid,claim,id,claim)
    ]);
    if (!reserved[1].meta.changes) {
      const existing = await jobFor();
      if (existing && existing.state !== 'upload_failed') return json(view(existing));
      fail(409,'Ask your teacher to add a generation credit.');
    }

    let token;
    try {
      token = await env.labTripo.upload(image);
      await requireStudentCapability(db,user,'lab3d','tripo',fail);
    }
    catch (error) {
      await db.batch([
        query(`UPDATE lab_generation_credits SET remaining=remaining+1 WHERE owner_id=? AND class_id=?
          AND EXISTS (SELECT 1 FROM lab_generation_jobs WHERE image_id=? AND claim=? AND state='uploading')`,user.id,cid,id,claim),
        query("UPDATE lab_generation_jobs SET state='upload_failed' WHERE image_id=? AND claim=? AND state='uploading'",id,claim)
      ]);
      if (error.status === 403) throw error;
      const reason = error?.name === 'TripoAccountError' ? error.message : 'The image upload failed.';
      fail(502,reason+' Your generation credit was returned.');
    }
    await query("UPDATE lab_generation_jobs SET state='submitting' WHERE image_id=? AND claim=?",id,claim).run();
    let taskId;
    try { taskId = await env.labTripo.start(token); }
    catch {
      await query("UPDATE lab_generation_jobs SET state='uncertain' WHERE image_id=? AND claim=?",id,claim).run();
      fail(502,'Tripo did not confirm the request. Ask staff to check Tripo before trying another image.');
    }
    await query("UPDATE lab_generation_jobs SET state='processing',task_id=? WHERE image_id=? AND claim=?",taskId,id,claim).run();
    return json({state:'processing',released:false},202);
  }

  const job = await jobFor();
  if (!action && req.method === 'GET') {
    if (job?.state === 'processing') {
      await limit(db,'studio-lab-poll:'+user.id,90,60000);
      const task = await env.labTripo.status(job.task_id);
      const terminal = task.status === 'success' ? 'ready' : ['failed','cancelled','banned','expired'].includes(task.status) ? 'failed' : null;
      if (terminal) {
        await query("UPDATE lab_generation_jobs SET state=? WHERE image_id=? AND class_id=? AND state='processing'",terminal,id,cid).run();
        return json(view(await jobFor()));
      }
    }
    return json(view(job));
  }
  if (action === 'release' && req.method === 'POST' && !student) {
    const input = await body(req,2000);
    if (input?.confirm !== true) fail(400,'Confirm you inspected the model before releasing it.');
    const changed = await query(`UPDATE lab_generation_jobs SET released_at=COALESCE(released_at,?),released_by=COALESCE(released_by,?)
      WHERE image_id=? AND class_id=? AND state='ready'`,Date.now(),user.id,id,cid).run();
    if (!changed.meta.changes) fail(409,'Wait for the completed model before releasing it.');
    return json({state:'ready',released:true});
  }
  if (action === 'model' && req.method === 'GET') {
    if (job?.state !== 'ready' || (student && !job.released_at)) fail(404,'This model is not available to your account.');
    await limit(db,'studio-lab-model:'+user.id,30,60000);
    const task = await env.labTripo.status(job.task_id);
    const asset = env.labTripo.asset(task);
    if (!asset) fail(404,'The generated model is no longer available from Tripo.');
    return new Response(null,{status:303,headers:{location:asset,'cache-control':'no-store','referrer-policy':'no-referrer'}});
  }
  fail(405,'Method not allowed.');
}
