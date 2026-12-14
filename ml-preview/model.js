export function imageFeatures(rgba){
  if(rgba.length!==16*16*4)throw new Error('Expected a 16×16 frame.');
  const features=[];
  for(let y=0;y<16;y+=4)for(let x=0;x<16;x+=4){
    const rgb=[0,0,0];
    for(let dy=0;dy<4;dy++)for(let dx=0;dx<4;dx++){
      const i=((y+dy)*16+x+dx)*4;
      for(let k=0;k<3;k++)rgb[k]+=rgba[i+k]/(255*16);
    }
    features.push(...rgb);
  }
  return features;
}
export function audioFeatures(spectrum,sampleRate,fftSize){
  const features=[];
  for(const [low,high] of [[80,160],[160,320],[320,640],[640,1280],[1280,2560],[2560,5120],[5120,8000]]){
    const start=Math.max(1,Math.ceil(low*fftSize/sampleRate));
    const end=Math.min(spectrum.length,Math.ceil(high*fftSize/sampleRate));
    let sum=0;
    for(let i=start;i<end;i++)sum+=spectrum[i]/255;
    features.push(sum/Math.max(1,end-start));
  }
  return features;
}
export function train(classes){
  if(classes.length<2||classes.some(c=>c.examples.length<5))throw new Error('Collect five examples per class.');
  const dimensions=classes[0].examples[0].length;
  if(!dimensions||classes.some(c=>c.examples.some(e=>e.length!==dimensions||!e.every(Number.isFinite))))throw new Error('Invalid examples.');
  return classes.map(c=>({id:c.id,name:c.name,mean:Array.from({length:dimensions},(_,i)=>c.examples.reduce((sum,e)=>sum+e[i],0)/c.examples.length)}));
}
export function predict(model,features){
  if(!model.length||features.length!==model[0].mean.length)return [];
  const scores=model.map(c=>({id:c.id,name:c.name,score:1/(0.02+c.mean.reduce((sum,v,i)=>sum+(v-features[i])**2,0)/features.length)}));
  const total=scores.reduce((sum,c)=>sum+c.score,0);
  return scores.map(c=>({...c,score:c.score/total})).sort((a,b)=>b.score-a.score);
}
