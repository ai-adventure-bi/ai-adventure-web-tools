import {runSundialStory} from './studio-sundial-story.mjs';

export const sundialRoute = path => /^\/api\/studio\/sundial\/(state|command|account-name|admin-rooms|admin-change)$/.exec(path);

export async function studioSundial({req, match, env, user, db, json, fail, body, requireStudentCapability, heyotto}){
  if(env.STUDIO_SUNDIAL_PREVIEW!=='1'||!env.STUDIO_SUNDIAL_ORIGIN||
     !/^[a-fA-F0-9]{64}$/.test(env.STUDIO_SUNDIAL_SECRET||''))fail(404,'Sundial preview is unavailable.');
  const action=match[1];
  if(req.method!==(['state','admin-rooms'].includes(action)?'GET':'POST'))fail(405,'Method not allowed.');
  if(!user)fail(401,'Sign in to Web HQ.');
  const staff=['teacher','admin'].includes(user.role);
  if(action.startsWith('admin-')&&!staff)fail(403,'Only staff can manage this world.');
  const requested=new URL(req.url).searchParams.get('class');
  if(!staff)await requireStudentCapability(db,user,'sundial','play',fail);
  const classroom=staff
    ? await db.prepare("SELECT c.id,c.name FROM classes c WHERE (?='admin' OR c.teacher=? OR EXISTS(SELECT 1 FROM class_teachers t WHERE t.class_id=c.id AND t.user_id=?)) AND c.id=COALESCE(?,c.id) ORDER BY c.name,c.id LIMIT 1").bind(user.role,user.id,user.id,requested).first()
    : await db.prepare('SELECT id,name FROM classes WHERE id=?').bind(user.class_id).first();
  if(!classroom)fail(403,'Choose a classroom you manage to open Sundial.');
  const payload={identity:{id:user.id,name:user.name,classId:classroom.id,className:classroom.name,role:user.role}};
  const roster=await db.prepare("SELECT id FROM users WHERE class_id=? AND role='student' AND disabled=0").bind(classroom.id).all();
  payload.active_students=roster.results.map(student=>student.id);
  if(action==='account-name'){
    const {display_name}=await body(req,1000);
    if(typeof display_name!=='string'||!display_name.trim()||display_name.trim().length>80)fail(400,'Enter a display name of 1 to 80 characters.');
    payload.display_name=display_name.trim();
  }
  if(action==='admin-change'){
    payload.change=await body(req,3000);
    if(['archive_starting_room','restore_starting_room'].includes(payload.change?.action)&&user.role!=='admin')
      fail(403,'Only Studio admins can archive or restore starting rooms.');
    if(payload.change?.action==='teleport_student'){
      const id=payload.change.studentId;
      if(typeof id!=='string')fail(400,'Choose a student.');
      const student=await db.prepare("SELECT id,name FROM users WHERE id=? AND class_id=? AND role='student' AND disabled=0").bind(id,classroom.id).first();
      if(!student)fail(404,'Choose an active student in this classroom.');
      payload.student={id:student.id,name:student.name,role:'student',classId:classroom.id,className:classroom.name};
    }
  }
  let story=false;
  if(action==='command'){
    const input=await body(req,16384);
    if(typeof input?.id!=='string'||typeof input?.command!=='string')fail(400,'Enter a Sundial command.');
    const command=input.command.trim().replace(/^story\s+/i,'');
    if(!command || command.length>2000)fail(400,'Enter an action of up to 2000 characters.');
    const speech=/^say\s+\S/i.test(command) || /^(?:hello|hi|hey)(?:,?\s+[\p{L}\p{N}_][\p{L}\p{N}_ -]{0,49})?[.!?]*$/iu.test(command);
    story=!speech&&env.STUDIO_SUNDIAL_STORY==='1'&&!!user.key_saved;
    if(story){
      try{await requireStudentCapability(db,user,'sundial','ai',fail);}
      catch(error){if(error.status!==403)throw error;story=false;}
    }
    Object.assign(payload,{id:input.id,command});
  }
  let response,result;
  try{
    const origin=new URL(env.STUDIO_SUNDIAL_ORIGIN);
    if(origin.protocol!=='https:'||origin.href!==origin.origin+'/')throw new Error();
    const headers={Authorization:'Bearer '+env.STUDIO_SUNDIAL_SECRET,'Content-Type':'application/json'};
    if(story){
      const turn=await runSundialStory({origin,headers,payload,env,user,db,fail,heyotto,requireStudentCapability});
      return json(turn.result,turn.status);
    }
    response=await fetch(new URL('/studio/'+action,origin),{
      method:'POST',
      headers,
      body:JSON.stringify(payload),
      redirect:'error',
      signal:AbortSignal.timeout(8000)
    });
    if(![200,400,422].includes(response.status))throw new Error();
    result=await response.json();
  }catch{
    fail(502,'Sundial is temporarily unavailable. Try again in a moment.');
  }
  if(action==='state' && response.ok)result.storyPreview=env.STUDIO_SUNDIAL_STORY==='1';
  return json(result,response.status);
}
