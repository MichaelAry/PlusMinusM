import type {DeepPart,DeepRequest,DeepResult} from "../../api/deepZoom";
import {makeLut,escapeColor,type Palette} from "./palettes";
export const layers=["escape","method","error","series","bla"] as const;
export type DeepLayer=typeof layers[number];
export const labels:Record<DeepLayer,string>={escape:"Escape time",method:"Computation method",error:"Error estimate",series:"Series skips",bla:"BLA skips"};
export const legends:Record<DeepLayer,string>={escape:"Black: no escape observed · red: numerically uncertain",
  method:"Green: perturbation · amber: direct fallback · blue: direct · red: uncertain",
  error:"Dark: smaller estimate · amber: larger (log₁₀ scale) · red: uncertain",
  series:"Brightness: prefix iterations skipped / 16 · red: uncertain",
  bla:"Brightness: iterations advanced by BLA / maxIter · red: uncertain"};
export interface Counters {fast:number;fallback:number;direct:number;uncertain:number;steps:number;series:number;bla:number;verified:number;mismatches:number;indeterminate:number}
export function counters():Counters{return {fast:0,fallback:0,direct:0,uncertain:0,steps:0,series:0,bla:0,verified:0,mismatches:0,indeterminate:0};}
export function validatePart(p:DeepPart,r:DeepRequest){
  const b=p.tile,n=b.width*b.height;
  if(![b.x,b.y,b.width,b.height,p.verified,p.mismatches,p.indeterminate].every(Number.isInteger)||
    b.x<0||b.y<0||b.width<1||b.height<1||b.width>12||b.height>12||b.x+b.width>r.width||b.y+b.height>r.height||
    p.verified<0||p.mismatches<0||p.indeterminate<0||p.mismatches>p.verified||p.verified+p.indeterminate>n||
    (r.verify&&!r.direct&&p.verified+p.indeterminate!==n)||
    ((!r.verify||r.direct)&&(p.verified!==0||p.mismatches!==0||p.indeterminate!==0))||
    p.values.length!==6*n)throw Error("Invalid deep zoom tile");
  for(let i=0;i<p.values.length;i+=6){
    const [e,m,s,ss,bs,err]=p.values.slice(i,i+6);
    if(![e,m,s,ss,bs].every(Number.isInteger)||!Number.isFinite(err)||e<0||e>r.limit||m<0||m>3||
      s<0||s>2*r.limit||ss<0||ss>16||bs<0||bs>r.limit||bs%2!==0||err< -(r.precision+1)||err>6.01||
      (m===3&&e!==0)||(r.direct&&(m<2||ss!==0||bs!==0))||(!r.direct&&m===2)||
      (!r.series&&ss!==0)||(!r.bla&&bs!==0)||
      (m===0&&s+ss+bs!==(e||r.limit)))throw Error("Invalid deep zoom pixel");
  }
}
export function accumulate(c:Counters,p:DeepPart){
  for(let i=0;i<p.values.length;i+=6){
    const m=p.values[i+1];
    if(m===0)c.fast++;else if(m===1)c.fallback++;else if(m===2)c.direct++;else c.uncertain++;
    c.steps+=p.values[i+2];c.series+=p.values[i+3];c.bla+=p.values[i+4];
  }
  c.verified+=p.verified;c.mismatches+=p.mismatches;c.indeterminate+=p.indeterminate;
}
const methodColors=[[73,158,111],[218,166,80],[67,133,190],[222,83,78]];
export function colorTile(p:DeepPart,r:DeepRequest,palette:Palette,layer:DeepLayer):Uint8ClampedArray{
  const lut=r.limit<=1024?makeLut(palette,r.limit):null,out=new Uint8ClampedArray(p.values.length/6*4);
  for(let i=0,j=0;i<p.values.length;i+=6,j+=4){
    const [n,m,,ss,bs,err]=p.values.slice(i,i+6);
    if(m===3){out.set([222,83,78,255],j);continue;}
    if(layer==="escape"){out.set(lut?lut.subarray(4*n,4*n+4):escapeColor(palette,n,r.limit),j);continue;}
    if(layer==="method"){out.set([...methodColors[m],255],j);continue;}
    const v=Math.max(0,Math.min(1,layer==="error"?(err+r.precision)/Math.max(1,r.precision-6):layer==="series"?ss/16:bs/r.limit));
    out.set([15+225*v,18+155*v,22+45*v,255],j);
  }
  return out;
}
export class DeepSurface{
  readonly canvas:HTMLCanvasElement;
  readonly totals=counters();
  readonly parts=new Map<string,DeepPart>();
  private coverage:Uint8Array;
  pixels=0;
  result:DeepResult|null=null;
  constructor(readonly request:DeepRequest,private palette:Palette,private layer:DeepLayer){
    this.canvas=document.createElement("canvas");this.canvas.width=request.width;this.canvas.height=request.height;
    this.coverage=new Uint8Array(request.width*request.height);
  }
  add(p:DeepPart){
    validatePart(p,this.request);
    const b=p.tile,key=[b.x,b.y,b.width,b.height].join(":");
    const old=this.parts.get(key);
    if(old){
      if(old.values.some((v,i)=>v!==p.values[i])||old.verified!==p.verified||old.mismatches!==p.mismatches||old.indeterminate!==p.indeterminate)
        throw Error("Inconsistent tile replay");
      return;
    }
    for(let y=b.y;y<b.y+b.height;y++)for(let x=b.x;x<b.x+b.width;x++){
      const i=y*this.request.width+x;
      if(this.coverage[i])throw Error("Overlapping deep zoom tiles");
      this.coverage[i]=1;this.pixels++;
    }
    this.parts.set(key,p);accumulate(this.totals,p);this.paint(p);
  }
  private paint(p:DeepPart){
    const ctx=this.canvas.getContext("2d");if(!ctx)throw Error("Canvas unavailable");
    ctx.putImageData(new ImageData(new Uint8ClampedArray(colorTile(p,this.request,this.palette,this.layer)),p.tile.width,p.tile.height),p.tile.x,p.tile.y);
  }
  recolor(palette:Palette,layer:DeepLayer){
    if(palette===this.palette&&layer===this.layer)return;
    this.palette=palette;this.layer=layer;
    for(const p of this.parts.values())this.paint(p);
  }
  finish(r:DeepResult){
    for(const p of r.parts)this.add(p);
    if(this.pixels!==this.request.width*this.request.height||this.parts.size!==r.tiles||
      !Number.isFinite(r.wall_ms)||r.wall_ms<0||!Number.isFinite(r.vm_ms_sum)||r.vm_ms_sum<0||
      !Number.isInteger(r.reference_rows)||r.reference_rows<0||r.reference_rows>this.request.limit+1||
      ((this.request.direct||this.request.local_reference)?r.reference_rows!==0:r.reference_rows<1))
      throw Error("Incomplete deep zoom result");
    this.result=r;
  }
}
