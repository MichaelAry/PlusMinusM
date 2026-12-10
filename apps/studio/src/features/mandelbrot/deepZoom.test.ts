import {describe,it,expect} from "vitest";
import {parseFixed,formatFixed,choosePrecision,pixelCoordinate,zoomRequest,panRequest,checkedRequest} from "./deepDecimal";
import {validatePart,accumulate,counters,colorTile} from "./deepData";
import type {DeepRequest,DeepPart} from "../../api/deepZoom";
const r:DeepRequest={center_re:"-2",center_im:"0",scale:"1e-100",precision:128,width:2,height:1,limit:16,
  workers:1,direct:false,series:true,bla:true,verify:false,local_reference:false};
describe("Deep zoom coordinate and presentation contract",()=>{
  it("preserves exact decimal strings and supports scientific notation",()=>{
    expect(formatFixed(parseFixed("-1.23456789012345678901234567890123456789",64),64)).toBe("-1.23456789012345678901234567890123456789");
    expect(parseFixed("1e-100",128)).toBe(10n**28n);
    expect(choosePrecision("-2","0","1e-100","auto")).toBe(128);
    expect(choosePrecision("-2","0","1e-30","auto")).toBe(64);
    expect(()=>parseFixed("1e-33",32)).toThrow();
    expect(()=>choosePrecision("0","0","1e-21","32")).toThrow();
    expect(()=>choosePrecision("0","0","0.01000000000000000000001","auto")).toThrow();
  });
  it("distinguishes pixels below binary64 coordinate resolution",()=>{
    const a=pixelCoordinate(r,0,0),b=pixelCoordinate(r,1,0);
    expect(a.re).not.toBe(b.re);expect(Number(a.re)).toBe(Number(b.re));
    expect(parseFixed(b.re,128)-parseFixed(a.re,128)).toBe(10n**28n);
  });
  it("anchors zoom and reverses integer pan",()=>{
    const v={...r,scale:"1e-30",precision:64};
    const a=pixelCoordinate(v,0,0);
    expect(pixelCoordinate(zoomRequest(v,0,0,true,"auto"),0,0)).toEqual(a);
    const p=panRequest(panRequest(v,3,-7,"auto"),-3,7,"auto");
    expect(pixelCoordinate(p,1,0)).toEqual(pixelCoordinate(v,1,0));
    expect(()=>zoomRequest(r,0,0,true,"auto")).toThrow();
  });
  it("guards verification budgets and shows uncertain pixels distinctly",()=>{
    expect(()=>checkedRequest({...r,width:160,height:120,verify:true})).toThrow();
    expect(()=>checkedRequest({...r,direct:true,verify:true})).toThrow();
    const p:DeepPart={tile:{x:0,y:0,width:2,height:1},values:[0,0,0,16,0,-100,0,3,1,0,0,-128],verified:0,mismatches:0,indeterminate:0};
    validatePart(p,r);const c=counters();accumulate(c,p);
    expect(c.fast).toBe(1);expect(c.uncertain).toBe(1);expect(c.series).toBe(16);
    expect([...colorTile(p,r,"Graphite Amber","escape").slice(4)]).toEqual([222,83,78,255]);
    expect(()=>validatePart({...p,values:[1,3,1,0,0,-128,...p.values.slice(6)]},r)).toThrow();
  });
});
