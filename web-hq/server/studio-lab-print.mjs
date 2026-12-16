import {requireStudentCapability} from './studio-policy.mjs';

const base = '/api/studio/lab3d';
export const labPrintRoute = path => path === base+'/print' || path === base+'/print-room';

export async function studioLabPrint({req,url,env,user,db,json,fail,body,limit,manages}) {
  if (env.STUDIO_LAB_ACCOUNTS !== '1') fail(404,'The Workshop account Print Room is unavailable.');
  if (!user) fail(401,'Sign in to Web HQ to use the Print Room.');
  const query = (sql,...values) => db.prepare(sql).bind(...values);
  if (url.pathname === base+'/print') {
    if (user.role !== 'student') fail(403,'Use a student account to submit a model.');
    if (req.method !== 'POST') fail(405,'Method not allowed.');
    await requireStudentCapability(db,user,'lab3d','print',fail);
    const input = await body(req,2000);
    const id = typeof input?.id === 'string' ? input.id : '';
    const scope = [id,user.id,user.class_id];
    const project = await query('SELECT packed,queued_at,printed_at FROM lab_account_projects WHERE id=? AND owner_id=? AND class_id=?',...scope).first();
    if (!project) fail(404,'Saved Workshop model not found.');
    if (project.queued_at !== null) return json({status:project.printed_at === null ? 'waiting' : 'printed'});
    await limit(db,'studio-lab-print:'+user.id,15,60000);
    if (typeof env.validateLabPrintProject !== 'function') fail(503,'Workshop print checks are unavailable.');
    try { env.validateLabPrintProject(project.packed); }
    catch (error) { fail(error.status === 409 ? 409 : 400,error.message); }
    const job = await query(`UPDATE lab_account_projects SET queued_at=COALESCE(queued_at,?)
      WHERE id=? AND owner_id=? AND class_id=? RETURNING printed_at`,Date.now(),...scope).first();
    if (!job) fail(404,'Saved Workshop model not found.');
    return json({status:job.printed_at === null ? 'waiting' : 'printed'});
  }

  if (!['teacher','admin'].includes(user.role)) fail(403,'Teacher access is required.');
  const cid = url.searchParams.get('class');
  if (!cid) {
    if (req.method !== 'GET') fail(405,'Method not allowed.');
    const {results} = await query(`SELECT c.id,c.name,COUNT(p.id) AS submitted,COUNT(p.id)-COUNT(p.printed_at) AS waiting
      FROM classes c LEFT JOIN lab_account_projects p ON p.class_id=c.id AND p.queued_at IS NOT NULL
      WHERE ?='admin' OR c.teacher=? OR EXISTS (SELECT 1 FROM class_teachers ct WHERE ct.class_id=c.id AND ct.user_id=?)
      GROUP BY c.id,c.name ORDER BY c.name,c.id`,
      user.role,user.id,user.id).all();
    return json({classes:results});
  }
  if (!await manages(cid)) fail(404,'That classroom is not available.');
  const id = url.searchParams.get('id'), owner = url.searchParams.get('owner');
  if (id && owner && req.method === 'GET') {
    const job = await query(`SELECT packed FROM lab_account_projects
      WHERE class_id=? AND id=? AND owner_id=? AND queued_at IS NOT NULL`,cid,id,owner).first();
    if (!job) fail(404,'Print request not found.');
    return new Response(Buffer.from(job.packed,'base64'),{headers:{
      'content-type':'application/octet-stream','cache-control':'no-store','x-content-type-options':'nosniff'
    }});
  }
  if (id && owner && req.method === 'POST') {
    const input = await body(req,2000);
    if (typeof input?.printed !== 'boolean') fail(400,'Choose a valid print status.');
    const job = await query(`UPDATE lab_account_projects SET printed_at=?,printed_by=?
      WHERE class_id=? AND id=? AND owner_id=? AND queued_at IS NOT NULL RETURNING printed_at`,
      input.printed ? Date.now() : null,input.printed ? user.id : null,cid,id,owner).first();
    if (!job) fail(404,'Print request not found.');
    return json({printed:job.printed_at !== null});
  }
  if (req.method !== 'GET' || id || owner) fail(405,'Method not allowed.');
  const offset = Number(url.searchParams.get('offset') ?? 0);
  if (!Number.isSafeInteger(offset) || offset < 0) fail(400,'Choose a valid page.');
  const {results} = await query(`SELECT p.id,p.owner_id,p.title,p.queued_at,p.printed_at,u.name AS student_name
    FROM lab_account_projects p JOIN users u ON u.id=p.owner_id
    WHERE p.class_id=? AND p.queued_at IS NOT NULL ORDER BY p.queued_at DESC,p.owner_id,p.id LIMIT 21 OFFSET ?`,cid,offset).all();
  return json({jobs:results.slice(0,20),nextOffset:results.length > 20 ? offset+20 : null});
}
