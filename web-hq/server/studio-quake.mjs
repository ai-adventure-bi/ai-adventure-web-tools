import {createHmac,timingSafeEqual} from 'node:crypto';
import {vault} from './studio-vault.mjs';

const cookieName='studio_quake';
const cookiePath='/api/quake-quest/heyotto';
const signature=(secret,session,token)=>createHmac('sha256',secret).update(session.hash+':'+token).digest('hex');
function boundToken(req,secret,session){
 const value=req.headers.get('cookie')?.match(/(?:^|;\s*)studio_quake=([A-Za-z0-9_-]+)\.([a-f0-9]{64})(?=;|$)/);
 if(!value)return null;
 return timingSafeEqual(Buffer.from(value[2],'hex'),Buffer.from(signature(secret,session,value[1]),'hex'))?value[1]:null;
}
export async function studioQuake({req,url,action,env,session,db,json,fail,body,limit,requireStudentCapability}){
 const read=action==='status'||action==='round';
 if(req.method!==(read?'GET':'POST'))fail(405,'Method not allowed.');
 if(!session){
  if(action==='status')return json({connected:false});
  fail(401,'Sign in to Studio to use linked HeyOtto.');
 }
 const user=session.user;
 if(action!=='disconnect')await requireStudentCapability(db,user,'quake','ai',fail);
 const secret=env.QUAKE_PROXY_TOKEN;
 if(!secret||!env.QUAKE_BACKEND_URL)fail(503,'Quake Quest is unavailable.');
 const token=boundToken(req,secret,session);
 if(action==='status'&&!token)return json({connected:false});
 const attributes='; Path='+cookiePath+'; HttpOnly; SameSite=Strict'+(url.protocol==='https:'?'; Secure':'');
 const expired=cookieName+'='+attributes+'; Max-Age=0';
 if(action==='disconnect'&&!token)return json({connected:false},200,{'set-cookie':expired});
 if(!token&&action!=='connect')fail(401,'Connect your linked HeyOtto account first.');

 let payload;
 if(!read)payload=await body(req,16000);
 if(action==='connect'){
  await limit(db,'quake-connect:'+user.id,8,60000);
  if(!user.key_saved||!user.vault_id)fail(409,'Ask your teacher to link your HeyOtto account.');
  const key=await vault(env,'oracle_read_key',{account_id:user.vault_id},fail);
  if(typeof key!=='string'||!key)fail(409,'Ask your teacher to link your HeyOtto account.');
  payload={key};
 }
 const upstream=new URL('/api/quake-quest/heyotto/'+action,env.QUAKE_BACKEND_URL);
 if(upstream.protocol!=='https:')fail(503,'The Quake Quest service needs HTTPS.');
 upstream.search=url.search;
 const headers={'X-Quake-Proxy-Token':secret,Origin:upstream.origin};
 if(token)headers.Cookie='qq_otto='+token;
 if(!read)headers['Content-Type']='application/json';
 let response;
 try{response=await fetch(upstream,{method:req.method,headers,body:read?undefined:JSON.stringify(payload),redirect:'error',signal:AbortSignal.timeout(30000)});}
 catch{fail(503,'The Quake Quest service is temporarily unavailable.');}
 const responseHeaders={'content-type':'application/json','cache-control':'no-store'};
 if(action==='connect'&&response.ok){
  const issued=response.headers.getSetCookie().map(cookie=>cookie.match(/^qq_otto=([A-Za-z0-9_-]+);/)).find(Boolean)?.[1];
  if(!issued)fail(502,'Quake Quest did not start a HeyOtto session.');
  responseHeaders['set-cookie']=cookieName+'='+issued+'.'+signature(secret,session,issued)+attributes;
  return json({connected:true},200,responseHeaders);
 }
 if(action==='connect')fail(response.status,'Quake Quest could not connect to your linked HeyOtto account.');
 if(action==='disconnect')responseHeaders['set-cookie']=expired;
 return new Response(response.body,{status:response.status,headers:responseHeaders});
}
