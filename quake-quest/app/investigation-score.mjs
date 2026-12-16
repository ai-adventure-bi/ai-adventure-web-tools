export function distanceKm(a,b,earthDiameterKm=12742){
 const r=Math.PI/180;
 const h=Math.sin((a.lat-b.lat)*r/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin((a.lon-b.lon)*r/2)**2;
 return earthDiameterKm*Math.asin(Math.sqrt(Math.max(0,Math.min(1,h))));
}

export function pointsFor(error){
 return Math.max(0,Math.round(1000*Math.exp(-Math.max(0,error)/60)));
}
