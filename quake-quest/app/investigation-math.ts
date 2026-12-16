import {distanceKm as scoreDistance} from './investigation-score.mjs';
export {pointsFor} from './investigation-score.mjs';
import model from './seismic-model.json';
export type Point={lat:number;lon:number};
export type Picks={a?:number;b?:number;p?:number;s?:number};
export const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
export const distanceKm=(a:Point,b:Point)=>scoreDistance(a,b,model.earthDiameterKm);
export function ringKm(p:Picks){if(p.p==null||p.s==null||p.s<=p.p||p.s-p.p>model.maxDelaySeconds)return null;return (p.s-p.p)/(1/model.sVelocityKmS-1/model.pVelocityKmS)}
export function relativeTime(t:number){const n=Math.round(t*10),minutes=Math.floor(n/600);return `${String(minutes).padStart(2,'0')}:${((n-minutes*600)/10).toFixed(1).padStart(4,'0')}`}
export function overlap(p:Picks,arrival:number){if(p.a==null||p.b==null)return null;const lo=Math.min(p.a,p.b),hi=Math.max(p.a,p.b),a=arrival-1,b=arrival+25;return Math.round(100*Math.max(0,Math.min(hi,b)-Math.max(lo,a))/(Math.max(hi,b)-Math.min(lo,a)))}
