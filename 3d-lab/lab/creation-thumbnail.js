import {Vector3} from '../vendor/three.module.js';

// Draw a small, fixed isometric preview using sampled mesh triangles.
export function meshThumbnail(meshes){
 const triangles=[];
 let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
 const vertex=new Vector3();
 for(const mesh of meshes.filter(item=>item.visible)){
  mesh.updateMatrixWorld(true);
  const positions=mesh.geometry.getAttribute('position');
  const index=mesh.geometry.index;
  const count=Math.floor((index?.count??positions.count)/3);
  const step=Math.max(1,Math.ceil(count/Math.max(16,Math.floor(1600/meshes.length))));
  const color='#'+mesh.material.color.getHexString();
  for(let i=0;i<count;i+=step){
   const points=[];
   for(let corner=0;corner<3;corner++){
    const n=i*3+corner;
    vertex.fromBufferAttribute(positions,index?index.getX(n):n).applyMatrix4(mesh.matrixWorld);
    const x=(vertex.x-vertex.z)*.7071,y=(vertex.x+vertex.z)*.33-vertex.y*.884;
    const z=(vertex.x+vertex.z)*.625+vertex.y*.466;
    points.push([x,y,z]);
   }
   if(!points.every(point=>point.every(Number.isFinite)))continue;
   for(const [x,y] of points){minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
   triangles.push({points,color,depth:points.reduce((sum,p)=>sum+p[2],0)});
  }
 }
 const scale=Math.min(172/Math.max(maxX-minX,.01),108/Math.max(maxY-minY,.01));
 const shape=triangles.sort((a,b)=>a.depth-b.depth).map(({points,color})=>{
  const coords=points.map(([x,y])=>[(100+(x-(minX+maxX)/2)*scale).toFixed(1),(68+(y-(minY+maxY)/2)*scale).toFixed(1)].join(',')).join(' ');
  return '<polygon points="'+coords+'" fill="'+color+'" stroke="#17231d" stroke-opacity=".35" stroke-width=".4"/>';
 }).join('');
 return '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="136" viewBox="0 0 200 136"><rect width="200" height="136" fill="#eef1e5"/>'+shape+'</svg>';
}
