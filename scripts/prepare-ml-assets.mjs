import * as tf from '@tensorflow/tfjs';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
const root=new URL('../_site/machine-learning/vendor/',import.meta.url);
const assets={
 image:'https://storage.googleapis.com/teachable-machine-models/mobilenet_v2_weights_tf_dim_ordering_tf_kernels_1.00_224_no_top/model.json',
 sound:'https://storage.googleapis.com/tfjs-models/tfjs/speech-commands/v0.5/browser_fft/18w/model.json'
};
async function download(url){
 const response=await fetch(url,{signal:AbortSignal.timeout(90000)});
 if(!response.ok)throw Error('ML asset download failed: '+response.status+' '+url);
 const data=new Uint8Array(await response.arrayBuffer());
 if(!data.length||data.length>60*1024*1024)throw Error('Unexpected ML asset size.');
 return data;
}
async function smokeCheckpoint(name,model,target){
 const buffers=[],specs=[];
 for(const group of model.weightsManifest){specs.push(...group.weights);for(const path of group.paths)buffers.push(await readFile(new URL(path,target)));}
 const bytes=Buffer.concat(buffers);
 const loaded=await tf.loadLayersModel(tf.io.fromMemory({modelTopology:model.modelTopology,weightSpecs:specs,weightData:bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length)}));
 let probe;
 if(name==='image'){
  const layer=loaded.getLayer('out_relu');probe=tf.model({inputs:loaded.inputs,outputs:tf.layers.globalAveragePooling2d({}).apply(layer.output)});
  if(probe.outputs[0].shape.at(-1)!==1280)throw Error('Unexpected MobileNet output.');
 }else{
  const layer=loaded.layers.slice(0,-1).reverse().find(l=>l.getClassName()==='Dense');
  if(!layer||loaded.inputs[0].shape.length!==4||loaded.inputs[0].shape.at(-1)!==1)throw Error('Unexpected Speech Commands checkpoint.');
  probe=tf.model({inputs:loaded.inputs,outputs:layer.output});
 }
 const prediction=tf.tidy(()=>probe.predict(tf.zeros([1,...loaded.inputs[0].shape.slice(1)])));
 try{const values=await prediction.data();if(!values.every(Number.isFinite))throw Error('Pretrained checkpoint returned invalid values.');}
 finally{prediction.dispose();probe.dispose();}
 console.log('Verified pretrained '+name+' checkpoint inference.');
}
export async function prepareMlAssets(){
 await mkdir(root,{recursive:true});
 const script=await readFile(new URL('../node_modules/@tensorflow/tfjs/dist/tf.fesm.min.js',import.meta.url));
 if(script.length<100000)throw Error('TensorFlow.js runtime is incomplete.');
 await writeFile(new URL('tf-runtime.mjs',root),script);
 for(const [name,url] of Object.entries(assets)){
  const target=new URL(name+'/',root);await mkdir(target,{recursive:true});
  const manifest=await download(url);const model=JSON.parse(new TextDecoder().decode(manifest));
  if(!model.modelTopology||!Array.isArray(model.weightsManifest))throw Error('Invalid pretrained model manifest: '+name);
  for(const path of new Set(model.weightsManifest.flatMap(w=>w.paths))){
   if(typeof path!=='string'||!/^[-a-zA-Z0-9_.]+$/.test(path)||path==='.'||path==='..')throw Error('Invalid weight shard path.');
   await writeFile(new URL(path,target),await download(new URL(path,url)));
  }
  await writeFile(new URL('model.json',target),manifest);
  await smokeCheckpoint(name,model,target);
 }
 console.log('Prepared TensorFlow.js and two pretrained model checkpoints.');
}
