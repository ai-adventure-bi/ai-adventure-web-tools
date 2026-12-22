export async function studioSaveClass(db,user,create,fail){
  if(user.role==='student')return user.class_id;
  if(!['teacher','admin'].includes(user.role))fail(403,'This account cannot save Studio work.');
  const staffRoom=()=>db.prepare("SELECT id FROM classes WHERE slug='staff-room'").bind().first();
  let room=await staffRoom();
  if(!room&&create){
    await db.prepare("INSERT INTO classes(id,name,slug,teacher,created) VALUES('studio-staff-room','Staff Room','staff-room',?,?) ON CONFLICT DO NOTHING")
      .bind(user.id,Date.now()).run();
    room=await staffRoom();
    if(!room)fail(503,'Staff Room is unavailable.');
  }
  return room?.id??'studio-staff-room';
}
