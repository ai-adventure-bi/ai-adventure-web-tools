import {validateThumbnail} from './media.mjs';

const tools = {
 webhq:{list:'SELECT id,title FROM projects WHERE owner=? AND trashed=0 ORDER BY updated DESC,id',detail:"SELECT COALESCE(NULLIF(saved.thumbnail,''),NULLIF(draft.thumbnail,''),v.thumbnail) AS thumbnail FROM projects p LEFT JOIN versions v ON v.id=p.published_id LEFT JOIN versions saved ON saved.id=('draft-preview:'||p.id) AND saved.project_id=p.id AND saved.revision=p.revision LEFT JOIN publish_reviews review ON review.id=p.pending_review_id AND review.project_id=p.id LEFT JOIN versions draft ON draft.id=review.version_id AND draft.project_id=p.id WHERE p.owner=? AND p.trashed=0 AND p.id=?"},
 topbot:{flag:'STUDIO_TOPBOT_ACCOUNTS',list:'SELECT id,title FROM topbot_designs WHERE owner_id=? ORDER BY created DESC,id',detail:'SELECT recipe FROM topbot_designs WHERE owner_id=? AND id=?'},
 lab3d:{flag:'STUDIO_LAB_ACCOUNTS',list:'SELECT id,title FROM lab_account_projects WHERE owner_id=? ORDER BY created DESC,id',detail:'SELECT packed FROM lab_account_projects WHERE owner_id=? AND id=?'},
 ml:{flag:'STUDIO_ML_PREVIEW',list:'SELECT id,title,class_id FROM ml_datasets WHERE owner_id=? ORDER BY created DESC,id',detail:'SELECT mode,dataset FROM ml_datasets WHERE owner_id=? AND id=?'}
};

export async function studioCreations({req,url,match,env,user,db,json,fail,limit}){
 if(req.method!=='GET')fail(405,'Method not allowed.');
 const [,tool,id]=match, config=tools[tool];
 if(config.flag&&env[config.flag]!=='1')return id?fail(404,'Preview unavailable.'):json({items:[],nextOffset:null});
 if(!id){
  const offset=Number(url.searchParams.get('offset')??0);
  if(!Number.isSafeInteger(offset)||offset<0)fail(400,'Choose a valid page.');
  const {results}=await db.prepare(config.list+' LIMIT 25 OFFSET ?').bind(user.id,offset).all();
  return json({items:results.slice(0,24),nextOffset:results.length>24?offset+24:null});
 }
 if(tool==='lab3d'||tool==='topbot')await limit(db,'studio-creation-preview:'+user.id,80,60000);
 const row=await db.prepare(config.detail).bind(user.id,id).first();
 if(!row)fail(404,'Preview unavailable.');
 let image;
 try{
  if(tool==='lab3d'&&env.renderLabThumbnail)return svgPreview(env.renderLabThumbnail(row.packed));
  if(tool==='webhq')image=row.thumbnail;
  if(tool==='topbot'){
   const {studioThumbnail,...recipe}=JSON.parse(row.recipe);
   image=studioThumbnail;
   if(!image&&env.renderTopThumbnail)return svgPreview(env.renderTopThumbnail(recipe));
  }
  if(tool==='ml'){
   const dataset=JSON.parse(row.dataset);
   const groups=dataset.classes.filter(group=>group.previews?.length);
   const chosen=row.mode==='sound'?[groups.find(group=>!/background|noise/i.test(group.name))||groups[0]].filter(Boolean):groups;
   const samples=chosen.slice(0,6).map(group=>({label:group.name,image:validateThumbnail(group.previews[0])})).filter(sample=>sample.image);
   if(url.searchParams.has('samples'))return json({mode:row.mode,samples});
   image=samples[0]?.image;
  }
  image=validateThumbnail(image||'');
 }catch{fail(404,'Preview unavailable.');}
 if(!image)fail(404,'Preview unavailable.');
 return new Response(Buffer.from(image.split(',')[1],'base64'),{headers:{'content-type':'image/jpeg','cache-control':'private, no-store','x-content-type-options':'nosniff'}});
}

function svgPreview(svg){
 return new Response(svg,{headers:{'content-type':'image/svg+xml','cache-control':'private, no-store',
  'content-security-policy':"default-src 'none'; sandbox",'x-content-type-options':'nosniff'}});
}
