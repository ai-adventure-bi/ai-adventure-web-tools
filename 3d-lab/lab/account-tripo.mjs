import {tripoAssetHost} from './tripo-hosts.mjs';

function providerError(message) {
  return Object.assign(new Error(message),{name:'TripoAccountError'});
}

export function accountTripo(key, fetcher=fetch) {
  if (!key) return undefined;
  async function call(path,body) {
    let response;
    try { response = await fetcher('https://openapi.tripo3d.com/v3/'+path,{
      method:body ? 'POST' : 'GET', redirect:'error',
      headers:{Authorization:'Bearer '+key,...(typeof body==='string'?{'content-type':'application/json'}:{})},
      body,signal:AbortSignal.timeout(30000)
    }); } catch (error) {
      throw providerError(error?.name === 'TimeoutError' ? 'Tripo did not respond in time.' : 'The preview could not reach the Tripo API.');
    }
    const result = await response.json().catch(() => null);
    if (!response.ok || result?.code !== 0 || !result.data) {
      const code = Number.isSafeInteger(result?.code) ? ', code '+result.code : '';
      const reason = response.status === 401 ? 'Tripo rejected the preview API key.'
        : result?.code === 2010 ? 'Tripo reported insufficient provider credits.'
        : response.status === 403 ? 'Tripo denied access to this request.'
        : response.status === 429 ? 'Tripo is limiting requests.'
        : response.status === 400 || response.status === 422 ? 'Tripo rejected the upload request.'
        : 'Tripo returned an unexpected response.';
      throw providerError(reason+' (HTTP '+response.status+code+')');
    }
    return result.data;
  }
  return {
    async upload(image) {
      const body = new FormData();
      const bytes = Buffer.from(image.data_url.split(',')[1],'base64');
      body.append('file',new Blob([bytes],{type:image.mime}),image.mime==='image/png'?'approved.png':'approved.jpg');
      const {file_token} = await call('files',body);
      if (typeof file_token !== 'string' || !file_token) throw providerError('Tripo did not return an image token.');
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
