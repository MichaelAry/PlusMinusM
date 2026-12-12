import type { TileUpdate, RenderStats } from "../../api/visualization";
import { makeLut, type Palette } from "./palettes";
import type { Viewport } from "./viewport";

export const diagnosticLayers=["escape","classification","work","cache","worker","timing"] as const;
export type DiagnosticLayer=typeof diagnosticLayers[number];
export const layerLabels:Record<DiagnosticLayer,string>={
  escape:"Escape time",classification:"Classification",work:"Iterations this pass",
  cache:"Cache origin",worker:"Worker slot",timing:"Tile wall time"
};
export const layerLegends:Record<DiagnosticLayer,string>={
  escape:"0: no escape observed; other values: first escape iteration.",
  classification:"Gray: unresolved · blue: escaped · green: analytic interior · amber: exact machine cycle.",
  work:"Black: zero new iterations · brighter amber: more iterations (relative to maxIter).",
  cache:"Gray: fresh · amber: resumed tile · green: exact hit · blue: mirrored row.",
  worker:"Color: worker slot 1–8 · green: exact cache hit · blue: mirrored row.",
  timing:"Darker: faster · orange: slower (log scale; 0–1000 ms, saturated above) · blue: mirrored."
};
export function adaptiveLimit(view:Viewport,base:number,enabled:boolean):number {
  if(!enabled)return base;
  const zoom=Math.max(0,Math.log2(3.5/(view.width*view.pixelScale)));
  return Math.min(1024,Math.max(32,base+Math.floor(zoom)*16));
}

export function mirroredHeight(tile:TileUpdate,view:Viewport):number {
  if(!tile.mirror)return 0;
  // The odd-height central row already exists and must not be overwritten
  // with the diagnostic color for a synthesized row.
  return tile.tile.height-(tile.tile.y+tile.tile.height-1===((view.height-1)/2)?1:0);
}
export function tileKey(t:TileUpdate):string {
  const b=t.tile;return [b.x,b.y,b.width,b.height].join(":");
}
export function validateTile(t:TileUpdate,view:Viewport,limit:number):void {
  const b=t.tile;
  if(![b.x,b.y,b.width,b.height,t.worker].every(Number.isInteger)||
    b.x<0||b.y<0||b.width<1||b.height<1||b.width>40||b.height>40||
    b.x+b.width>view.width||b.y+b.height>view.height||
    t.worker<0||t.worker>7||
    !["fresh","resume","exact"].includes(t.origin)||
    typeof t.mirror!=="boolean"||
    (t.mirror&&(view.centerIm!==0||b.y+b.height>Math.ceil(view.height/2)))||
    !Number.isFinite(t.wall_ms)||t.wall_ms<0)throw Error("Invalid tile geometry");
  const count=b.width*b.height;
  if(t.values.length!==count||t.classes.length!==count||t.steps.length!==count)throw Error("Invalid tile length");
  for(let i=0;i<count;i++){
    const n=t.values[i],c=t.classes[i],s=t.steps[i];
    if(!Number.isInteger(n)||n<0||n>limit||!Number.isInteger(c)||c<0||c>3||
      (c===1)!==(n>0)||!Number.isInteger(s)||s<0||s>limit||
      (t.origin==="exact"&&s!==0))throw Error("Invalid tile pixel");
  }
}
export function avoidedIterations(s:RenderStats):number {
  return Math.max(0,s.baseline_iterations-s.iterations);
}

const classColors=[[55,59,64],[67,133,190],[73,158,111],[218,166,80]];
const originColors:Record<TileUpdate["origin"],number[]>={fresh:[97,106,115],resume:[218,166,80],exact:[73,158,111]};
export const workerColors=[[224,171,87],[104,149,208],[113,180,136],[192,129,161],
  [111,183,183],[199,119,101],[146,133,211],[193,184,102]];
const mirrorColor=[48,93,135];

export function tileRgba(t:TileUpdate,view:Viewport,limit:number,palette:Palette,layer:DiagnosticLayer,
  mirror=false,lut=makeLut(palette,limit)):Uint8ClampedArray<ArrayBuffer> {
  const b=t.tile;
  const height=mirror?mirroredHeight(t,view):b.height;
  const rgba=new Uint8ClampedArray(b.width*height*4);
  const timing=Math.min(1,Math.log1p(t.wall_ms)/Math.log1p(1000));
  const constant=layer==="cache"?(mirror?mirrorColor:originColors[t.origin]):
    layer==="worker"?(mirror?mirrorColor:t.origin==="exact"?originColors.exact:workerColors[t.worker]):
    layer==="timing"?(mirror?mirrorColor:[Math.round(17+225*timing),Math.round(23+110*timing),Math.round(28+15*timing)]):null;
  // No per-pixel color array allocations in the hot loop.
  for(let y=0;y<height;y++)for(let x=0;x<b.width;x++){
    const dst=(y*b.width+x)*4;
    const src=(mirror?height-1-y:y)*b.width+x;
    if(layer==="escape"){
      const off=t.values[src]*4;rgba[dst]=lut[off];rgba[dst+1]=lut[off+1];rgba[dst+2]=lut[off+2];
    }else if(layer==="work"){
      const v=Math.sqrt((mirror?0:t.steps[src])/limit);
      rgba[dst]=Math.round(10+230*v);rgba[dst+1]=Math.round(10+150*v);rgba[dst+2]=Math.round(12+35*v);
    }else{
      const c=constant??classColors[t.classes[src]];
      rgba[dst]=c[0];rgba[dst+1]=c[1];rgba[dst+2]=c[2];
    }
    rgba[dst+3]=255;
  }
  return rgba;
}

// One transparent backing canvas per render. Only arriving tiles are painted;
// changing the palette/layer recolors completed tiles without native IPC.
// Previously completed frames are kept separately for camera reprojection.
export class TileSurface {
  readonly canvas:HTMLCanvasElement;
  private readonly tiles=new Map<string,TileUpdate>();
  private readonly coverage:Uint8Array;
  private lut:Uint8ClampedArray;
  private palette:Palette;
  private layer:DiagnosticLayer;
  stats:RenderStats|null=null;
  pixels=0;
  paintMs=0;
  readonly workerTiles = new Uint32Array(8);
  cacheHits = 0;
  constructor(readonly view:Viewport,readonly limit:number,palette:Palette,layer:DiagnosticLayer){
    this.canvas=document.createElement("canvas");
    this.canvas.width=view.width;this.canvas.height=view.height;
    this.coverage=new Uint8Array(view.width*view.height);
    this.palette=palette;this.layer=layer;this.lut=makeLut(palette,limit);
  }
  add(t:TileUpdate,palette:Palette,layer:DiagnosticLayer):boolean {
    validateTile(t,this.view,this.limit);
    this.recolor(palette,layer);
    const key=tileKey(t);
    if(this.tiles.has(key))return false;
    const b=t.tile;
    const mark=(x:number,y:number)=>{
      const i=y*this.view.width+x;
      if(this.coverage[i])throw Error("Overlapping tile render");
      this.coverage[i]=1;this.pixels++;
    };
    for(let y=b.y;y<b.y+b.height;y++)for(let x=b.x;x<b.x+b.width;x++){
      mark(x,y);
      const opposite=this.view.height-1-y;
      if(t.mirror&&opposite!==y)mark(x,opposite);
    }
    this.tiles.set(key,t);
    if (t.origin === "exact") this.cacheHits++;
    else this.workerTiles[t.worker]++;
    if(!this.stats||t.progress.tiles_done>=this.stats.tiles_done)this.stats=t.progress;
    this.paint(t);
    return true;
  }
  finish(stats:RenderStats){
    if(this.tiles.size!==stats.tiles_total||stats.tiles_done!==stats.tiles_total||
      this.pixels!==this.view.width*this.view.height)throw Error("Incomplete tile render");
    this.stats=stats;
  }
  recolor(palette:Palette,layer:DiagnosticLayer){
    if(palette===this.palette&&layer===this.layer)return;
    this.palette=palette;this.layer=layer;this.lut=makeLut(palette,this.limit);
    this.canvas.getContext("2d")?.clearRect(0,0,this.canvas.width,this.canvas.height);
    for(const tile of this.tiles.values())this.paint(tile);
  }
  private paint(t:TileUpdate){
    const ctx=this.canvas.getContext("2d");
    if(!ctx)throw Error("Canvas 2D unavailable");
    const start=performance.now();
    const b=t.tile;
    const rgba=tileRgba(t,this.view,this.limit,this.palette,this.layer,false,this.lut);
    ctx.putImageData(new ImageData(rgba,b.width,b.height),b.x,b.y);
    const mh=mirroredHeight(t,this.view);
    if(mh){
      const mirrored=tileRgba(t,this.view,this.limit,this.palette,this.layer,true,this.lut);
      ctx.putImageData(new ImageData(mirrored,b.width,mh),b.x,this.view.height-b.y-mh);
    }
    this.paintMs+=performance.now()-start;
  }
}
