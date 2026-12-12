// BigInt is used ONLY to preserve exact decimal navigation coordinates.
// No Mandelbrot orbit or perturbation arithmetic in the frontend.
import type {DeepRequest} from "../../api/deepZoom";
export const precisions=[32,64,96,128] as const;
export type PrecisionChoice="extended"|"auto"|"32"|"64"|"96"|"128";
// Representation limit of the current native u32 DTO, not a zoom budget.
const wireMax=0xffffffff;
const wirePrecision=wireMax-wireMax%32;
const ten=(n:number)=>10n**BigInt(n);
function decimalParts(value:string){
  if(value.trim()!==value)throw Error("Invalid decimal whitespace");
  const m=/^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/.exec(value);
  if(!m)throw Error("Invalid decimal coordinate");
  const fraction=m[3]??m[4]??"",whole=m[2]??"0",exp=Number(m[5]??"0");
  if(!Number.isSafeInteger(exp))throw Error("Decimal exponent cannot be represented");
  const raw=(whole+fraction).replace(/^0+/,"");
  const digits=raw.replace(/0+$/,"");
  const exponent=digits?exp-fraction.length+raw.length-digits.length:0;
  if(!Number.isSafeInteger(exponent))throw Error("Decimal exponent cannot be represented");
  return {negative:m[1]==="-",digits:digits||"0",exponent};
}
export function parseFixed(value:string,precision:number):bigint{
  const {negative,digits,exponent}=decimalParts(value);
  let n=BigInt(digits),shift=precision+exponent;
  if(n===0n)return 0n;
  if(!Number.isSafeInteger(shift))throw Error("Decimal shift cannot be represented");
  if(shift>=0)n*=ten(shift);
  else throw Error("Nonzero digits beyond selected precision");
  return negative?-n:n;
}
export function formatFixed(n:bigint,precision:number):string{
  const negative=n<0n;
  const digits=(negative?-n:n).toString().padStart(precision+1,"0");
  const fraction=digits.slice(-precision).replace(/0+$/,"");
  return (negative?"-":"")+digits.slice(0,-precision)+(fraction?"."+fraction:"");
}
function validatePrecision(re:string,im:string,scale:string,p:number):number{
  if(!Number.isInteger(p)||p<32||p>wirePrecision||p%32!==0)throw Error("Unsupported precision");
  const unit=ten(p),r=parseFixed(re,p),i=parseFixed(im,p),s=parseFixed(scale,p);
  if(r< -4n*unit||r>4n*unit||i< -4n*unit||i>4n*unit)throw Error("Center components must lie in [-4,4]");
  if(s<ten(12)||s>unit/100n||(p<=128&&p>=100&&s<ten(p-100)))throw Error("Scale must be positive, <=0.01 and retain twelve guard digits (legacy minimum 1e-100)");
  return p;
}
export function choosePrecision(re:string,im:string,scale:string,choice:PrecisionChoice):number{
  if(choice==="extended"){
    const a=decimalParts(re),b=decimalParts(im),c=decimalParts(scale);
    if(c.negative||c.digits==="0")throw Error("Scale must be positive");
    const depth=-(c.exponent+c.digits.length-1);
    let p=roundPrecision(Math.max(-a.exponent,-b.exponent,-c.exponent,depth+12,32));
    if(p===128&&depth>=100&&parseFixed(scale,p)<ten(p-100))p=160;
    return validatePrecision(re,im,scale,p);
  }
  let error="Unsupported precision";
  const candidates=choice==="auto"?precisions:[Number(choice)];
  for(const p of candidates){
    try{return validatePrecision(re,im,scale,p);}catch(e){error=String(e);}
  }
  throw Error(error);
}
function roundPrecision(n:number):number{
  const p=Math.ceil(n/32)*32;
  if(!Number.isSafeInteger(p)||p<32||p>wirePrecision)throw Error("Precision cannot be represented by the native request");
  return p;
}
// Extended mode uses the fixed-point direct kernel; never pass subnormal
// offsets to the old binary64 perturbation path.
export function extendedMethod(r:DeepRequest):DeepRequest{
  return r.precision>128||r.limit>1024?{...r,precision:Math.max(r.precision,160),direct:true,verify:false,series:false,bla:false,local_reference:false}:r;
}
// Increase the finite iteration budget with decimal magnification. For the
// extended direct envelope E'=8E+16q, reserve about log10(8) digits per step.
export function adaptiveRequest(r:DeepRequest,choice:PrecisionChoice,advance=false):DeepRequest{
  if(choice!=="extended")return r;
  const c=decimalParts(r.scale),depth=Math.max(0,-(c.exponent+c.digits.length-1));
  const limit=advance?Math.max(r.limit,256+4*depth):r.limit;
  if(!Number.isInteger(limit)||limit<16||limit>wireMax)throw Error("Iteration count cannot be represented");
  const next=extendedMethod({...r,limit});
  if(next.precision<=128)return next;
  return {...next,precision:roundPrecision(Math.max(next.precision,Math.ceil(limit*Math.log10(8))+16))};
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
  const p=choice==="extended"?Math.min(wirePrecision,Math.max(128,r.precision+32)):128,old=parseFixed(r.scale,p),next=inward?old/2n:old*2n;
  if(inward&&old%2n!==0n)throw Error("Cannot halve this scale exactly within the selected precision budget");
  const ox=BigInt(2*x+1-r.width),oy=BigInt(r.height-2*y-1);
  // Preserve the actual sampled coordinate at the previous precision.
  const anchor=pixelCoordinate(r,x,y);
  const re=formatFixed(parseFixed(anchor.re,p)-next*ox/2n,p);
  const im=formatFixed(parseFixed(anchor.im,p)-next*oy/2n,p),scale=formatFixed(next,p);
  const precision=choosePrecision(re,im,scale,choice);
  return adaptiveRequest({...r,center_re:re,center_im:im,scale,precision},choice,inward);
}
export function panRequest(r:DeepRequest,dx:number,dy:number,choice:PrecisionChoice):DeepRequest{
  if(!Number.isSafeInteger(dx)||!Number.isSafeInteger(dy))throw Error("Invalid pan");
  const p=choice==="extended"?Math.min(wirePrecision,Math.max(128,r.precision+32)):128,s=parseFixed(r.scale,p),re=formatFixed(parseFixed(r.center_re,p)-BigInt(dx)*s,p),
    im=formatFixed(parseFixed(r.center_im,p)+BigInt(dy)*s,p);
  return adaptiveRequest({...r,center_re:re,center_im:im,precision:choosePrecision(re,im,r.scale,choice)},choice);
}
// Center-locked automatic zoom: unlike anchoring to a discrete sample in an even raster,
// this cannot accumulate a half-pixel drift from one frame to the next.
export function centerZoomRequest(r:DeepRequest,choice:PrecisionChoice):DeepRequest{
  const p=choice==="extended"?Math.min(wirePrecision,Math.max(128,r.precision+32)):128;
  const old=parseFixed(r.scale,p);
  if(old%2n!==0n)throw Error("Scale precision budget exhausted");
  const scale=formatFixed(old/2n,p);
  const precision=choosePrecision(r.center_re,r.center_im,scale,choice);
  return checkedRequest(adaptiveRequest({...r,scale,precision},choice,true));
}
export function checkedRequest(r:DeepRequest):DeepRequest{
  if(!Number.isInteger(r.precision)||r.precision<32||r.precision>wirePrecision||r.precision%32!==0||
    !Number.isInteger(r.width)||r.width<1||r.width>160||!Number.isInteger(r.height)||r.height<1||r.height>120||
    r.width*r.height>19200||!Number.isInteger(r.limit)||r.limit<16||r.limit>wireMax||(r.precision<=128&&r.limit>1024)||
    !Number.isSafeInteger(r.workers)||r.workers<1||
    (r.direct&&r.verify)||(r.precision<=128&&(r.direct||r.verify)&&r.width*r.height>1200)||
    (r.precision>128&&(!r.direct||r.verify||r.series||r.bla||r.local_reference)))throw Error("Invalid render budget or method; legacy direct/verification require at most 1200 pixels");
  validatePrecision(r.center_re,r.center_im,r.scale,r.precision);
  return r;
}
