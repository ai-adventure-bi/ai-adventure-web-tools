import {studioSaveClass} from './studio-save-class.mjs';
import {requireStudentCapability} from './studio-policy.mjs';

const uuid = '[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}';
const endpoint = new RegExp('^/api/studio/lab3d(?:/('+uuid+'))?$');
export const labRoute = path => path.match(endpoint);

export async function studioLab({req,url,match,env,user,db,json,fail,body,limit}) {
  if (env.STUDIO_LAB_ACCOUNTS !== '1') return json({enabled:false});
  const id = match[1];
  if (!id && req.method === 'GET' && url.searchParams.has('status')) {
    return json({enabled:true,signedIn:Boolean(user),student:user?.role === 'student',generationEnabled:Boolean(env.labTripo)});
  }
  if (!user) fail(401,'Sign in to Web HQ to use Workshop account saves.');
  if (user.role==='student') await requireStudentCapability(db,user,'lab3d',req.method === 'POST' ? 'save' : 'open',fail);
  const classId=await studioSaveClass(db,user,req.method==='POST',fail);
  const query = (sql,...values) => db.prepare(sql).bind(...values);
  if (req.method === 'GET' && id) {
    const project = await query('SELECT packed FROM lab_account_projects WHERE owner_id=? AND class_id=? AND id=?',
      user.id,classId,id).first();
    if (!project) fail(404,'Saved Workshop model not found.');
    return new Response(Buffer.from(project.packed,'base64'),{headers:{
      'content-type':'application/octet-stream','cache-control':'no-store','x-content-type-options':'nosniff'
    }});
  }
  if (req.method === 'GET') {
    const offset = Number(url.searchParams.get('offset') ?? 0);
    if (!Number.isSafeInteger(offset) || offset < 0) fail(400,'Choose a valid page.');
    const {results} = await query(`SELECT id,title,queued_at,printed_at FROM lab_account_projects
      WHERE owner_id=? AND class_id=? ORDER BY created DESC,id DESC LIMIT 21 OFFSET ?`,user.id,classId,offset).all();
    return json({projects:results.slice(0,20),nextOffset:results.length > 20 ? offset+20 : null});
  }
  if (req.method !== 'POST' || id) fail(405,'Method not allowed.');
  await limit(db,'studio-lab-save:'+user.id,15,60000);
  const input = await body(req,4050000);
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail(400,'Send a Workshop model.');
  const title = typeof input.title === 'string' ? input.title.trim() : '';
  if (!title || title.length > 60 || typeof input.id !== 'string' || !new RegExp('^'+uuid+'$').test(input.id)) {
    fail(400,'Enter a name for this model.');
  }
  if (typeof input.packed !== 'string' || !input.packed || input.packed.length > 4000000 ||
      input.packed.length % 4 || /[^A-Za-z0-9+/=]/.test(input.packed)) fail(400,'This model could not be read.');
  if (typeof env.validateLabProject !== 'function') fail(503,'Workshop account saving is unavailable.');
  try { env.validateLabProject(input.packed); }
  catch (error) { fail(400,error.message); }
  if(input.replace===true){
    const updated=await query('UPDATE lab_account_projects SET title=?,packed=? WHERE owner_id=? AND class_id=? AND id=? AND queued_at IS NULL AND printed_at IS NULL',title,input.packed,user.id,classId,input.id).run();
    if(!updated.meta.changes)fail(409,'Open the latest saved model before editing this print submission.');
    return json({id:input.id,title});
  }
  await query(`INSERT INTO lab_account_projects(owner_id,id,class_id,title,packed,created)
    VALUES(?,?,?,?,?,?) ON CONFLICT(owner_id,id) DO NOTHING`,user.id,input.id,classId,title,input.packed,Date.now()).run();
  const saved = await query('SELECT id,title,packed FROM lab_account_projects WHERE owner_id=? AND class_id=? AND id=?',
    user.id,classId,input.id).first();
  if (!saved || saved.title !== title || saved.packed !== input.packed) fail(409,'That save already belongs to another model.');
  return json({id:saved.id,title:saved.title},201);
}
