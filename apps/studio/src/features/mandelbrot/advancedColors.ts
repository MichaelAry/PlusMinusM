// Presentation only: all escape counts, smooth values, distance estimates,
// trap distances and periods arrive from PlusMinus. No orbit math here.
export const modes=["discrete","smooth","distance","trap","period","relief"] as const;
export type ColorMode=typeof modes[number];
export const modeLabels:Record<ColorMode,string>={discrete:"Discrete escape",smooth:"Smooth escape",
  distance:"Distance estimate",trap:"Orbit trap",period:"Interior period",relief:"Distance relief"};
export interface Stop {at:number;color:string}
export const presets:Record<string,Stop[]>={
  Graphite:[{at:0,color:"#202328"},{at:.27,color:"#785327"},{at:.68,color:"#e5ac55"},{at:1,color:"#fff1c9"}],
  Ocean:[{at:0,color:"#071329"},{at:.32,color:"#164d80"},{at:.7,color:"#20a6bd"},{at:1,color:"#d9faff"}],
  Fire:[{at:0,color:"#1c0b27"},{at:.34,color:"#a12629"},{at:.7,color:"#ff9329"},{at:1,color:"#fff5bb"}],
  Mono:[{at:0,color:"#25272a"},{at:1,color:"#f3f4f4"}],
  Spectrum:[{at:0,color:"#622782"},{at:.25,color:"#2168cf"},{at:.5,color:"#35bf91"},{at:.75,color:"#edc046"},{at:1,color:"#d64442"}],
  Ice:[{at:0,color:"#151b32"},{at:.33,color:"#536ba3"},{at:.67,color:"#b1cae0"},{at:1,color:"#f9fcff"}]
};
export interface Style {
  mode:ColorMode; stops:Stop[]; gamma:number; phase:number; cycles:number; reverse:boolean;
  interior:string; unknown:string; distanceGain:number; trapGain:number; lightAzimuth:number;
  lightElevation:number; reliefStrength:number;
}
export const defaultStyle:Style={mode:"smooth",stops:presets.Graphite.map(s=>({...s})),gamma:1,
  phase:0,cycles:1,reverse:false,interior:"#08090c",unknown:"#414750",distanceGain:1,
  trapGain:3,lightAzimuth:315,lightElevation:45,reliefStrength:1};
const hex=/^#[0-9a-f]{6}$/i;
const clamp=(n:number,a=0,b=1)=>Math.min(b,Math.max(a,n));
function finiteRange(x:unknown,min:number,max:number):x is number{return typeof x==="number"&&Number.isFinite(x)&&x>=min&&x<=max;}
export function checkedStyle(value:unknown):Style {
  if(!value||typeof value!=="object")return defaultStyle;
  const s=value as Partial<Style>;
  if(!Array.isArray(s.stops)||s.stops.length<2||s.stops.length>8||
    !s.stops.every((p,i)=>p&&finiteRange(p.at,0,1)&&typeof p.color==="string"&&hex.test(p.color)&&
      (i===0||p.at>s.stops![i-1].at))||s.stops[0].at!==0||s.stops.at(-1)?.at!==1||
    !modes.includes(s.mode as ColorMode)||!finiteRange(s.gamma,.2,4)||!finiteRange(s.phase,0,1)||
    !finiteRange(s.cycles,1,16)||!Number.isInteger(s.cycles)||typeof s.reverse!=="boolean"||
    typeof s.interior!=="string"||!hex.test(s.interior)||typeof s.unknown!=="string"||!hex.test(s.unknown)||
    !finiteRange(s.distanceGain,.01,100)||!finiteRange(s.trapGain,.01,100)||
    !finiteRange(s.lightAzimuth,0,360)||!finiteRange(s.lightElevation,5,85)||!finiteRange(s.reliefStrength,0,4))
    return defaultStyle;
  return s as Style;
}
export const invalidDistance=-1_000_000;
export const stride=5;
export type RGB=[number,number,number];
// Blend antialiasing samples in linear RGB, not encoded sRGB.
export function linear(n:number):number{n/=255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4;}
export function srgb(n:number):number{n=clamp(n);return 255*(n<=.0031308?12.92*n:1.055*n**(1/2.4)-.055);}
export function parseHex(s:string):RGB{return [linear(parseInt(s.slice(1,3),16)),linear(parseInt(s.slice(3,5),16)),linear(parseInt(s.slice(5,7),16))];}
const tableSize=4096;
export function gradient(s:Style):Float32Array{
  const result=new Float32Array(tableSize*3);
  const colors=s.stops.map(p=>parseHex(p.color));
  let j=0;
  for(let i=0;i<tableSize;i++){
    const u=i/(tableSize-1);
    while(j<s.stops.length-2&&u>s.stops[j+1].at)j++;
    const t=clamp((u-s.stops[j].at)/(s.stops[j+1].at-s.stops[j].at));
    for(let k=0;k<3;k++)result[3*i+k]=colors[j][k]*(1-t)+colors[j+1][k]*t;
  }
  return result;
}
export function palettePosition(raw:number,s:Style):number{
  let u=clamp(raw)**(1/s.gamma);
  if(s.cycles!==1||s.phase!==0){
    u=u*s.cycles+s.phase;
    u=u-Math.floor(u);
  }
  return s.reverse?1-u:u;
}
export function paletteIndex(raw:number,s:Style):number{return 3*Math.round(palettePosition(raw,s)*(tableSize-1));}
export function distancePosition(log:number,gain:number):number {
  return 1-Math.exp(-Math.exp(clamp(log+Math.log(gain),-30,15)));
}
export function trapPosition(d:number,gain:number):number{return Math.exp(-d*gain);}
export function periodPosition(p:number):number{return (p*.6180339887498949)%1;}
export function moveStop(stops:Stop[],i:number,at:number):Stop[]{
  if(i<=0||i>=stops.length-1)return stops;
  const a=clamp(at,stops[i-1].at+.001,stops[i+1].at-.001);
  return stops.map((s,j)=>j===i?{...s,at:a}:s);
}
export function insertStop(stops:Stop[]):Stop[]{
  if(stops.length>=8)return stops;
  let gap=0,idx=0;
  for(let i=0;i<stops.length-1;i++){const d=stops[i+1].at-stops[i].at;if(d>gap){gap=d;idx=i;}}
  if(gap<.002)return stops;
  const a=parseHex(stops[idx].color),b=parseHex(stops[idx+1].color);
  const color="#"+a.map((v,k)=>Math.round(srgb((v+b[k])/2)).toString(16).padStart(2,"0")).join("");
  return [...stops.slice(0,idx+1),{at:(stops[idx].at+stops[idx+1].at)/2,color},...stops.slice(idx+1)];
}
