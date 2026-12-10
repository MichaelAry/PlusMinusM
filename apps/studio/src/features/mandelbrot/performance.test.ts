import { describe,expect,it } from "vitest";
import { adaptiveLimit, mirroredHeight, tileRgba, validateTile, avoidedIterations } from "./performance";
import { resetView, zoomAt } from "./viewport";
import type { RenderStats, TileUpdate } from "../../api/visualization";
const stats:RenderStats={tiles_total:1,tiles_done:1,worker_limit:1,pixels_computed:2,pixels_resumed:0,
  pixels_reused:0,pixels_mirrored:1,escaped:2,unresolved:1,analytic:0,periodic:0,
  iterations:10,baseline_iterations:48,cache_bytes:0,wall_ms:2,compile_ms_sum:0.1,vm_ms_sum:1};
const tile:TileUpdate={job_id:"test",tile:{x:0,y:0,width:1,height:2},mirror:true,worker:0,origin:"fresh",
  values:[1,0],classes:[1,0],steps:[1,9],wall_ms:1,progress:stats};
describe("High Performance Mandelbrot presentation",()=>{
  it("uses adaptive iterations only when enabled and clamps the budget",()=>{
    const v=resetView(480,360);
    expect(adaptiveLimit(v,64,true)).toBe(64);
    const z=zoomAt(v,1/16,240,180);
    expect(adaptiveLimit(z,64,false)).toBe(64);
    expect(adaptiveLimit(z,64,true)).toBe(128);
    expect(adaptiveLimit(z,1000,true)).toBe(1024);
  });
  it("mirrors an odd-height tile without replacing its middle row",()=>{
    const view=resetView(1,3);
    validateTile(tile,view,64);
    expect(mirroredHeight(tile,view)).toBe(1);
    const top=tileRgba(tile,view,64,"Grayscale","escape");
    const bottom=tileRgba(tile,view,64,"Grayscale","escape",true);
    expect([...bottom]).toEqual([...top.slice(0,4)]);
    const work=tileRgba(tile,view,64,"Grayscale","work",true);
    expect([...work]).toEqual([10,10,12,255]);
    expect(mirroredHeight(tile,resetView(1,4))).toBe(2);
  });
  it("rejects malformed or out-of-range tiles and exact hits with work",()=>{
    const view=resetView(1,3);
    expect(()=>validateTile({...tile,values:[1]},view,64)).toThrow();
    expect(()=>validateTile({...tile,origin:"exact"},view,64)).toThrow();
    expect(()=>validateTile({...tile,classes:[0,0]},view,64)).toThrow();
    expect(()=>validateTile(tile,{...view,centerIm:0.1},64)).toThrow();
    expect(avoidedIterations(stats)).toBe(38);
  });
});
