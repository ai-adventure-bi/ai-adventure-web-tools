const FRAME=32;
const AUDIO_BANDS=18;
export function imageFeatures(rgba){
  if(rgba.length!==FRAME*FRAME*4)throw new Error('Expected a 32×32 frame.');
  const f=[],gray=new Float32Array(FRAME*FRAME);
  for(let i=0;i<gray.length;i++)gray[i]=(0.299*rgba[i*4]+0.587*rgba[i*4+1]+0.114*rgba[i*4+2])/255;
  // Spatial colour plus colour distributions and local edge direction.
  for(let y=0;y<FRAME;y+=8)for(let x=0;x<FRAME;x+=8){
    const rgb=[0,0,0],hist=new Array(12).fill(0),edges=new Array(8).fill(0);
    for(let dy=0;dy<8;dy++)for(let dx=0;dx<8;dx++){
      const px=x+dx,py=y+dy,i=py*FRAME+px;
      for(let k=0;k<3;k++){const v=rgba[i*4+k]/255;rgb[k]+=v/64;hist[k*4+Math.min(3,Math.floor(v*4))]+=1/64;}
      if(px>0&&px<FRAME-1&&py>0&&py<FRAME-1){
        const gx=gray[i+1]-gray[i-1],gy=gray[i+FRAME]-gray[i-FRAME];
        const bin=Math.floor((Math.atan2(gy,gx)+Math.PI)*8/(2*Math.PI))%8;
        edges[bin]+=Math.hypot(gx,gy);
      }
    }
    const energy=edges.reduce((a,b)=>a+b,0);
    f.push(...rgb,...hist.map(v=>v*.7),...edges.map(v=>v/(energy+.5)));
  }
  return f;
}
export function audioFeatures(spectrum,sampleRate,fftSize,rms=0){
  const bands=[];
  for(let k=0;k<AUDIO_BANDS;k++){
    const low=80*Math.pow(100,k/AUDIO_BANDS),high=80*Math.pow(100,(k+1)/AUDIO_BANDS);
    const start=Math.max(1,Math.ceil(low*fftSize/sampleRate)),end=Math.min(spectrum.length,Math.max(start+1,Math.ceil(high*fftSize/sampleRate)));
    let energy=0;
    for(let i=start;i<end;i++)energy+=Math.pow(spectrum[i]/255,2);
    bands.push(Math.sqrt(energy/Math.max(1,end-start)));
  }
  const max=Math.max(...bands,.08);
  return [...bands.map(v=>v/max),Math.min(1,rms*4)];
}
export function soundWindow(frames){
  if(frames.length<5)return null;
  const mean=frames[0].map((_,i)=>frames.reduce((sum,f)=>sum+f[i],0)/frames.length);
  const peak=mean.map((_,i)=>Math.max(...frames.map(f=>f[i])));
  const variability=mean.map((m,i)=>Math.sqrt(frames.reduce((sum,f)=>sum+(f[i]-m)**2,0)/frames.length));
  return [...mean,...peak,...variability];
}
const distance=(a,b)=>a.reduce((sum,v,i)=>sum+(v-b[i])**2,0)/a.length;
function nearest(examples,features,skip=-1){
  const values=examples.map((e,i)=>i===skip?Infinity:distance(e,features)).sort((a,b)=>a-b).slice(0,3);
  return values.reduce((a,b)=>a+b,0)/values.length;
}
export function train(classes){
  if(classes.length<2||classes.some(c=>c.examples.length<5))throw new Error('Collect five examples per class.');
  const dimensions=classes[0].examples[0].length;
  if(!dimensions||classes.some(c=>c.examples.some(e=>e.length!==dimensions||!e.every(Number.isFinite))))throw new Error('Invalid examples.');
  const model=classes.map(c=>({id:c.id,name:c.name,examples:c.examples.map(e=>e.slice())}));
  let correct=0,total=0;const within=[];
  for(const c of model)for(let i=0;i<c.examples.length;i++){
    const scores=model.map(other=>({id:other.id,d:nearest(other.examples,c.examples[i],other===c?i:-1)})).sort((a,b)=>a.d-b.d);
    if(scores[0].id===c.id)correct++;
    total++;within.push(nearest(c.examples,c.examples[i],i));
  }
  within.sort((a,b)=>a-b);
  return {classes:model,dimensions,accuracy:correct/total,threshold:Math.max(.008,within[Math.floor(.95*(within.length-1))]*3)};
}
export function predict(model,features){
  if(!model?.classes?.length||features.length!==model.dimensions)return null;
  const ranked=model.classes.map(c=>({id:c.id,name:c.name,distance:nearest(c.examples,features)})).sort((a,b)=>a.distance-b.distance);
  const best=ranked[0].distance;
  const temperature=Math.max(.001,model.threshold*.3,best*.35);
  const weights=ranked.map(c=>Math.exp(-(c.distance-best)/temperature));
  const total=weights.reduce((a,b)=>a+b,0);
  const scores=ranked.map((c,i)=>({...c,score:weights[i]/total}));
  return {scores,uncertain:best>model.threshold||scores[0].score<.6};
}
