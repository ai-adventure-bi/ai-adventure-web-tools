export const ENGINE={image:'mobilenet-v2-1.0-224-gap-v1',sound:'speech-commands-18w-fft-v1'};
export const MAX_EXAMPLES=60;
export const HIDDEN=64;
const base64=bytes=>{let out='';for(let i=0;i<bytes.length;i+=8192)out+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(out);};
const bytes=value=>Uint8Array.from(atob(value),ch=>ch.charCodeAt(0));
export function normalizeEmbedding(values){
 const norm=Math.sqrt(values.reduce((a,b)=>a+b*b,0));
 if(!Number.isFinite(norm))throw Error('Invalid neural features.');
 return Array.from(values,v=>norm>0?v/norm:0);
}
export function encodeEmbedding(vector){
 const raw=new Uint8Array(vector.length*2),view=new DataView(raw.buffer);
 vector.forEach((v,i)=>view.setInt16(i*2,Math.round(Math.max(-1,Math.min(1,v))*32767),true));
 return base64(raw);
}
export function decodeEmbedding(value,dim){
 const raw=bytes(value);if(raw.length!==dim*2||base64(raw)!==value)throw Error('Invalid neural features.');
 const view=new DataView(raw.buffer);return Array.from({length:dim},(_,i)=>view.getInt16(i*2,true)/32767);
}
export function encodeWeight(values){
 const raw=new Uint8Array(values.length*4),view=new DataView(raw.buffer);values.forEach((v,i)=>view.setFloat32(i*4,v,true));return base64(raw);
}
export function decodeWeight(value,count){
 const raw=bytes(value);if(raw.length!==count*4||base64(raw)!==value)throw Error('Invalid model weights.');
 const view=new DataView(raw.buffer),out=Float32Array.from({length:count},(_,i)=>view.getFloat32(i*4,true));
 if(!out.every(Number.isFinite))throw Error('Invalid model weights.');return out;
}
export function weightShapes(dim,n){return [[dim,HIDDEN],[HIDDEN],[HIDDEN,n],[n]];}
export function splitExamples(classes,validation=.2,random=Math.random){
 const train=[],test=[];
 classes.forEach((c,label)=>{
  const indices=Array.from(c.examples.keys());
  for(let i=indices.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[indices[i],indices[j]]=[indices[j],indices[i]];}
  const hold=Math.max(1,Math.min(indices.length-2,Math.round(indices.length*validation)));
  indices.forEach((index,i)=>(i<hold?test:train).push({label,vector:c.examples[index]}));
 });return {train,test};
}
