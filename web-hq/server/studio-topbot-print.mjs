import {requireStudentCapability} from './studio-policy.mjs';

export async function studioTopbotPrint({req, url, env, user, db, json, fail, body, limit, manages}) {
  if (env.STUDIO_TOPBOT_ACCOUNTS !== '1') fail(404, 'TopBot account printing is unavailable.');
  if (!user) fail(401, 'Sign in to Web HQ to use the Print Room.');
  const query = (sql, ...values) => db.prepare(sql).bind(...values);

  if (url.pathname === '/api/studio/topbot/print') {
    if (user.role !== 'student') fail(403, 'Use a student account to request a print.');
    if (req.method !== 'POST') fail(405, 'Method not allowed.');
    await requireStudentCapability(db, user, 'topbot', 'print', fail);
    await limit(db, 'studio-topbot-print:'+user.id, 30, 60000);
    const {id} = await body(req, 2000);
    const job = await query(
      'UPDATE topbot_designs SET queued_at=COALESCE(queued_at,?) WHERE id=? AND owner_id=? AND class_id=? RETURNING queued_at,printed_at',
      Date.now(), typeof id === 'string' ? id : '', user.id, user.class_id).first();
    if (!job) fail(404, 'Saved top not found.');
    return json({status:job.printed_at === null ? 'waiting' : 'printed'});
  }

  if (!['teacher','admin'].includes(user.role)) fail(403, 'Teacher access is required.');
  const cid = url.searchParams.get('class') || '';
  if (!cid) {
    if (req.method !== 'GET') fail(405, 'Method not allowed.');
    const {results} = await query(`SELECT c.id,c.name,COUNT(d.id) AS submitted,COUNT(d.id)-COUNT(d.printed_at) AS waiting
      FROM classes c LEFT JOIN topbot_designs d ON d.class_id=c.id AND d.queued_at IS NOT NULL
      WHERE ?='admin' OR c.teacher=? OR EXISTS (SELECT 1 FROM class_teachers ct WHERE ct.class_id=c.id AND ct.user_id=?)
      GROUP BY c.id,c.name ORDER BY c.name,c.id`,
      user.role,user.id,user.id).all();
    return json({classes:results});
  }
  if (!await manages(cid)) fail(404, 'That classroom is not available.');
  const id = url.searchParams.get('id');
  const owner = url.searchParams.get('owner');

  if (id && owner && req.method === 'GET') {
    const job = await query(`SELECT d.recipe,d.title,d.filament,d.id,u.name AS student_name,c.name AS class_name
      FROM topbot_designs d JOIN users u ON u.id=d.owner_id JOIN classes c ON c.id=d.class_id
      WHERE d.class_id=? AND d.id=? AND d.owner_id=? AND d.queued_at IS NOT NULL`, cid,id,owner).first();
    if (!job) fail(404, 'Print request not found.');
    const {studioThumbnail,...recipe}=JSON.parse(job.recipe);
    return json({...job,recipe});
  }
  if (id && owner && req.method === 'POST') {
    const {printed} = await body(req, 2000);
    if (typeof printed !== 'boolean') fail(400, 'Choose a valid print status.');
    const job = await query(`UPDATE topbot_designs SET printed_at=?,printed_by=?
      WHERE class_id=? AND id=? AND owner_id=? AND queued_at IS NOT NULL RETURNING printed_at`,
      printed ? Date.now() : null, printed ? user.id : null, cid,id,owner).first();
    if (!job) fail(404, 'Print request not found.');
    return json({printed:job.printed_at !== null});
  }
  if (req.method !== 'GET' || id || owner) fail(405, 'Method not allowed.');
  const offset = Number(url.searchParams.get('offset') ?? 0);
  if (!Number.isSafeInteger(offset) || offset < 0) fail(400, 'Choose a valid page.');
  const {results} = await query(`SELECT d.id,d.owner_id,d.title,d.filament,d.queued_at,d.printed_at,u.name AS student_name
    FROM topbot_designs d JOIN users u ON u.id=d.owner_id
    WHERE d.class_id=? AND d.queued_at IS NOT NULL ORDER BY d.queued_at DESC,d.owner_id,d.id LIMIT 21 OFFSET ?`, cid,offset).all();
  return json({jobs:results.slice(0,20),nextOffset:results.length > 20 ? offset+20 : null});
}
