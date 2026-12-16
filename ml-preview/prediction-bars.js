// Keep visual order independent of rank; retain the nodes so CSS transitions can animate.
export function renderPredictionBars(container,classes,scores){
 const document=container.ownerDocument;
 const rows=Array.from(container.children);
 if(rows.length!==classes.length||classes.some((c,i)=>rows[i].dataset.classId!==c.id)){
  container.replaceChildren(...classes.map(c=>{
   const row=document.createElement('div');row.className='score';row.dataset.classId=c.id;
   const label=document.createElement('label'),name=document.createElement('span'),score=document.createElement('span');
   name.textContent=c.name;score.textContent='0%';label.append(name,score);
   const bar=document.createElement('div'),fill=document.createElement('span');bar.className='bar';fill.style.width='0%';bar.append(fill);row.append(label,bar);return row;
  }));
 }
 const byId=new Map(scores.map(c=>[c.id,c.score]));
 classes.forEach((c,i)=>{
  const row=container.children[i],value=Math.max(0,Math.min(1,byId.get(c.id)||0))*100;
  row.children[0].children[1].textContent=Math.round(value)+'%';
  row.children[1].children[0].style.width=value+'%';
 });
}
