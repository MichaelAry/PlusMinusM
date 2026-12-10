import {describe,it,expect} from "vitest";
import {orbitRows,juliaPlanes,bifurcationRows,newtonRow,finiteLabel,unavailable} from "./researchData";
import type {ResearchResult,ResearchPart,Experiment} from "../../api/dynamics";
const zero={re:0,im:0};
const part=(stride:number,values:number[],x=0,width=1,height=1,plane=0):ResearchPart=>({stride,values,bounds:{plane,x,y:0,width,height}});
const result=(...parts:ResearchPart[]):ResearchResult=>({job_id:"test",wall_ms:1,vm_ms_sum:1,parts});
describe("Complex dynamics research wire and presentation",()=>{
  it("preserves orbit samples and recognizes initial escape and undefined logarithms",()=>{
    const e:Extract<Experiment,{kind:"orbit"}>={kind:"orbit",c:zero,z0:zero,limit:1,period:1};
    const values=[0,0,0,0,0,0,unavailable,unavailable,-1,0,1,0,0,0,0,0,0,unavailable,0,0];
    expect(orbitRows(result(part(10,values)),e)).toHaveLength(2);
    expect(()=>orbitRows(result(part(10,values.slice(0,10))),e)).toThrow();
    expect(finiteLabel(unavailable)).toContain("undefined");
    const escape={...e,z0:{re:3,im:0}};
    expect(orbitRows(result(part(10,[0,3,0,3,0,0,unavailable,unavailable,-1,1])),escape)).toHaveLength(1);
  });
  it("assembles Julia planes with exact coverage and rejects overlap",()=>{
    const e:Extract<Experiment,{kind:"julia"}>={kind:"julia",c:zero,compare:zero,center:zero,scale:.1,width:2,height:1,limit:32,workers:1};
    const a=part(1,[0,33],0,2,1,0),b=part(1,[1,2],0,2,1,1);
    expect(juliaPlanes(result(b,a),e).map(v=>[...v])).toEqual([[0,33],[1,2]]);
    expect(()=>juliaPlanes(result(a),e)).toThrow();
    expect(()=>juliaPlanes(result(a,b,a),e)).toThrow();
  });
  it("restores bifurcation column order and verifies completeness",()=>{
    const e:Extract<Experiment,{kind:"bifurcation"}>={kind:"bifurcation",min:-2,max:.25,columns:2,burn:1,keep:1,workers:1};
    const a=part(4,[-2,2,1,Math.log(4)],0),b=part(4,[.25,.25,1,-1],1);
    expect(bifurcationRows(result(b,a),e).map(v=>v[0])).toEqual([-2,.25]);
    expect(()=>bifurcationRows(result(b),e)).toThrow();
  });
  it("keeps candidate lower periods and does not claim unverified convergence",()=>{
    const e:Extract<Experiment,{kind:"center"}>={kind:"center",seed:zero,period:2,steps:32};
    const good=[1,0,0,0,1,0,0,0,0,1,0,1];
    expect(newtonRow(result(part(12,good)),e)[9]).toBe(1);
    expect(()=>newtonRow(result(part(12,[...good.slice(0,3),.01,...good.slice(4)])),e)).toThrow();
  });
});
