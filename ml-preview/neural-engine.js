import {trainingIssue} from './training-rules.js';
import {ENGINE,HIDDEN,encodeEmbedding,decodeEmbedding,encodeWeight,decodeWeight,normalizeEmbedding,weightShapes,splitExamples} from './neural-format.js';
let runtime, imageBase, soundBase;
const isTensorFlow=value=>typeof value?.setBackend==='function'&&typeof value?.loadLayersModel==='function';
async function tfReady(){
 if(!runtime)runtime=(async()=>{
  const runtimeUrl='/machine-learning/vendor/tf-runtime.mjs';
  const tf=await import(runtimeUrl).catch(()=>{throw Error('Neural engine could not be loaded. Reload the page.');});
  if(!isTensorFlow(tf))throw Error('TensorFlow.js did not initialise. Reload the page and try again.');
  try{await tf.setBackend('webgl');await tf.ready();const test=tf.tidy(()=>tf.tensor1d([1,2]).square().sum());try{await test.data();}finally{test.dispose();}}
  catch{await tf.setBackend('cpu');await tf.ready();}
  return tf;
 })().catch(e=>{runtime=null;throw e;});
 return runtime;
}
async function loadImage(){
 const tf=await tfReady();
 const base=await tf.loadLayersModel('/machine-learning/vendor/image/model.json');
 const layer=base.getLayer('out_relu');
 const pool=tf.layers.globalAveragePooling2d({}).apply(layer.output);
 const network=tf.model({inputs:base.inputs,outputs:pool});network.trainable=false;
 if(network.outputs[0].shape.at(-1)!==1280)throw Error('Unexpected MobileNet embedding shape.');
 return {tf,network,dim:1280,backend:tf.getBackend()};
}
async function loadSound(){
 const tf=await tfReady();
 const base=await tf.loadLayersModel('/machine-learning/vendor/sound/model.json');
 const dense=base.layers.slice(0,-1).reverse().find(layer=>layer.getClassName()==='Dense');
 if(!dense)throw Error('Unexpected Speech Commands model.');
 const network=tf.model({inputs:base.inputs,outputs:dense.output});network.trainable=false;
 const [,frames,bins,channels]=base.inputs[0].shape,dim=network.outputs[0].shape.at(-1);
 if(!Number.isInteger(frames)||!Number.isInteger(bins)||channels!==1||!Number.isInteger(dim)||dim>2048||dim<1)throw Error('Unexpected audio embedding shape.');
 return {tf,network,dim,frames,bins,backend:tf.getBackend()};
}
export function prepareEngine(mode){
 if(mode==='image')return imageBase??=(loadImage().catch(e=>{imageBase=null;throw e;}));
 return soundBase??=(loadSound().catch(e=>{soundBase=null;throw e;}));
}
function canonical(values){const normalized=normalizeEmbedding(Array.from(values));return decodeEmbedding(encodeEmbedding(normalized),normalized.length);}
export async function embedImage(canvas){
 const {tf,network}=await prepareEngine('image');
 const output=tf.tidy(()=>network.predict(tf.browser.fromPixels(canvas).toFloat().div(127.5).sub(1).expandDims(0)));
 try{return canonical(await output.data());}finally{output.dispose();}
}
export async function embedSound(frames){
 const {tf,network,frames:count,bins}=await prepareEngine('sound');
 if(frames.length!==count||frames.some(f=>f.length!==bins))throw Error('Wrong spectrogram shape.');
 const flat=frames.flatMap(f=>Array.from(f));const mean=flat.reduce((s,v)=>s+v,0)/flat.length;
 const std=Math.sqrt(flat.reduce((s,v)=>s+(v-mean)**2,0)/flat.length);
 const normalized=flat.map(v=>(v-mean)/(std+1e-6));
 const output=tf.tidy(()=>network.predict(tf.tensor4d(normalized,[1,count,bins,1])));
 try{return canonical(await output.data());}finally{output.dispose();}
}
function head(tf,dim,n){const model=tf.sequential();model.add(tf.layers.dense({inputShape:[dim],units:HIDDEN,activation:'relu'}));model.add(tf.layers.dense({units:n,activation:'softmax'}));return model;}
const scaled=(v,dim)=>v.map(x=>x*Math.sqrt(dim));
function tensors(tf,rows,dim,n){
 return [tf.tensor2d(rows.map(r=>scaled(r.vector,dim)),[rows.length,dim]),tf.tensor2d(rows.map(r=>Array.from({length:n},(_,i)=>i===r.label?1:0)),[rows.length,n])];
}
export async function trainNeural(mode,classes,options={},onEpoch=()=>{},cancelled=()=>false){
 const {tf,dim}=await prepareEngine(mode);
 return trainHead(tf,dim,mode,classes,options,onEpoch,cancelled);
}
export async function trainHead(tf,dim,mode,classes,options={},onEpoch=()=>{},cancelled=()=>false){
 const n=classes.length;
 const issue=trainingIssue(mode,classes);if(issue)throw Error(issue);
 if(classes.some(c=>c.examples.some(v=>v.length!==dim||!v.every(Number.isFinite))))throw Error('Collect valid samples per class.');
 if(cancelled())throw Error('Training cancelled.');
 const {train,test}=splitExamples(classes,options.validation??.2);
 const [x,y]=tensors(tf,train,dim,n),[vx,vy]=tensors(tf,test,dim,n);
 const network=head(tf,dim,n),optimizer=tf.train.adam(options.learningRate??.001);
 network.compile({optimizer,loss:'categoricalCrossentropy',metrics:['accuracy']});
 const epochs=options.epochs??50;
 const history=[];
 try{
  await network.fit(x,y,{epochs,batchSize:Math.min(options.batchSize??16,train.length),shuffle:true,validationData:[vx,vy],yieldEvery:'batch',callbacks:{onBatchEnd:()=>{if(cancelled())network.stopTraining=true;},onEpochEnd:async(epoch,logs)=>{
   const clamp=v=>Math.max(0,Math.min(1,v));
   const point={epoch:epoch+1,loss:Math.max(0,logs.loss),accuracy:clamp(logs.acc??logs.accuracy),valLoss:Math.max(0,logs.val_loss),valAccuracy:clamp(logs.val_acc??logs.val_accuracy)};
   if(![point.loss,point.accuracy,point.valLoss,point.valAccuracy].every(Number.isFinite))throw Error('Training produced invalid values. Try a lower learning rate.');
   history.push(point);onEpoch(point,epochs);if(cancelled())network.stopTraining=true;await tf.nextFrame();
  }}});
  if(cancelled())throw Error('Training cancelled.');
  const output=network.predict(vx);let scores;try{scores=await output.data();}finally{output.dispose();}
  const confusion=Array.from({length:n},()=>Array(n).fill(0));
  test.forEach((row,i)=>{let best=0;for(let j=1;j<n;j++)if(scores[i*n+j]>scores[i*n+best])best=j;confusion[row.label][best]++;});
  const correct=confusion.reduce((s,r,i)=>s+r[i],0);
  return {network,tf,dim,mode,classes:classes.map(c=>({id:c.id,name:c.name})),history,accuracy:correct/test.length,confusion,validationCount:test.length,dispose(){network.dispose();optimizer.dispose();}};
 }catch(e){network.dispose();optimizer.dispose();throw e;}
 finally{tf.dispose([x,y,vx,vy]);}
}
export async function predictNeural(model,vector){
 if(!model||vector.length!==model.dim)return null;
 const {tf,network,dim}=model;
 const output=tf.tidy(()=>network.predict(tf.tensor2d([scaled(vector,dim)],[1,dim])));
 try{const values=await output.data();const scores=model.classes.map((c,i)=>({...c,score:values[i]})).sort((a,b)=>b.score-a.score);return {scores,uncertain:scores[0].score<.65};}finally{output.dispose();}
}
export async function exportNeural(model){
 const arrays=model.network.getWeights(); // Layer variables remain owned by the network.
 const weights=[];for(const tensor of arrays)weights.push(encodeWeight(await tensor.data()));
 return {engine:ENGINE[model.mode],dim:model.dim,weights,accuracy:model.accuracy,confusion:model.confusion,validationCount:model.validationCount,history:model.history};
}
export async function restoreNeural(mode,classes,saved){
 const {tf,dim}=await prepareEngine(mode);
 return restoreHead(tf,dim,mode,classes,saved);
}
export function restoreHead(tf,dim,mode,classes,saved){
 if(saved.engine!==ENGINE[mode]||saved.dim!==dim||saved.weights.length!==4)throw Error('Incompatible neural engine.');
 const network=head(tf,dim,classes.length);
 const tensors=weightShapes(dim,classes.length).map((shape,i)=>tf.tensor(decodeWeight(saved.weights[i],shape.reduce((a,b)=>a*b)),shape));
 try{network.setWeights(tensors);}catch(e){network.dispose();throw e;}finally{tf.dispose(tensors);}
 return {network,tf,dim,mode,classes:classes.map(c=>({id:c.id,name:c.name})),accuracy:saved.accuracy,confusion:saved.confusion,validationCount:saved.validationCount,history:saved.history,dispose(){network.dispose();}};
}
