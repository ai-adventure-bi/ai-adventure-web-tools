export async function vault(env,name,args,fail){
  if(!env.SUPABASE_URL||!env.SUPABASE_SECRET_KEY)fail(503,'The teacher needs to connect Supabase before using HeyOtto. Pasting and editing code still work.');
  const headers={'content-type':'application/json',apikey:env.SUPABASE_SECRET_KEY};
  if(!env.SUPABASE_SECRET_KEY.startsWith('sb_secret_'))headers.Authorization=`Bearer ${env.SUPABASE_SECRET_KEY}`;
  let response;try{response=await fetch(`${env.SUPABASE_URL.replace(/\/$/,'')}/rest/v1/rpc/${name}`,{method:'POST',headers,body:JSON.stringify(args),signal:AbortSignal.timeout(15000)});}catch{fail(502,'The secure HeyOtto key store could not be reached.');}
  if(!response.ok)fail(502,`The secure key store returned ${response.status}. Check the Supabase server configuration.`);
  return response.json();
}
