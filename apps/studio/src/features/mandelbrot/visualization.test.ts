import { describe, expect, it } from "vitest";
import { resetView, toComplex, toRaster, zoomAt, pan, resizeRaster } from "./viewport";
import { makeLut, paletteNames, recolor } from "./palettes";
import { decodeRaster } from "./raster";
import { orbitRows } from "./OrbitPanel";
describe("Mandelbrot presentation",()=>{
  it("preserves coordinates under zoom and inverse mapping",()=>{
    const v=resetView(480,360);
    const c=toComplex(v,123.5,50.5);
    expect(toRaster(v,c).x).toBeCloseTo(123.5);
    expect(toRaster(v,c).y).toBeCloseTo(50.5);
    const z=zoomAt(v,.8,123.5,50.5);
    expect(toComplex(z,123.5,50.5).re).toBeCloseTo(c.re);
    expect(toComplex(z,123.5,50.5).im).toBeCloseTo(c.im);
    const moved=toComplex(pan(v,10,-20),250,160),original=toComplex(v,240,180);
    expect(moved.re).toBeCloseTo(original.re,14);
    expect(moved.im).toBeCloseTo(original.im,14);
    const p=resizeRaster(v,240,180);
    expect(p.pixelScale*p.width).toBeCloseTo(v.pixelScale*v.width);
    expect(zoomAt(v,1e-30,240,180)).toBe(v);
  });
  it("decodes little endian and recolors without mutating values",()=>{
    const f={version:1,width:2,height:1,format:"u16-le",encoding:"base64",data:"AAAgAA=="} as const;
    const values=decodeRaster(f,64);
    expect([...values]).toEqual([0,32]);
    const colors=paletteNames.map(p=>[...recolor(values,makeLut(p,64))]);
    expect(new Set(colors.map(c=>c.join(","))).size).toBe(6);
    expect([...values]).toEqual([0,32]);
    expect(()=>decodeRaster({...f,data:"AAAgAA=!"},64)).toThrow();
  });
  it("checks orbit format and terminal iteration",()=>{
    expect(orbitRows({version:1,stride:5,values:[0,0,0,0,0,1,3,0,3,1]},32).at(-1)?.escaped).toBe(true);
    expect(()=>orbitRows({version:1,stride:5,values:[0,0,0,0,0]},32)).toThrow();
  });
});
