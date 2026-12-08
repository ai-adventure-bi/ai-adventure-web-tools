import {tripoAssetHost} from './tripo-hosts.mjs';

export function accountTripo(key, fetcher=fetch) {
  if (!key) return undefined;
  async function call(path,body) {
    const response = await fetcher('https://openapi.tripo3d.com/v3/'+path,{
      method:body ? 'POST' : 'GET', redirect:'error',
      headers:{Authorization:'Bearer '+key,...(typeof body==='string'?{'content-type':'application/json'}:{})},
      body,signal:AbortSignal.timeout(30000)
    });
    const result = await response.json();
    if (!response.ok || result?.code !== 0 || !result.data) throw Error('Tripo request failed.');
    return result.data;
  }
  return {
    async upload(image) {
      const body = new FormData();
      const bytes = Buffer.from(image.data_url.split(',')[1],'base64');
      body.append('file',new Blob([bytes],{type:image.mime}),image.mime==='image/png'?'approved.png':'approved.jpg');
      const {file_token} = await call('files',body);
      if (typeof file_token !== 'string' || !file_token) throw Error('Tripo did not return an image token.');
      return file_token;
    },
    async start(token) {
      const {task_id} = await call('generation/image-to-model',JSON.stringify({
        input:token,model:'v3.1-20260211',face_limit:50000,texture:false,pbr:false
      }));
      if (typeof task_id !== 'string' || !task_id) throw Error('Tripo did not return a task ID.');
      return task_id;
    },
    status(taskId) { return call('tasks/'+encodeURIComponent(taskId)); },
    asset(task) {
      try {
        const url = new URL(task.output?.model_url || task.output?.model?.url);
        if (url.protocol === 'https:' && !url.username && !url.password && (!url.port || url.port==='443') && tripoAssetHost(url.hostname)) return url.href;
      } catch {}
      return null;
    }
  };
}
