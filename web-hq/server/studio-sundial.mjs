export const sundialRoute = path => /^\/api\/studio\/sundial\/(state|command)$/.exec(path);

export async function studioSundial({req, match, env, user, db, json, fail, body, requireStudentCapability}){
  if(env.STUDIO_SUNDIAL_PREVIEW!=='1'||!env.STUDIO_SUNDIAL_ORIGIN||
     !/^[a-fA-F0-9]{64}$/.test(env.STUDIO_SUNDIAL_SECRET||''))fail(404,'Sundial preview is unavailable.');
  const action=match[1];
  if(req.method!==(action==='state'?'GET':'POST'))fail(405,'Method not allowed.');
  if(!user)fail(401,'Sign in to Web HQ.');
  if(user.role!=='student')fail(403,'Use a Web HQ student account.');
  await requireStudentCapability(db,user,'sundial','play',fail);
  const classroom=await db.prepare('SELECT id,name FROM classes WHERE id=?').bind(user.class_id).first();
  if(!classroom)fail(403,'A classroom is required.');
  const payload={identity:{id:user.id,name:user.name,classId:classroom.id,className:classroom.name}};
  if(action==='command'){
    const input=await body(req,16384);
    if(typeof input?.id!=='string'||typeof input?.command!=='string')fail(400,'Enter a Sundial command.');
    Object.assign(payload,{id:input.id,command:input.command});
  }
  let response,result;
  try{
    const origin=new URL(env.STUDIO_SUNDIAL_ORIGIN);
    if(origin.protocol!=='https:'||origin.href!==origin.origin+'/')throw new Error();
    response=await fetch(new URL('/studio/'+action,origin),{
      method:'POST',
      headers:{Authorization:'Bearer '+env.STUDIO_SUNDIAL_SECRET,'Content-Type':'application/json'},
      body:JSON.stringify(payload),
      redirect:'error',
      signal:AbortSignal.timeout(8000)
    });
    if(![200,400,422].includes(response.status))throw new Error();
    result=await response.json();
  }catch{
    fail(502,'Sundial is temporarily unavailable. Try again in a moment.');
  }
  return json(result,response.status);
}
