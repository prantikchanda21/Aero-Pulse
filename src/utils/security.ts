import type {Coord,Hazard,HazardKind} from '../types/airQuality';
export const kinds:HazardKind[]=['Heavy Traffic','Construction Dust','Open Waste Burning','Industrial Smoke'];
export const sanitize=(s:unknown,max:number)=>typeof s==='string'?s.replace(/<[^>]*>/g,'').replace(/[<>\x00-\x1f\x7f-\x9f]/g,'').trim().slice(0,max):'';
export const coord=(v:unknown):v is Coord=>Array.isArray(v)&&v.length===2&&v.every(x=>typeof x==='number'&&Number.isFinite(x))&&Math.abs(v[0])<=90&&Math.abs(v[1])<=180;
export const numeric=(x:unknown,min:number,max:number):number=>{if(typeof x!=='number'||!Number.isFinite(x))throw Error('Invalid numeric payload');return Math.min(max,Math.max(min,x));};
export function readHazards():Hazard[]{try{const x:unknown=JSON.parse(localStorage.getItem('aero-hazards')||'[]');if(!Array.isArray(x))return [];return x.filter((h):h is Hazard=>h&&typeof h.id==='string'&&typeof h.cityId==='string'&&coord(h.coord)&&kinds.includes(h.kind)&&typeof h.note==='string'&&Number.isFinite(h.created)&&h.created<=Date.now()&&Date.now()-h.created<86400000).slice(0,20).map(h=>({...h,note:sanitize(h.note,140)}));}catch{return [];}}
export function saveHazards(h:Hazard[]){try{localStorage.setItem('aero-hazards',JSON.stringify(h));return true;}catch{return false;}}
export function sessionGet(){try{return sessionStorage.getItem('aero-key')||'';}catch{return '';}}
export function sessionSet(key:string){try{if(key)sessionStorage.setItem('aero-key',key);else sessionStorage.removeItem('aero-key');return true;}catch{return false;}}
