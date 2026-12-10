import type { AdvancedChunk, AdvancedStats, TileBounds } from "../../api/visualization";
import { gradient, invalidDistance, paletteIndex, distancePosition, trapPosition, periodPosition,
  parseHex, srgb, stride, type Style, type RGB } from "./advancedColors";
import type { Viewport } from "./viewport";

export const sampleBudget=2_100_000;
export function validGeometry(v:Viewport,s:number):boolean{
  return Number.isInteger(s)&&s>=1&&s<=4&&Number.isInteger(v.width)&&Number.isInteger(v.height)&&
    v.width>=1&&v.height>=1&&v.width<=4096&&v.height<=4096&&
    v.width*v.height*s*s<=sampleBudget&&Number.isFinite(v.centerRe)&&Number.isFinite(v.centerIm)&&
    Math.abs(v.centerRe)<=1e6&&Math.abs(v.centerIm)<=1e6&&Number.isFinite(v.pixelScale)&&
    v.pixelScale<=1&&v.pixelScale/s>=8*Number.EPSILON*Math.max(1,Math.abs(v.centerRe),Math.abs(v.centerIm));
}
export function decodeFields(chunk:AdvancedChunk,view:Viewport,s:number,limit:number):Float32Array{
  const b=chunk.tile;
  if(![b.x,b.y,b.width,b.height].every(Number.isInteger)||
    b.x<0||b.y<0||b.width<1||b.height<1||b.width>40||b.height>40||
    [b.x,b.y,b.width,b.height].some(n=>n%s!==0)||
    b.x+b.width>view.width*s||b.y+b.height>view.height*s)throw Error("Invalid sample tile geometry");
  const count=b.width*b.height*stride,expected=count*4;
  if(typeof chunk.data!=="string"||chunk.data.length!==4*Math.ceil(expected/3)||
    !/^[A-Za-z0-9+/]*={0,2}$/.test(chunk.data))throw Error("Invalid field encoding");
  const raw=atob(chunk.data);
  if(raw.length!==expected||btoa(raw)!==chunk.data)throw Error("Invalid field length");
  const bytes=new Uint8Array(expected);
  for(let i=0;i<expected;i++)bytes[i]=raw.charCodeAt(i);
  const input=new DataView(bytes.buffer);
  const out=new Float32Array(count);
  for(let i=0;i<count;i++)out[i]=input.getFloat32(i*4,true);
  for(let i=0;i<count;i+=stride){
    const n=out[i],smooth=out[i+1],dist=out[i+2],trap=out[i+3],period=out[i+4];
    if(![n,smooth,dist,trap,period].every(Number.isFinite)||!Number.isInteger(n)||n<0||n>limit||
      smooth< -32||smooth>limit+4||(dist!==invalidDistance&&(dist< -1e5||dist>1e5))||
      trap<0||trap>1e8||!Number.isInteger(period)||period<0||period>limit||
      (n===0&&(smooth!==0||dist!==invalidDistance))||(n>0&&period!==0))throw Error("Invalid field value");
  }
  return out;
}
export function pixelAverage(samples:readonly RGB[]):RGB{
  const total:RGB=[0,0,0];
  for(const s of samples)for(let k=0;k<3;k++)total[k]+=s[k];
  return total.map(n=>srgb(n/samples.length)) as RGB;
}
export class AdvancedSurface{
  readonly canvas:HTMLCanvasElement;
  readonly view:Viewport;
  readonly samples:number;
  readonly limit:number;
  readonly fields:Float32Array;
  private coverage:Uint8Array;
  private tiles:TileBounds[]=[];
  private style:Style;
  private lut:Float32Array;
  private interior:RGB;
  private unknown:RGB;
  private lx=0;private ly=0;private lz=1;
  pixels=0;
  stats:AdvancedStats|null=null;
  constructor(view:Viewport,samples:number,limit:number,style:Style){
    if(!validGeometry(view,samples))throw Error("Resolution, antialiasing or precision exceeds budget");
    this.view=view;this.samples=samples;this.limit=limit;
    this.fields=new Float32Array(view.width*view.height*samples*samples*stride);
    this.coverage=new Uint8Array(view.width*view.height);
    this.canvas=document.createElement("canvas");this.canvas.width=view.width;this.canvas.height=view.height;
    this.style=style;this.lut=gradient(style);this.interior=parseHex(style.interior);this.unknown=parseHex(style.unknown);
    this.setLight();
  }
  private setLight(){
    const a=this.style.lightAzimuth*Math.PI/180,e=this.style.lightElevation*Math.PI/180;
    this.lx=Math.cos(a)*Math.cos(e);this.ly=Math.sin(a)*Math.cos(e);this.lz=Math.sin(e);
  }
  add(chunk:AdvancedChunk){
    const values=decodeFields(chunk,this.view,this.samples,this.limit);
    const b=chunk.tile,s=this.samples,sw=this.view.width*s;
    const rect={x:b.x/s,y:b.y/s,width:b.width/s,height:b.height/s};
    for(let y=rect.y;y<rect.y+rect.height;y++)for(let x=rect.x;x<rect.x+rect.width;x++){
      const index=y*this.view.width+x;
      if(this.coverage[index])throw Error("Overlapping advanced tiles");
      this.coverage[index]=1;this.pixels++;
    }
    for(let row=0;row<b.height;row++){
      const begin=row*b.width*stride;
      this.fields.set(values.subarray(begin,begin+b.width*stride),((b.y+row)*sw+b.x)*stride);
    }
    this.tiles.push(rect);
    // Redraw neighboring pixels as gradients become available across seams.
    this.paint(rect,this.style.mode==="relief"?1:0);
  }
  finish(stats:AdvancedStats){
    if(this.pixels!==this.view.width*this.view.height||this.tiles.length!==stats.tiles||
      stats.samples!==this.view.width*this.view.height*this.samples*this.samples)throw Error("Incomplete advanced image");
    this.stats=stats;
  }
  recolor(style:Style){
    if(this.style===style)return;
    this.style=style;this.lut=gradient(style);this.interior=parseHex(style.interior);this.unknown=parseHex(style.unknown);
    this.setLight();
    for(const t of this.tiles)this.paint(t,0);
  }
  private neighbor(x:number,y:number,ox:number,oy:number,fallback:number):number{
    const s=this.samples,w=this.view.width,h=this.view.height;
    if(x<0||x>=w||y<0||y>=h||!this.coverage[y*w+x])return fallback;
    const d=this.fields[((y*s+oy)*w*s+x*s+ox)*stride+2];
    return d===invalidDistance?fallback:d;
  }
  private relief(x:number,y:number,ox:number,oy:number,d:number):number{
    if(d===invalidDistance)return 1;
    const dx=Math.max(-4,Math.min(4,(this.neighbor(x+1,y,ox,oy,d)-this.neighbor(x-1,y,ox,oy,d))*.5))*this.style.reliefStrength;
    const dy=Math.max(-4,Math.min(4,(this.neighbor(x,y+1,ox,oy,d)-this.neighbor(x,y-1,ox,oy,d))*.5))*this.style.reliefStrength;
    const dot=(-dx*this.lx-dy*this.ly+this.lz)/Math.hypot(dx,dy,1);
    return .28+.72*Math.max(0,dot);
  }
  private paint(rect:TileBounds,halo:number){
    const ctx=this.canvas.getContext("2d");if(!ctx)throw Error("Canvas unavailable");
    const s=this.samples,w=this.view.width,h=this.view.height;
    const x0=Math.max(0,rect.x-halo),y0=Math.max(0,rect.y-halo);
    const x1=Math.min(w,rect.x+rect.width+halo),y1=Math.min(h,rect.y+rect.height+halo);
    const rw=x1-x0,rh=y1-y0,rgba=new Uint8ClampedArray(rw*rh*4);
    const style=this.style,mode=style.mode,fields=this.fields,lut=this.lut;
    for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
      if(!this.coverage[y*w+x])continue;
      let r=0,g=0,b=0;
      for(let oy=0;oy<s;oy++)for(let ox=0;ox<s;ox++){
        const p=((y*s+oy)*w*s+x*s+ox)*stride;
        const n=fields[p],smooth=fields[p+1],dist=fields[p+2],trap=fields[p+3],period=fields[p+4];
        let raw=0;let fixed:RGB|null=null;let light=1;
        switch(mode){
          case "discrete":if(n===0)fixed=this.interior;else raw=n/this.limit;break;
          case "smooth":if(n===0)fixed=this.interior;else raw=smooth/this.limit;break;
          case "distance":if(n===0)fixed=this.interior;else if(dist===invalidDistance)fixed=this.unknown;else raw=distancePosition(dist,style.distanceGain);break;
          case "trap":raw=trapPosition(trap,style.trapGain);break;
          case "period":if(n>0)fixed=this.interior;else if(period===0)fixed=this.unknown;else raw=periodPosition(period);break;
          case "relief":if(n===0)fixed=this.interior;else if(dist===invalidDistance)fixed=this.unknown;else{raw=smooth/this.limit;light=this.relief(x,y,ox,oy,dist);}break;
        }
        const idx=paletteIndex(raw,style);
        r+=(fixed?fixed[0]:lut[idx])*light;g+=(fixed?fixed[1]:lut[idx+1])*light;b+=(fixed?fixed[2]:lut[idx+2])*light;
      }
      const q=((y-y0)*rw+x-x0)*4,div=s*s;
      rgba[q]=srgb(r/div);rgba[q+1]=srgb(g/div);rgba[q+2]=srgb(b/div);rgba[q+3]=255;
    }
    ctx.putImageData(new ImageData(rgba,rw,rh),x0,y0);
  }
}
