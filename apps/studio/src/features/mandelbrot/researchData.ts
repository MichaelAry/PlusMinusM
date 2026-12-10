import type {Experiment,ResearchResult,ResearchPart} from "../../api/dynamics";
export const unavailable=-1_000_000;
export const orbitHeaders=["n","Re(z)","Im(z)","|z|","arg(z)","Step","ln|dz/dc|","Finite-time λ","Lag residual","Escaped"] as const;
export const newtonHeaders=["Status","Root Re","Root Im","Residual","Derivative Re","Derivative Im","Multiplier Re","Multiplier Im","|Multiplier|","Candidate period","Newton steps","Stability"] as const;
export const statuses=["Iteration budget exhausted","Converged","Singular derivative","Escaping/invalid trial orbit","Line search stalled"];
export const stabilities=["Not classified","Superattracting (machine zero)","Attracting","Near-neutral (numerical band)","Repelling"];
export function rows(part:ResearchPart,stride:number):number[][]{
  if(part.stride!==stride||!part.values.length||part.values.length%stride||!part.values.every(Number.isFinite))throw Error("Invalid research rows");
  return Array.from({length:part.values.length/stride},(_,i)=>part.values.slice(i*stride,(i+1)*stride));
}
export function orbitRows(r:ResearchResult,e:Extract<Experiment,{kind:"orbit"}>):number[][]{
  if(r.parts.length!==1)throw Error("Invalid orbit part count");
  const a=rows(r.parts[0],10);
  if(a.length>e.limit+1||a[0][1]!==e.z0.re||a[0][2]!==e.z0.im||
    a.some((p,i)=>p[0]!==i||p[3]<0||p[5]<0||(p[9]!==0&&p[9]!==1)||(p[9]===1&&i!==a.length-1))||
    (a.at(-1)?.[9]===0&&a.length!==e.limit+1))throw Error("Incomplete orbit");
  return a;
}
export function juliaPlanes(r:ResearchResult,e:Extract<Experiment,{kind:"julia"}>):Uint16Array[]{
  const n=e.compare?2:1,planes=Array.from({length:n},()=>new Uint16Array(e.width*e.height));
  const seen=Array.from({length:n},()=>new Uint8Array(e.width*e.height));
  for(const p of r.parts){
    const b=p.bounds;
    if(![b.plane,b.x,b.y,b.width,b.height].every(Number.isInteger)||b.plane<0||b.plane>=n||b.x<0||b.y<0||
      b.width<1||b.height<1||b.width>40||b.height>40||b.x+b.width>e.width||b.y+b.height>e.height||
      p.stride!==1||p.values.length!==b.width*b.height)throw Error("Invalid Julia tile");
    for(let y=0;y<b.height;y++)for(let x=0;x<b.width;x++){
      const i=(b.y+y)*e.width+b.x+x,v=p.values[y*b.width+x];
      if(seen[b.plane][i]||!Number.isInteger(v)||v<0||v>e.limit+1)throw Error("Overlapping or invalid Julia sample");
      seen[b.plane][i]=1;planes[b.plane][i]=v;
    }
  }
  if(seen.some(a=>a.some(v=>!v)))throw Error("Incomplete Julia image");
  return planes;
}
export function bifurcationRows(r:ResearchResult,e:Extract<Experiment,{kind:"bifurcation"}>):number[][]{
  const columns:Array<number[][]|undefined>=Array(e.columns).fill(undefined);
  for(const p of r.parts){
    const b=p.bounds,a=rows(p,4);
    if(b.plane!==0||b.y!==0||!Number.isInteger(b.x)||!Number.isInteger(b.width)||b.x<0||b.width<1||
      b.x+b.width>e.columns||b.height!==e.keep||a.length!==b.width*e.keep)throw Error("Invalid bifurcation tile");
    for(let k=0;k<b.width;k++){
      const c=a.slice(k*e.keep,(k+1)*e.keep);
      if(columns[b.x+k]||c.some(v=>v[0]!==c[0][0]||v[0]<e.min-1e-12||v[0]>e.max+1e-12||
        Math.abs(v[1])>2||(v[2]!==0&&v[2]!==1)))throw Error("Invalid bifurcation column");
      columns[b.x+k]=c;
    }
  }
  if(columns.some(c=>c===undefined))throw Error("Incomplete bifurcation columns");
  return columns.flatMap(c=>c!);
}
export function newtonRow(r:ResearchResult,e:Extract<Experiment,{kind:"cycle"|"center"}>):number[]{
  if(r.parts.length!==1)throw Error("Invalid Newton part count");
  const a=rows(r.parts[0],12);
  if(a.length!==1)throw Error("Invalid Newton row count");
  const p=a[0];
  if(!Number.isInteger(p[0])||p[0]<0||p[0]>4||p[3]<0||!Number.isInteger(p[9])||p[9]<0||p[9]>e.period||
    !Number.isInteger(p[10])||p[10]<0||p[10]>e.steps||!Number.isInteger(p[11])||p[11]<0||p[11]>4||
    (p[0]===1&&(p[3]>=1e-12||p[9]===0||p[11]===0)))throw Error("Invalid Newton result");
  return p;
}
export function finiteLabel(n:number):string{
  return n===unavailable?"undefined / log(0)":n.toPrecision(8);
}
