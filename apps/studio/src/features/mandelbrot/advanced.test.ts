import {describe,expect,it} from "vitest";
import { checkedStyle,defaultStyle,gradient,insertStop,invalidDistance,linear,moveStop,
  paletteIndex,palettePosition,parseHex,periodPosition,distancePosition,trapPosition } from "./advancedColors";
import { decodeFields,pixelAverage,validGeometry } from "./advancedSurface";
import type { AdvancedChunk } from "../../api/visualization";
import { resetView } from "./viewport";

function chunk(values:number[]):AdvancedChunk{
  const bytes=new Uint8Array(values.length*4);
  const dv=new DataView(bytes.buffer);
  values.forEach((v,i)=>dv.setFloat32(i*4,v,true));
  return {job_id:"test",tile:{x:0,y:0,width:1,height:1},data:btoa(String.fromCharCode(...bytes)),done:1,total:1};
}
describe("Advanced Mandelbrot rendering presentation",()=>{
  it("uses a bounded sample lattice and refuses insufficient precision",()=>{
    expect(validGeometry(resetView(1920,1080),1)).toBe(true);
    expect(validGeometry(resetView(1920,1080),2)).toBe(false);
    expect(validGeometry(resetView(480,360),3)).toBe(true);
    expect(validGeometry(resetView(480,360),4)).toBe(false);
    expect(validGeometry({...resetView(480,360),pixelScale:1e-16},1)).toBe(false);
  });
  it("validates little-endian fields and unresolved sentinel",()=>{
    const v=resetView(4,4);
    expect([...decodeFields(chunk([3,3.5,-2,0.5,0]),v,1,64)]).toEqual([3,3.5,-2,.5,0]);
    expect([...decodeFields(chunk([0,0,invalidDistance,0,2]),v,1,64)]).toEqual([0,0,invalidDistance,0,2]);
    for(const values of [[0,0,-2,0,0],[1,1,-2,0,2],[65,1,0,0,0],[1,1,NaN,0,0]]){
      expect(()=>decodeFields(chunk(values),v,1,64)).toThrow();
    }
    expect(()=>decodeFields(chunk([3,3.5,-2,0.5,0]),v,2,64)).toThrow();
  });
  it("averages light rather than encoded RGB for supersampling",()=>{
    const mix=pixelAverage([parseHex("#000000"),parseHex("#ffffff")]);
    for(const c of mix)expect(c).toBeCloseTo(187.516,2);
    expect(linear(255)).toBe(1);
  });
  it("supports continuous gradients, endpoint validation and ordered stops",()=>{
    const s={...defaultStyle,stops:[{at:0,color:"#000000"},{at:1,color:"#ffffff"}]};
    const lut=gradient(s);
    expect([...lut.slice(0,3)]).toEqual([0,0,0]);
    expect([...lut.slice(-3)]).toEqual([1,1,1]);
    expect(paletteIndex(1,s)).toBe(lut.length-3);
    const stops=insertStop(s.stops);
    expect(stops).toHaveLength(3);expect(stops[1].at).toBe(.5);
    expect(moveStop(stops,1,2)[1].at).toBeLessThan(1);
    expect(checkedStyle({...s,gamma:NaN})).toBe(defaultStyle);
    expect(palettePosition(.25,{...s,cycles:2})).toBe(.5);
  });
  it("maps already-computed scientific fields without orbit execution",()=>{
    expect(distancePosition(-5,1)).toBeLessThan(distancePosition(0,1));
    expect(trapPosition(0,3)).toBe(1);
    expect(trapPosition(1,3)).toBeLessThan(.1);
    expect(periodPosition(1)).not.toBe(periodPosition(2));
  });
});
