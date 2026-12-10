import { useEffect, useRef } from "react";
import type { SeriesPayload } from "../../api/visualization";
import type { ComplexPoint } from "./viewport";
export interface OrbitRow { n: number; re: number; im: number; modulus: number; escaped: boolean }
export function orbitRows(series: SeriesPayload, limit: number): OrbitRow[] {
  if (series.version !== 1 || series.stride !== 5 || series.values.length < 5 ||
      series.values.length % 5 || series.values.length > (limit+1)*5) throw Error("Invalid orbit series");
  const result: OrbitRow[] = [];
  for (let i=0; i<series.values.length; i+=5) {
    const [n,re,im,modulus,escaped] = series.values.slice(i,i+5);
    if (![n,re,im,modulus,escaped].every(Number.isFinite) || n !== i/5 || modulus < 0 ||
        (escaped!==0 && escaped!==1) || (escaped===1 && i+5!==series.values.length)) throw Error("Invalid orbit row");
    result.push({n,re,im,modulus,escaped:escaped===1});
  }
  if (result[0].re!==0 || result[0].im!==0 || result[0].modulus!==0 || result[0].escaped ||
      (!result.at(-1)?.escaped && result.length !== limit+1)) throw Error("Incomplete orbit");
  return result;
}
export function drawOrbit(ctx: CanvasRenderingContext2D, rows: OrbitRow[], count: number,
  map: (c: ComplexPoint) => { x: number; y: number }, selected: number) {
  const visible = rows.slice(0,count);
  ctx.save();
  ctx.lineWidth=1.5; ctx.strokeStyle="#efc379"; ctx.fillStyle="#efc379";
  for (let i=1;i<visible.length;i++) {
    const a=map(visible[i-1]),b=map(visible[i]);
    ctx.beginPath(); ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
    const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
    if(len>12){const t=.7,x=a.x+t*dx,y=a.y+t*dy,ux=dx/len,uy=dy/len;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-6*ux+3*uy,y-6*uy-3*ux);ctx.lineTo(x-6*ux-3*uy,y-6*uy+3*ux);ctx.closePath();ctx.fill();}
  }
  visible.forEach((row,i)=>{
    const p=map(row); const highlight=i===selected||row.escaped;
    ctx.fillStyle=row.escaped?"#ff6e62":highlight?"#ffffff":"#efc379";
    ctx.beginPath();ctx.arc(p.x,p.y,highlight?4:2.5,0,Math.PI*2);ctx.fill();
    if(highlight||i===0||i===visible.length-1){ctx.font="11px monospace";ctx.fillText(String(i),p.x+5,p.y-5);}
  });
  ctx.restore();
}
export function OrbitPanel({ rows, count, selected, onSelect }: {
  rows: OrbitRow[]; count: number; selected: number; onSelect: (n:number)=>void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const el=canvas.current;if(!el)return;
    const ctx=el.getContext("2d");if(!ctx)return;
    const draw=()=>{
      const rect=el.getBoundingClientRect();const dpr=el.ownerDocument.defaultView?.devicePixelRatio??1;
      const w=rect.width,h=rect.height;if(w<1||h<1)return;
      el.width=Math.round(w*dpr);el.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
      ctx.fillStyle="#111417";ctx.fillRect(0,0,w,h);
      const extent=Math.max(2,...rows.map(r=>Math.max(Math.abs(r.re),Math.abs(r.im))))*1.12;
      const scale=Math.min(w,h)/(2*extent);
      const map=(c:ComplexPoint)=>({x:w/2+c.re*scale,y:h/2-c.im*scale});
      ctx.strokeStyle="#4b535d";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(0,h/2);ctx.lineTo(w,h/2);ctx.moveTo(w/2,0);ctx.lineTo(w/2,h);ctx.stroke();
      ctx.beginPath();ctx.arc(w/2,h/2,2*scale,0,Math.PI*2);ctx.stroke();
      drawOrbit(ctx,rows,count,map,selected);
    };draw();const ro=new ResizeObserver(draw);ro.observe(el);return()=>ro.disconnect();
  },[rows,count,selected]);
  const end=rows.at(-1);
  return <>
    <canvas className="mb-orbit-canvas" ref={canvas} aria-label="Complex orbit and escape radius 2"/>
    <div className="mb-orbit-status">{end ? end.escaped ? "Escaped at n = "+end.n : "No escape detected through n = "+end.n : "No orbit computed"}</div>
    <div className="mb-orbit-table"><table><thead><tr><th>n</th><th>Re(z)</th><th>Im(z)</th><th>|z|</th></tr></thead><tbody>
      {rows.map(r=><tr key={r.n} className={r.n===selected?"selected":""} onClick={()=>onSelect(r.n)}>
        <td><button onClick={()=>onSelect(r.n)}>{r.n}</button></td><td>{r.re.toPrecision(6)}</td><td>{r.im.toPrecision(6)}</td><td>{r.modulus.toPrecision(6)}</td>
      </tr>)}
    </tbody></table></div>
  </>;
}
