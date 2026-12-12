// BigInt is used ONLY to preserve exact decimal navigation coordinates.
// No Mandelbrot orbit or perturbation arithmetic in the frontend.
import type {DeepRequest} from "../../api/deepZoom";
export const precisions=[32,64,96,128] as const;
export type PrecisionChoice="extended"|"auto"|"32"|"64"|"96"|"128";
// Resource budget, not a binary64 coordinate limit. Extended calculations remain in PM.
export const maxPrecision=4096;
const ten=(n:number)=>10n**BigInt(n);
export function parseFixed(value:string,precision:number):bigint{
  if(value.length>maxPrecision+8||value.trim()!==value)throw Error("Invalid decimal length or whitespace");
  const m=/^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/.exec(value);
  if(!m)throw Error("Invalid decimal coordinate");
  const fraction=m[3]??m[4]??"",whole=m[2]??"0",exp=Number(m[5]??"0");
  if(!Number.isInteger(exp)||Math.abs(exp)>maxPrecision)throw Error("Decimal exponent outside resource budget");
  let n=BigInt(whole+fraction),shift=precision+exp-fraction.length;
  if(shift>=0)n*=ten(shift);
  else{
    const divisor=ten(-shift);
    if(n%divisor!==0n)throw Error("Nonzero digits beyond selected precision");
    n/=divisor;
  }
  return m[1]==="-"?-n:n;
}
export function formatFixed(n:bigint,precision:number):string{
  const negative=n<0n;
  const digits=(negative?-n:n).toString().padStart(precision+1,"0");
  const fraction=digits.slice(-precision).replace(/0+$/,"");
  return (negative?"-":"")+digits.slice(0,-precision)+(fraction?"."+fraction:"");
}
function validatePrecision(re:string,im:string,scale:string,p:number):number{
  if(!Number.isInteger(p)||p<32||p>maxPrecision||p%32!==0)throw Error("Unsupported precision");
  const unit=ten(p),r=parseFixed(re,p),i=parseFixed(im,p),s=parseFixed(scale,p);
  if(r< -4n*unit||r>4n*unit||i< -4n*unit||i>4n*unit)throw Error("Center components must lie in [-4,4]");
  if(s<ten(12)||s>unit/100n||(p<=128&&p>=100&&s<ten(p-100)))throw Error("Scale must be positive, <=0.01 and retain twelve guard digits (legacy minimum 1e-100)");
  return p;
}
export function choosePrecision(re:string,im:string,scale:string,choice:PrecisionChoice):number{
  let error="Unsupported precision";
  const candidates=choice==="extended"?Array.from({length:maxPrecision/32},(_,i)=>(i+1)*32):choice==="auto"?precisions:[Number(choice)];
  for(const p of candidates){
    try{return validatePrecision(re,im,scale,p);}catch(e){error=String(e);}
  }
  throw Error(error);
}
// Extended mode uses the fixed-point direct kernel; never pass subnormal
// offsets to the old binary64 perturbation path.
export function extendedMethod(r:DeepRequest):DeepRequest{
  return r.precision>128?{...r,direct:true,verify:false,series:false,bla:false,local_reference:false}:r;
}
export function pixelCoordinate(r:DeepRequest,x:number,y:number):{re:string;im:string}{
  if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>=r.width||y>=r.height)throw Error("Invalid pixel");
  const p=r.precision,s=parseFixed(r.scale,p);
  return {re:formatFixed(parseFixed(r.center_re,p)+s*BigInt(2*x+1-r.width)/2n,p),
    im:formatFixed(parseFixed(r.center_im,p)+s*BigInt(r.height-2*y-1)/2n,p)};
}
// Work with spare decimal places before reducing to the requested precision.
// A halving that introduces an extra significant digit is NOT silently rounded.
export function zoomRequest(r:DeepRequest,x:number,y:number,inward:boolean,choice:PrecisionChoice):DeepRequest{
  const p=choice==="extended"?Math.min(maxPrecision,Math.max(128,r.precision+32)):128,old=parseFixed(r.scale,p),next=inward?old/2n:old*2n;
  if(inward&&old%2n!==0n)throw Error("Cannot halve this scale exactly within the selected precision budget");
  const ox=BigInt(2*x+1-r.width),oy=BigInt(r.height-2*y-1);
  // Preserve the actual sampled coordinate at the previous precision.
  const anchor=pixelCoordinate(r,x,y);
  const re=formatFixed(parseFixed(anchor.re,p)-next*ox/2n,p);
  const im=formatFixed(parseFixed(anchor.im,p)-next*oy/2n,p),scale=formatFixed(next,p);
  const precision=choosePrecision(re,im,scale,choice);
  return extendedMethod({...r,center_re:re,center_im:im,scale,precision});
}
export function panRequest(r:DeepRequest,dx:number,dy:number,choice:PrecisionChoice):DeepRequest{
  if(!Number.isSafeInteger(dx)||!Number.isSafeInteger(dy))throw Error("Invalid pan");
  const p=choice==="extended"?Math.min(maxPrecision,Math.max(128,r.precision+32)):128,s=parseFixed(r.scale,p),re=formatFixed(parseFixed(r.center_re,p)-BigInt(dx)*s,p),
    im=formatFixed(parseFixed(r.center_im,p)+BigInt(dy)*s,p);
  return extendedMethod({...r,center_re:re,center_im:im,precision:choosePrecision(re,im,r.scale,choice)});
}
// Center-locked automatic zoom: unlike anchoring to a discrete sample in an even raster,
// this cannot accumulate a half-pixel drift from one frame to the next.
export function centerZoomRequest(r:DeepRequest,choice:PrecisionChoice):DeepRequest{
  const p=choice==="extended"?Math.min(maxPrecision,Math.max(128,r.precision+32)):128;
  const old=parseFixed(r.scale,p);
  if(old%2n!==0n)throw Error("Scale precision budget exhausted");
  const scale=formatFixed(old/2n,p);
  const precision=choosePrecision(r.center_re,r.center_im,scale,choice);
  return checkedRequest(extendedMethod({...r,scale,precision}));
}
export function checkedRequest(r:DeepRequest):DeepRequest{
  if(!Number.isInteger(r.precision)||r.precision<32||r.precision>maxPrecision||r.precision%32!==0||
    !Number.isInteger(r.width)||r.width<1||r.width>160||!Number.isInteger(r.height)||r.height<1||r.height>120||
    r.width*r.height>19200||!Number.isInteger(r.limit)||r.limit<16||r.limit>1024||
    !Number.isInteger(r.workers)||r.workers<1||r.workers>8||
    (r.direct&&r.verify)||(r.precision<=128&&(r.direct||r.verify)&&r.width*r.height>1200)||
    (r.precision>128&&(!r.direct||r.verify||r.series||r.bla||r.local_reference)))throw Error("Invalid render budget or method; legacy direct/verification require at most 1200 pixels");
  validatePrecision(r.center_re,r.center_im,r.scale,r.precision);
  return r;
}
