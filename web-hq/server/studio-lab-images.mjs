import {validateMedia} from './media.mjs';
import {requireStudentCapability} from './studio-policy.mjs';

const base = '/api/studio/lab3d/images';
const uuid = '[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}';
const uuidPattern = new RegExp('^'+uuid+'$');
const route = new RegExp('^'+base+'(?:/('+uuid+')(?:/(file))?)?$');
export const labImageRoute = path => path.match(route);

export async function studioLabImages({req,url,match,env,user,db,json,fail,body,limit,manages}) {
  if (env.STUDIO_LAB_ACCOUNTS !== '1') fail(404,'3D Lab account image review is unavailable.');
  if (!user) fail(401,'Sign in to Web HQ to use image review.');
  const student = user.role === 'student';
  if (!student && !['teacher','admin'].includes(user.role)) fail(403,'Image review is unavailable for this account.');
  const [ , id, file ] = match;
  const classId = student ? user.class_id : url.searchParams.get('class');
  if (student) await requireStudentCapability(db,user,'lab3d',req.method === 'POST' ? 'image' : 'open',fail);
  if (!classId || (!student && !await manages(classId))) fail(404,'That classroom is not available.');

  const query = (sql,...values) => db.prepare(sql).bind(...values);
  const ownerFilter = student ? ' AND owner_id=?' : '';
  const scope = student ? [classId,user.id] : [classId];
  if (req.method === 'GET' && file) {
    const image = await query('SELECT mime,data_url FROM lab_image_reviews WHERE id=? AND class_id=?'+ownerFilter,id,...scope).first();
    if (!image) fail(404,'Image not found.');
    return new Response(Buffer.from(image.data_url.split(',')[1],'base64'),{headers:{
      'content-type':image.mime,'cache-control':'no-store','x-content-type-options':'nosniff',
      'content-security-policy':"default-src 'none'; sandbox"
    }});
  }
  if (req.method === 'GET' && !id) {
    const offset = Number(url.searchParams.get('offset') ?? 0);
    if (!Number.isSafeInteger(offset) || offset < 0) fail(400,'Choose a valid page.');
    const studentName = student ? '' : ',(SELECT name FROM users WHERE users.id=lab_image_reviews.owner_id) AS student_name';
    const {results} = await query(`SELECT id,title,status,created,reviewed_at${studentName} FROM lab_image_reviews
      WHERE class_id=?${ownerFilter} ORDER BY ${student ? '' : "CASE WHEN status='pending' THEN 0 ELSE 1 END,"}created DESC,id DESC LIMIT 21 OFFSET ?`,...scope,offset).all();
    return json({images:results.slice(0,20),nextOffset:results.length > 20 ? offset+20 : null});
  }
  if (req.method !== 'POST' || file || Boolean(id) === student) fail(405,'Method not allowed.');

  const input = await body(req,student ? 2850000 : 2000);
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail(400,'Send valid image review information.');
  if (!student) {
    if (!['approved','rejected'].includes(input.status)) fail(400,'Choose Approve or Reject.');
    const changed = await query(`UPDATE lab_image_reviews SET status=?,reviewed_at=?,reviewed_by=?
      WHERE id=? AND class_id=? AND status='pending' RETURNING status`,input.status,Date.now(),user.id,id,classId).first();
    if (!changed) fail(409,'This image is unavailable or already reviewed. Refresh the list.');
    return json(changed);
  }

  await limit(db,'studio-lab-image:'+user.id,10,60000);
  const title = typeof input.title === 'string' ? input.title.trim() : '';
  if (!title || title.length > 60 || typeof input.id !== 'string' || !uuidPattern.test(input.id)) fail(400,'Enter a short name for this image.');
  let image;
  try {
    let dataUrl=input.dataUrl;
    if(input.generatedUrl&&env.downloadOttoImage){
      const {buffer,type}=await env.downloadOttoImage(input.generatedUrl);
      if(buffer.length>2*1024*1024)throw Error('Choose an image up to 2 MB.');
      dataUrl='data:'+type+';base64,'+buffer.toString('base64');
    }
    image = validateMedia(title,dataUrl);
    if (!['image/png','image/jpeg','image/webp'].includes(image.mime)) throw Error('Upload a PNG, JPEG or WebP image.');
  } catch (error) { fail(400,error.message); }
  await query(`INSERT INTO lab_image_reviews(id,owner_id,class_id,title,mime,data_url,status,created)
    VALUES(?,?,?,?,?,?,'pending',?) ON CONFLICT(id) DO NOTHING`,input.id,user.id,classId,title,image.mime,image.dataUrl,Date.now()).run();
  const saved = await query('SELECT status,title,data_url FROM lab_image_reviews WHERE id=? AND class_id=? AND owner_id=?',
    input.id,classId,user.id).first();
  if (!saved || saved.title !== title || saved.data_url !== image.dataUrl) fail(409,'Start a new request for this image.');
  return json({id:input.id,status:saved.status},201);
}
