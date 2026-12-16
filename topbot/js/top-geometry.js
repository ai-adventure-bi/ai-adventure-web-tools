import * as THREE from '../vendor/three.module.js';
import {mergeGeometries} from '../vendor/BufferGeometryUtils.js';
import {buildThemeGeometry} from './themes.js';
import {classicHandles,experimentalOutline,experimentalLift,classicHandleRadius,balanceExperimental} from './experimental.js';

function radialStyle(style,a,lobes,depth,twist,zNorm,secondary=0){

  if(style==='smooth'||lobes===0||depth===0)return 0;

  const phase=a*lobes + twist*.16*zNorm;

  if(style==='wavy')return depth*Math.sin(phase);

  if(style==='scalloped')return -depth*(.5+.5*Math.cos(phase));

  if(style==='spiky')return depth*(.72*Math.pow(.5+.5*Math.cos(phase),2)-.22);

  if(style==='petal')return depth*(.72*Math.cos(phase)+.28*Math.cos(phase*2));

  if(style==='crystal')return depth*(2/Math.PI*Math.asin(Math.sin(phase)));

  if(style==='enchanted')return depth*(.62*Math.sin(phase)+.25*Math.sin(a*Math.max(2,secondary)+twist)+.13*Math.sin(a*3-1));

  return depth*(.58*Math.sin(phase)+.27*Math.sin(a*(lobes+2)-1.7)+.15*Math.sin(a*3+twist));

}

function topRimWave(p,a,t){if(p.rimStyle==='smooth')return 0;const inner=Math.max(0,(t-.5)*2),spiral=p.armSpiral*inner*(p.armReach/10),phase=a*Math.max(1,p.lobes)+p.twist*.16*t+spiral;if(p.rimPattern==='radial'||!p.rimSweep)return radialStyle(p.rimStyle,a+spiral/Math.max(1,p.lobes),p.lobes,p.waveDepth,p.twist,t,p.secondaryLobes);const s=p.rimSweep/10,d=p.waveDepth;let v;if(p.rimPattern==='turbine')v=.62*Math.sin(phase)+.38*s*Math.sin(phase*2-Math.PI/2);else if(p.rimPattern==='hooked'){const c=Math.max(0,Math.cos(phase));v=Math.pow(c,4)-.22+s*.72*Math.sin(phase)*c*c;}else if(p.rimPattern==='comet'){const u=((phase/(Math.PI*2))%1+1)%1;v=(1-2*u)*s+.22*Math.sin(phase);}else{v=.55*Math.sin(phase)+.45*s*Math.sin(phase*2+.7);}return .55*d*v+.45*radialStyle(p.rimStyle,a+spiral/Math.max(1,p.lobes),p.lobes,p.waveDepth,p.twist,t,p.secondaryLobes);}

function bodyCrownFeature(p,a,t){if(p.bodyCrownStyle==='none'||t<.58)return {radial:0,lift:0};const band=Math.exp(-Math.pow((t-.78)/.115,2)),phase=a*p.bodyCrownLobes+p.bodyCrownTwist*t*.2;let jewel=0;if(p.bodyCrownStyle==='jewelled')jewel=Math.pow(Math.max(0,Math.cos(phase)),8);if(p.bodyCrownStyle==='tiara')jewel=.25+.75*Math.pow(Math.max(0,Math.cos(phase)),5);if(p.bodyCrownStyle==='petals')jewel=.5+.5*Math.sin(phase);if(p.bodyCrownStyle==='crystal')jewel=Math.abs(2/Math.PI*Math.asin(Math.sin(phase)));if(p.bodyCrownStyle==='runes')jewel=.35+.65*Math.pow(Math.abs(Math.sin(phase*1.5)),6);return {radial:p.bodyCrownSize*.32*band*jewel,lift:p.bodyCrownHeight*band*jewel};}

function themedBodyFeature(p,a,t){if(p.bodyTheme==='none'||!p.themeAmount)return {radial:0,lift:0};const seed=p.designSeed*.0174533,amount=Math.min(1.15,p.themeAmount*.115),upper=Math.pow(Math.max(0,Math.sin(Math.PI*t)),2);let radial=0,lift=0;if(p.bodyTheme==='coral'){/* Coral is built as clean attached ornament below; keep the core calm. */}else if(p.bodyTheme==='bubbles'){const phase=a*(5+Math.round(p.themeSize*.45))+seed+t*8;radial=amount*.48*Math.pow(Math.max(0,Math.cos(phase)),6)*upper;}else if(p.bodyTheme==='scales'){radial=amount*.34*Math.sin(a*(6+Math.round(p.themeSize*.45))+t*9+seed)*upper;}else if(p.bodyTheme==='armour'){radial=amount*.3*(2/Math.PI*Math.asin(Math.sin(a*(4+Math.round(p.themeSize*.35))+t*3+seed)))*upper;}else if(p.bodyTheme==='craters'){const phase=a*(5+Math.round(p.themeSize*.4))+seed+t*7;radial=-amount*.42*Math.pow(Math.max(0,Math.cos(phase)),8)*upper;}else{const caps=Math.pow(Math.max(0,Math.cos(a*(4+Math.round(p.themeSize*.35))+seed)),6)*Math.exp(-Math.pow((t-.74)/.18,2));radial=amount*.42*caps;lift=amount*.28*caps;}return {radial,lift};}

function hubRadius(p,a,t){
 const r=p.stemDiameter/2,u=Math.max(0,Math.min(1,t)),envelope=Math.sin(Math.PI*u)**2;
 // Broad sinusoidal lobes with a smooth join at both ends. Thin hubs get less relief.
 const depth=Math.min(p.hubDepth,2.8,p.hubHeight*.38),lobes=Math.max(3,Math.min(8,p.hubLobes));
 const phase=a*lobes+(1-u)*(1.2+p.hubTwist*.12);
 const wave=.5+.5*Math.cos(phase),second=.5+.5*Math.sin(phase+Math.sin(Math.PI*u)*.7);
 const ornament=p.hubStyle==='smooth'?.28:p.hubStyle==='halo'?.8:p.hubStyle==='petal'?.45+.45*wave:p.hubStyle==='gear'?.5+.35*wave:p.hubStyle==='crystal'?.42+.38*second:.4+.45*second;
 return r+depth*envelope*ornament;
}

function handleRadius(style,t,p,a){const r=p.stemDiameter/2,flare=p.handleFlare*.09,c=p.complexity/100;let base=r;if(style==='straight')base=r*(1-.08*t);if(style==='flared')base=r*(.8+.45*t*t+flare*t);if(style==='mushroom')base=r*(.78+(.8+flare)*Math.pow(Math.sin(Math.PI*t/2),5));if(style==='twisted')base=r*(.86+.18*Math.sin(a*3+p.handleTwist*t));if(style==='crown')base=r*(.8+.38*t*t);if(style==='spire')base=r*(1.02-.42*t+.34*Math.sin(Math.PI*t));if(style==='chalice')base=r*(.74+.62*Math.pow(Math.abs(2*t-1),1.7)+flare*t);if(style==='vine')base=r*(.78+.14*Math.sin(a*3+p.handleTwist*t*1.4)+.18*Math.sin(Math.PI*t));if(style==='winged')base=r*(.76+.18*Math.sin(Math.PI*t));const fins=p.handleFins?Math.pow(Math.max(0,Math.cos(a*p.handleFins+p.handleTwist*t*.35)),7)*p.handleFlare*.17*Math.sin(Math.PI*t):0;let pommel=0;if(t>.72&&p.topperStyle==='none'){const u=(t-.72)/.28;if(p.pommelStyle==='orb')pommel=r*.65*Math.sin(Math.PI*u);if(p.pommelStyle==='crystal')pommel=r*.62*(1-Math.abs(2*u-1));if(p.pommelStyle==='flame')pommel=r*.5*Math.sin(Math.PI*u)*(1-u*.55);if(p.pommelStyle==='crown')pommel=r*.5*Math.pow(Math.max(0,Math.cos(a*Math.max(4,p.handleFins))),6)*u;}if(classicHandles.includes(style)){base=classicHandleRadius(style,t,r,a);pommel=0;}const fancy=Math.max(r*.45,base+fins+pommel);return r+(fancy-r)*c;}

function handleCharacterRadius(p,t,a,base){if(p.topperStyle==='none'||p.topperStyle==='dolphinTail')return base;const strength=Math.min(p.topperRelief,5)*.16,wide=Math.min(p.topperWidth,p.stemDiameter*2.1),phase=a*Math.max(2,p.topperFeatures)+p.topperTwist*t*.16,band=(centre,width)=>Math.exp(-Math.pow((t-centre)/width,2));let add=0;if(p.topperStyle==='tentacle')add=strength*(.45+.55*Math.sin(phase))*Math.sin(Math.PI*t);else if(p.topperStyle==='trident')add=wide*.12*Math.pow(Math.max(0,Math.cos(a*3)),3)*band(.72,.2);else if(p.topperStyle==='coral')add=strength*(.4+.6*Math.pow(Math.max(0,Math.cos(phase)),3))*band(.58,.28);else if(p.topperStyle==='skull')add=wide*.1*band(.62,.2);else if(p.topperStyle==='cyclops')add=wide*.1*band(.6,.2);else if(p.topperStyle==='mushroom')add=wide*.16*band(.74,.14);else if(p.topperStyle==='robot')add=wide*.09*band(.58,.26);else if(p.topperStyle==='ghost')add=wide*.09*band(.58,.27);else add=wide*.1*band(.62,.24);return Math.max(p.stemDiameter*.38,Math.min(base+add,p.stemDiameter*.5+wide*.28));}



function transformed(geometry,position,rotation={x:0,y:0,z:0},scale={x:1,y:1,z:1}){geometry.scale(scale.x,scale.y,scale.z);geometry.rotateX(rotation.x);geometry.rotateY(rotation.y);geometry.rotateZ(rotation.z);geometry.translate(position.x,position.y,position.z);return geometry;}

function dolphinTailGeometry(width,depth){const s=width/20,shape=new THREE.Shape();shape.moveTo(0,-3*s);shape.bezierCurveTo(-1.8*s,-1.2*s,-4.6*s,.5*s,-9.4*s,2.7*s);shape.bezierCurveTo(-10.8*s,3.4*s,-10.8*s,5.7*s,-9.8*s,7.2*s);shape.bezierCurveTo(-6.2*s,6.7*s,-2.8*s,5.6*s,0,3.1*s);shape.bezierCurveTo(2.8*s,5.6*s,6.2*s,6.7*s,9.8*s,7.2*s);shape.bezierCurveTo(10.8*s,5.7*s,10.8*s,3.4*s,9.4*s,2.7*s);shape.bezierCurveTo(4.6*s,.5*s,1.8*s,-1.2*s,0,-3*s);shape.closePath();const g=new THREE.ExtrudeGeometry(shape,{depth,steps:1,bevelEnabled:true,bevelThickness:.65,bevelSize:.65,bevelSegments:3,curveSegments:18});g.center();return g;}

function figurativeDetails(p,bodyTop,handleBase){const parts=[],c=p.complexity/100,detail=p.themeAmount*c;if(p.bodyTheme==='coral'&&detail>.25){const count=Math.max(5,Math.min(10,Math.round(4+p.themeSize*.55))),R=p.bodyDiameter/2,seed=p.designSeed*.011,branchR=Math.min(2.1,1.05+detail*.11),shoulderY=bodyTop*.68;/* A continuous ornamental reef band anchors every branch visibly to the outer shoulder. */const band=new THREE.TorusGeometry(R*.86,Math.max(.7,branchR*.48),10,96);parts.push(transformed(band,{x:0,y:shoulderY,z:0},{x:Math.PI/2,y:0,z:0}));for(let i=0;i<count;i++){const a=i/count*Math.PI*2,variation=.88+.12*Math.sin(seed+i*2.17),length=Math.min(6,2.8+p.themeSize*.28)*variation,rad=R*.84;const branch=new THREE.CapsuleGeometry(branchR,length,5,12),x=Math.cos(a)*rad,z=Math.sin(a)*rad;parts.push(transformed(branch,{x,y:shoulderY+length*.34,z},{x:Math.sin(a)*.18,y:0,z:-Math.cos(a)*.18}));/* paired buds give a recognisable branching-coral silhouette without fragile needles */const budR=branchR*1.05,budY=shoulderY+length*.72;for(const side of [-1,1]){const bud=new THREE.SphereGeometry(budR,14,10),ba=a+side*.18,budRad=R*.88;parts.push(transformed(bud,{x:Math.cos(ba)*budRad,y:budY,z:Math.sin(ba)*budRad},{},{x:1,y:.82,z:1}));}}}

if(p.topperStyle==='dolphinTail'){const width=Math.max(15,Math.min(p.topperWidth,22))*Math.max(.72,c),depth=Math.max(2.8,p.stemDiameter*.38),share=Math.min(.72,Math.max(.45,p.topperHeight/42)),zone=p.stemHeight*share,top=handleBase+p.stemHeight,tail=dolphinTailGeometry(width,depth);tail.computeBoundingBox();const low=tail.boundingBox.min.y,high=tail.boundingBox.max.y;tail.translate(0,-low,0);tail.scale(1,(zone+3)/(high-low),1);tail.translate(0,top-zone-3,0);parts.push(tail);}


return parts;}

function verticalWave(p,a,t){if(!p.rimLift||p.lobes===0)return 0;const middle=Math.pow(Math.sin(Math.PI*t),4);const phase=a*p.lobes+p.twist*.16*t;if(p.rimStyle==='spiky'||p.rimStyle==='crystal')return p.rimLift*Math.pow(Math.max(0,Math.cos(phase)),3)*middle;return p.rimLift*Math.sin(phase)*middle;}

function holeDimple(a,p){

  if(!p.holes)return 0; let best=0;

  for(let h=0;h<p.holes;h++){const ha=h/p.holes*Math.PI*2+.25;let d=Math.abs(Math.atan2(Math.sin(a-ha),Math.cos(a-ha)));const width=.035+p.holeSize/(p.bodyDiameter*1.7);best=Math.max(best,Math.exp(-(d*d)/(2*width*width)));}

  return best*p.holeSize*.44;

}

function topperRadius(p,t,a){const W=p.topperWidth/2,f=p.topperFeatures,phase=a*f+p.topperTwist*t*.25,rel=p.topperRelief;let r;if(p.topperStyle==='mushroom'){r=t<.48?W*.32:W*Math.pow(Math.max(0,Math.sin((t-.45)/.55*Math.PI)),.42);if(t>.92)r*=Math.max(0,(1-t)/.08);}else if(p.topperStyle==='robot'){r=W*(t<.14?.55:t<.72?1:t<.88?.74:Math.max(0,(1-t)/.12)*.74);r+=rel*.22*Math.pow(Math.abs(Math.cos(phase)),10);}else if(p.topperStyle==='ghost'){r=W*(.72+.18*Math.sin(Math.PI*t))*(1-Math.pow(t,7));if(t<.2)r+=rel*.35*Math.sin(phase);}else if(p.topperStyle==='crystal'){r=W*(t<.68?.58+.42*t/.68:Math.max(0,(1-t)/.32));r+=rel*.28*Math.abs(2/Math.PI*Math.asin(Math.sin(phase)));}else if(p.topperStyle==='skull'){const cranium=.36+.72*Math.exp(-Math.pow((t-.68)/.27,2)),jaw=t<.42?.24*(1-t/.42):0;r=W*(cranium+jaw)*(1-Math.pow(t,9));if(t<.34)r+=rel*.26*Math.pow(Math.max(0,Math.cos(phase)),8);if(t>.38&&t<.7)r-=rel*.18*Math.pow(Math.max(0,Math.cos(phase)),6);}else{r=W*Math.pow(Math.max(0,Math.sin(Math.PI*t)),.43);r-=rel*.16*Math.pow(Math.max(0,Math.cos(phase)),8)*Math.sin(Math.PI*t);}return Math.max(0,r);}

function integratedTotemRadius(p,t,a,joinRadius){let raw=topperRadius(p,t,a);const phase=a*Math.max(3,p.topperFeatures)+p.topperTwist*t*.28,envelope=Math.sin(Math.PI*t);if(p.topperStyle==='trident')raw*=.82+.34*Math.pow(Math.max(0,Math.cos(a*3)),4);if(p.topperStyle==='coral')raw*=.86+.24*Math.pow(Math.max(0,Math.cos(phase)),4);if(p.topperStyle==='tentacle')raw*=.9+.16*Math.sin(phase);if(p.topperStyle==='cyclops')raw*=.9+.12*Math.cos(a*2)*envelope;if(t>.92)raw*=Math.max(0,(1-t)/.08);const u=Math.min(1,t/.18),blend=u*u*(3-2*u);return Math.max(0,joinRadius*(1-blend)+raw*blend);}

export function effectiveParams(p){const c=p.complexity/100,q={...p};if(p.toyType==='top'){q.alienAmount=(p.alienAmount??50)*c;for(const k of ['waveDepth','rimLift','rimSweep','armSpiral','bodyCrownSize','bodyCrownHeight','bodyCrownTwist','hubHeight','hubDepth','hubTwist','handleTwist','handleFlare','topperTwist','topperRelief','themeAmount','themeSize'])q[k]=p[k]*c;q.waveDepth=Math.min(q.waveDepth,Math.max(2.5,p.bodyDiameter*.1));q.rimLift=Math.min(q.rimLift,5.5);q.bodyCrownHeight=Math.min(q.bodyCrownHeight,4.2);q.armReach=Math.min(p.armReach*c,9);q.handleFins=Math.min(7,Math.round(p.handleFins*c));q.holes=Math.round(p.holes*c);if(q.topperStyle!=='none'){q.stemDiameter=Math.max(q.stemDiameter,9);q.pommelStyle='simple';q.handleFins=Math.min(q.handleFins,3);}if(c===0){q.rimStyle='smooth';q.rimPattern='radial';q.bodyCrownStyle='none';q.bodyTheme='none';q.handleStyle='straight';q.pommelStyle='simple';q.hubStyle='smooth';q.topperStyle='none';}}return q;}

export function buildGeometry(p, preview = false){
  if(p.theme!=='atlantis')return buildThemeGeometry(p, preview);

  const seg=192, rings=[]; const R=p.bodyDiameter/2, bodyBottom=0, bodyTop=p.bodyHeight;

  rings.push({y:-p.tipLength,r:0,kind:'circle'});rings.push({y:-p.tipLength+.7,r:Math.max(.35,p.stemDiameter*.12),kind:'circle'});rings.push({y:0,r:p.stemDiameter*.43,kind:'circle'});

  const bodyRings=p.experimentalEnabled?48:22;

  for(let j=0;j<=bodyRings;j++){const t=j/bodyRings;const bulge=Math.pow(Math.sin(Math.PI*t),.58);const base=p.stemDiameter*.43+(R-p.stemDiameter*.43)*bulge;rings.push({y:bodyBottom+t*p.bodyHeight,r:base,kind:'body',t});}

  const hubRings=12;if(p.hubHeight>0)for(let j=1;j<=hubRings;j++){const t=j/hubRings;rings.push({y:bodyTop+t*p.hubHeight,r:p.stemDiameter/2,kind:'hub',t});}

  const handleBase=bodyTop+p.hubHeight,hasTotem=p.topperStyle!=='none',isTail=p.topperStyle==='dolphinTail',ornamentShare=hasTotem?Math.min(.72,Math.max(.45,p.topperHeight/42)):0,gripShare=hasTotem?1-ornamentShare:1,gripHeight=p.stemHeight*gripShare,handleRings=hasTotem?16:28;for(let j=1;j<=handleRings;j++){const t=j/handleRings;rings.push({y:handleBase+t*gripHeight,r:p.stemDiameter/2,kind:'handle',t});}const gripTop=handleBase+gripHeight;if(hasTotem&&!isTail){const totemRings=30;for(let j=1;j<=totemRings;j++){const t=j/totemRings;rings.push({y:gripTop+t*(p.stemHeight-gripHeight),r:p.stemDiameter/2,kind:'totem',t});}}else{rings.push({y:gripTop,r:p.stemDiameter*.28,kind:'circle'});rings.push({y:gripTop,r:0,kind:'circle'});}

  const pos=[],uv=[],idx=[];

  for(let j=0;j<rings.length;j++){const q=rings[j];for(let i=0;i<seg;i++){const a=i/seg*Math.PI*2;let rad=q.r,y=q.y;if(q.kind==='body'){rad=p.stemDiameter*.43+(rad-p.stemDiameter*.43)*experimentalOutline(p,a);const baseEnvelope=Math.pow(Math.sin(Math.PI*q.t),1.35),upperReach=q.t>.5?(p.armReach/10)*Math.pow(Math.sin(Math.PI*q.t),.72):0,envelope=Math.max(baseEnvelope,upperReach);rad+=topRimWave(p,a,q.t)*envelope;const crown=bodyCrownFeature(p,a,q.t),theme=themedBodyFeature(p,a,q.t);rad+=crown.radial+theme.radial;y+=crown.lift+theme.lift;rad-=holeDimple(a,p)*Math.pow(Math.sin(Math.PI*q.t),5);rad=Math.max(p.stemDiameter*.48,rad);y+=verticalWave(p,a,q.t)+experimentalLift(p,a,q.t);}else if(q.kind==='hub'){rad=hubRadius(p,a,q.t);}else if(q.kind==='totem'){rad=integratedTotemRadius(p,q.t,a,p.stemDiameter/2);}else if(q.kind==='handle'){rad=handleRadius(p.handleStyle,q.t,p,a);if(p.handleStyle==='twisted'){const ang=a+p.handleTwist*q.t*.18;pos.push(Math.cos(ang)*rad,y,Math.sin(ang)*rad);uv.push(i/seg,j/(rings.length-1));continue;}}pos.push(Math.cos(a)*rad,y,Math.sin(a)*rad);uv.push(i/seg,j/(rings.length-1));}}

  for(let j=0;j<rings.length-1;j++)for(let i=0;i<seg;i++){const n=(i+1)%seg,a=j*seg+i,b=j*seg+n,c=(j+1)*seg+n,d=(j+1)*seg+i;idx.push(a,d,b,b,d,c);}

  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();const details=figurativeDetails(p,bodyTop,handleBase);if(!details.length)return balanceExperimental(g,p);/* Three's built-in primitives do not all use the same indexing format. Normalising them prevents intermittent merge failures. */const compatible=[g,...details].map(part=>part.index?part.toNonIndexed():part);const merged=mergeGeometries(compatible,false);if(!merged){console.warn('TopBot could not combine decorative geometry; using the safe core.');return g;}merged.computeVertexNormals();return balanceExperimental(merged,p);

}
