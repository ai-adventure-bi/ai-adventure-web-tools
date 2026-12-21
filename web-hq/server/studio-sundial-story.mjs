export async function runSundialStory({origin, headers, payload, env, user, db, fail, limit, heyotto, requireStudentCapability}){
  const request=(path,data,timeout)=>fetch(new URL('/studio/'+path,origin),{
    method:'POST',headers,body:JSON.stringify(data),redirect:'error',signal:AbortSignal.timeout(timeout)
  });
  const response=await request('story',payload,120000);
  if(!response.ok)return {status:response.status,result:await response.json()};
  if(!response.headers.get('content-type')?.startsWith('application/x-ndjson')){
    throw new Error('Expected a Sundial story stream.');
  }
  const reader=response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer='',calls=0;
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)throw new Error('Sundial ended the story without a result.');
      buffer+=value;
      if(buffer.length>300000)throw new Error('Sundial story message too large.');
      let end;
      while((end=buffer.indexOf('\n'))!==-1){
        const event=JSON.parse(buffer.slice(0,end));
        buffer=buffer.slice(end+1);
        if(event.type==='result')return {status:200,result:event.result};
        if(event.type!=='provider'||!/^[a-f0-9]{48}$/.test(event.token)||++calls>12){
          throw new Error('Invalid Sundial story request.');
        }
        const coding=event.request;
        if(coding?.model!=='heyotto-code'||coding.stream!==false||
           !Array.isArray(coding.messages)||coding.messages.length!==2||
           !Array.isArray(coding.tools)||coding.tools.length!==1){
          throw new Error('Expected a Sundial coding tool request.');
        }
        let reply=null,providerError=null;
        try{
          await requireStudentCapability(db,user,'sundial','ai',fail);
          await limit(db,`ai:${user.id}`,20,3600000);
          const providerRequest={model:'heyotto-code',stream:false,messages:coding.messages,
            tools:coding.tools,tool_choice:coding.tool_choice};
          if(env.HEYOTTO_APP_ID)providerRequest.app_id=env.HEYOTTO_APP_ID;
          reply=await heyotto({...env,HEYOTTO_TIMEOUT_MS:'20000'},user,'/chat/completions',{
            method:'POST',body:JSON.stringify(providerRequest)
          });
        }catch(error){
          if(!Number.isInteger(error.status))throw error;
          const status=Number(/^HeyOtto returned (\d{3})/.exec(error.message)?.[1]||error.status);
          providerError=status===429?'quota':status===504?'timeout':
            [400,401,402,403,409].includes(status)?'account':
            error.message.startsWith('HeyOtto did not return')?'reply':'unavailable';
        }
        if(JSON.stringify(reply).length>200000){reply=null;providerError='reply';}
        const ack=await request('story-reply',{token:event.token,reply,error:providerError},5000);
        if(!ack.ok)throw new Error('Sundial could not receive the story reply.');
      }
    }
  }finally{
    await reader.cancel().catch(()=>{});
  }
}
