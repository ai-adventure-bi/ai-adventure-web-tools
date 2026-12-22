import {studioSaveClass} from './studio-save-class.mjs';
import {requireStudentCapability} from './studio-policy.mjs';

const endpoint = /^\/api\/studio\/topbot(?:\/([a-f0-9-]+))?$/;
export const topbotRoute = path => path.match(endpoint);

export async function studioTopbot({req, url, match, env, user, db, json, fail, body, limit}) {
  if (env.STUDIO_TOPBOT_ACCOUNTS !== '1') return json({enabled: false});
  if (req.method === 'GET' && !match[1] && url.searchParams.get('status') === '1') return json({enabled:true, signedIn:Boolean(user), staff:Boolean(user && user.role!=='student')});
  if (!user && req.method === 'GET' && !match[1]) return json({enabled: true, signedIn: false});
  if (!user) fail(401, 'Sign in to Web HQ to use your saved tops.');
  if (user.role==='student') await requireStudentCapability(db, user, 'topbot', req.method === 'POST' ? 'save' : 'open', fail);
  const classId=await studioSaveClass(db,user,req.method==='POST',fail);

  const query = (sql, ...values) => db.prepare(sql).bind(...values);
  if (req.method === 'GET' && match[1]) {
    const top = await query('SELECT id,title,filament,recipe FROM topbot_designs WHERE id=? AND owner_id=? AND class_id=?',
      match[1], user.id, classId).first();
    if (!top) fail(404, 'Saved top not found.');
    const {studioThumbnail,...recipe}=JSON.parse(top.recipe);
    return json({...top,recipe,thumbnail:studioThumbnail});
  }
  if (req.method === 'GET') {
    const offset = Number(url.searchParams.get('offset') ?? 0);
    if (!Number.isSafeInteger(offset) || offset < 0) fail(400, 'Choose a valid page.');
    const {results} = await query(
      'SELECT id,title,created,queued_at,printed_at,recipe FROM topbot_designs WHERE owner_id=? AND class_id=? ORDER BY created DESC,id DESC LIMIT 21 OFFSET ?',
      user.id, classId, offset).all();
    return json({enabled:true, signedIn:true, designs:results.slice(0,20).map(({recipe,...design})=>({...design,thumbnail:JSON.parse(recipe).studioThumbnail})), nextOffset:results.length > 20 ? offset+20 : null});
  }
  if (req.method !== 'POST' || match[1]) fail(405, 'Method not allowed.');

  await limit(db, 'studio-topbot:'+user.id, 40, 60000);
  const input = await body(req, 215000);
  const title = typeof input.title === 'string' && input.title.trim();
  if (!title || title.length > 60 || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(input.id ?? '') ||
      !['pastel','vivid','white'].includes(input.filament)) fail(400, 'Enter a design name and choose a filament.');
  if (typeof env.validateTopbotRecipe !== 'function') fail(503, 'TopBot saving is unavailable on this deployment.');
  let recipe;
  try {
    if (!input.recipe || typeof input.recipe !== 'object' || Array.isArray(input.recipe)) throw new Error();
    const normalized=env.validateTopbotRecipe(input.recipe);
    if(input.thumbnail!==undefined){
      const thumbnail=input.thumbnail;
      if(typeof thumbnail!=='string'||thumbnail.length>32000||!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(thumbnail))fail(400,'The preview image is invalid.');
      normalized.studioThumbnail=thumbnail;
    }
    recipe=JSON.stringify(normalized);
  } catch {
    fail(400, 'This design recipe is invalid.');
  }
  if(input.replace===true){
    const updated=await query('UPDATE topbot_designs SET title=?,filament=?,recipe=? WHERE id=? AND owner_id=? AND class_id=? AND title=? AND queued_at IS NULL AND printed_at IS NULL',title,input.filament,recipe,input.id,user.id,classId,title).run();
    if(!updated.meta.changes)fail(409,'Open the latest saved top before editing this print submission.');
    return json({id:input.id,title});
  }
  await query(
    'INSERT INTO topbot_designs(id,owner_id,class_id,title,filament,recipe,created) VALUES(?,?,?,?,?,?,?) ON CONFLICT(owner_id,id) DO NOTHING',
    input.id, user.id, classId, title, input.filament, recipe, Date.now()).run();
  const saved = await query('SELECT id,title,filament,recipe,created FROM topbot_designs WHERE id=? AND owner_id=? AND class_id=?',
    input.id, user.id, classId).first();
  if (!saved || saved.recipe !== recipe || saved.title !== title || saved.filament !== input.filament) fail(409, 'That save was already used for a different design.');
  return json({id:saved.id, title:saved.title, created:saved.created}, 201);
}
