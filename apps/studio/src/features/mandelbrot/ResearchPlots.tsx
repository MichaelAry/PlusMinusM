import {useEffect,useRef,type RefObject} from "react";
import type {Complex,Experiment} from "../../api/dynamics";
import {makeLut,recolor,type Palette} from "./palettes";
import {finiteLabel,unavailable,orbitHeaders} from "./researchData";

export function OrbitPlot({rows,index,onSelect}:{rows:number[][];index:number;onSelect:(i:number)=>void}){
  const extent=Math.max(2.2,...rows.map(p=>Math.max(Math.abs(p[1]),Math.abs(p[2]))))*1.05;
  const scale=130/extent, cx=175,cy=150;
  return <svg className="cdr-chart" viewBox="0 0 350 300" role="img" aria-label="Orbit on the complex plane">
    <rect width="350" height="300" fill="#101216"/>
    <path d="M15 150H335M175 15V285" stroke="#424951"/>
    <circle cx={cx} cy={cy} r={2*scale} fill="none" stroke="#6b737d" strokeDasharray="4 4"/>
    <text x="330" y="144" textAnchor="end">Re</text><text x="182" y="17">Im</text>
    <polyline points={rows.map(p=>[cx+p[1]*scale,cy-p[2]*scale].join(",")).join(" ")} fill="none" stroke="#c3a16e" strokeOpacity=".7"/>
    {rows.map((p,i)=><circle key={i} cx={cx+p[1]*scale} cy={cy-p[2]*scale} r={i===index?5:2.5}
      fill={p[9]===1?"#ef7468":i===index?"#ffffff":"#c3a16e"} onClick={()=>onSelect(i)}><title>{"n="+i+"; "+p[1]+", "+p[2]+"i"}</title></circle>)}
    <text x="12" y="289">Dashed circle: |z|=2 (reference)</text>
  </svg>;
}
export function OrbitLine({rows,index,field,onSelect}:{rows:number[][];index:number;field:number;onSelect:(i:number)=>void}){
  const valid=(r:number[])=>r[field]!==unavailable&&!(field===8&&r[field]===-1)&&!(field===4&&r[3]===0);
  const a=rows.filter(valid).map(r=>r[field]);
  if(!a.length)return <p className="cdr-note">No defined samples for this quantity.</p>;
  let lo=Math.min(...a),hi=Math.max(...a);
  if(lo===hi){lo-=1;hi+=1;}
  const x=(i:number)=>52+i*478/Math.max(1,rows.length-1);
  const y=(v:number)=>194-(v-lo)*174/(hi-lo);
  let d="",pen=false;
  rows.forEach((r,i)=>{
    if(!valid(r)){pen=false;return;}
    d+=(pen?" L":" M")+x(i)+" "+y(r[field]);pen=true;
  });
  return <svg className="cdr-chart" viewBox="0 0 550 226" role="img" aria-label={orbitHeaders[field]+" by iteration"}>
    <rect width="550" height="226" fill="#101216"/>
    {[0,1,2,3,4].map(i=><g key={i}><line x1="52" x2="530" y1={20+i*43.5} y2={20+i*43.5} stroke="#333a42"/><text x="46" y={24+i*43.5} textAnchor="end">{(hi-(hi-lo)*i/4).toPrecision(3)}</text></g>)}
    <path d="M52 20V194H530" stroke="#59616b" fill="none"/><path d={d} stroke="#c3a16e" strokeWidth="1.5" fill="none"/>
    <line x1={x(index)} x2={x(index)} y1="20" y2="194" stroke="#e8e8e8" strokeDasharray="3 3"/>
    {valid(rows[index])&&<circle cx={x(index)} cy={y(rows[index][field])} r="4" fill="#f3f3f3"/>}
    <text x="52" y="213">0</text><text x="530" y="213" textAnchor="end">{rows.length-1}</text>
    <text x="291" y="213" textAnchor="middle">iteration n</text>
    <rect x="52" y="20" width="478" height="174" fill="transparent" onClick={e=>{
      const b=e.currentTarget.getBoundingClientRect();const n=Math.round((e.clientX-b.left)/Math.max(1,b.width)*(rows.length-1));
      onSelect(Math.max(0,Math.min(rows.length-1,n)));
    }}/>
  </svg>;
}
export function ReturnPlot({rows,index,onSelect}:{rows:number[][];index:number;onSelect:(i:number)=>void}){
  const top=Math.max(2,...rows.map(r=>r[3])),scale=220/top;
  return <svg className="cdr-chart" viewBox="0 0 300 270" role="img" aria-label="Return map of orbit moduli">
    <rect width="300" height="270" fill="#101216"/><path d="M40 20V240H260M40 240L260 20" fill="none" stroke="#59616b" strokeDasharray="3 3"/>
    {rows.slice(0,-1).map((p,i)=><circle key={i} cx={40+p[3]*scale} cy={240-rows[i+1][3]*scale} r={i===index?4.5:2.2} fill={i===index?"#fff":"#c3a16e"} onClick={()=>onSelect(i)}><title>{"n="+i}</title></circle>)}
    <text x="150" y="258" textAnchor="middle">|zₙ|</text><text transform="translate(16 130) rotate(-90)" textAnchor="middle">|zₙ₊₁|</text>
  </svg>;
}
export function JuliaImage({values,experiment:e,c,palette,onPick}:{values:Uint16Array;experiment:Extract<Experiment,{kind:"julia"}>;c:Complex;palette:Palette;onPick:(z:Complex)=>void}){
  const canvas=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const ctx=canvas.current?.getContext("2d");if(!ctx)return;
    const rgba=recolor(values,makeLut(palette,e.limit+1));
    ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba),e.width,e.height),0,0);
  },[values,e,palette]);
  return <figure className="cdr-julia">
    <figcaption>c = {c.re.toPrecision(8)} {c.im<0?"−":"+"} {Math.abs(c.im).toPrecision(8)}i</figcaption>
    <canvas ref={canvas} width={e.width} height={e.height} aria-label="Filled Julia set finite escape image" onClick={ev=>{
      const b=ev.currentTarget.getBoundingClientRect();if(!b.width||!b.height)return;
      const x=Math.min(e.width-1,Math.max(0,Math.floor((ev.clientX-b.left)/b.width*e.width)));
      const y=Math.min(e.height-1,Math.max(0,Math.floor((ev.clientY-b.top)/b.height*e.height)));
      onPick({re:e.center.re+(x+.5-e.width/2)*e.scale,im:e.center.im-(y+.5-e.height/2)*e.scale});
    }}/>
    <small>Click a pixel center to inspect its initial state z₀. Zero escape index is unresolved.</small>
  </figure>;
}
export function BifurcationPlot({rows,e,onPick}:{rows:number[][];e:Extract<Experiment,{kind:"bifurcation"}>;onPick:(c:number)=>void}){
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const ctx=ref.current?.getContext("2d");if(!ctx)return;
    const w=1000,h=560,left=64,right=980,top=24,bottom=374,lyTop=414,lyBottom=520;
    const x=(c:number)=>left+(c-e.min)/(e.max-e.min)*(right-left);
    const y=(v:number)=>bottom-(v+2)/4*(bottom-top);
    ctx.fillStyle="#101216";ctx.fillRect(0,0,w,h);ctx.font="12px monospace";
    ctx.strokeStyle="#39414a";ctx.fillStyle="#b4bbc3";
    for(let i=0;i<=4;i++){
      const v=-2+i;ctx.beginPath();ctx.moveTo(left,y(v));ctx.lineTo(right,y(v));ctx.stroke();ctx.fillText(String(v),34,y(v)+4);
    }
    for(let i=0;i<=5;i++){
      const c=e.min+(e.max-e.min)*i/5;const px=x(c);ctx.fillText(c.toFixed(5),px-23,396);
    }
    ctx.fillText("xₙ",15,19);ctx.fillText("real parameter c",w/2-65,396);
    ctx.fillStyle="rgba(215,176,112,.35)";
    for(const row of rows)if(row[2]===1)ctx.fillRect(x(row[0]),y(row[1]),1.5,1.5);
    const final=rows.filter((_,i)=>i%e.keep===e.keep-1);
    let lo=Math.min(-1,...final.filter(p=>p[2]===1&&p[3]!==unavailable).map(p=>p[3]));
    const hi=Math.max(1,...final.filter(p=>p[2]===1&&p[3]!==unavailable).map(p=>p[3]));
    lo=Math.max(-20,lo);
    const ly=(v:number)=>lyBottom-(Math.max(lo,v)-lo)/(hi-lo)*(lyBottom-lyTop);
    ctx.strokeStyle="#59616b";ctx.beginPath();ctx.moveTo(left,ly(0));ctx.lineTo(right,ly(0));ctx.stroke();
    ctx.fillStyle="#b4bbc3";ctx.fillText("λ",23,lyTop);ctx.fillText(lo.toPrecision(3),12,lyBottom);ctx.fillText(hi.toPrecision(3),12,lyTop+9);
    ctx.strokeStyle="#82a8ca";ctx.beginPath();let pen=false;
    for(const p of final){if(p[2]!==1||p[3]===unavailable){pen=false;continue;}if(pen)ctx.lineTo(x(p[0]),ly(p[3]));else ctx.moveTo(x(p[0]),ly(p[3]));pen=true;}
    ctx.stroke();ctx.fillText("Finite-time mean log |2x| after burn-in; gaps = undefined",left,546);
  },[rows,e]);
  return <canvas className="cdr-bif" width={1000} height={560} ref={ref} aria-label="Real quadratic bifurcation diagram and finite-time Lyapunov curve" onClick={ev=>{
    const b=ev.currentTarget.getBoundingClientRect();const x=(ev.clientX-b.left)/b.width*1000;
    if(x>=64&&x<=980)onPick(e.min+(x-64)/916*(e.max-e.min));
  }}/>;
}
export function OrbitTable({rows,index,onSelect,tableRef}:{rows:number[][];index:number;onSelect:(n:number)=>void;tableRef:RefObject<HTMLDivElement|null>}){
  useEffect(()=>{const el=tableRef.current?.querySelector<HTMLTableRowElement>('tr[data-index="'+index+'"]');el?.scrollIntoView({block:"nearest"});},[index,tableRef]);
  return <div ref={tableRef} className="cdr-table"><table><thead><tr>{orbitHeaders.map(h=><th key={h}>{h}</th>)}</tr></thead>
    <tbody>{rows.map((r,i)=><tr key={i} data-index={i} className={index===i?"selected":""} onClick={()=>onSelect(i)}>{r.map((v,j)=><td key={j}>{j===0?<button onClick={()=>onSelect(i)}>{i}</button>:j===9?v?"Yes":"No":j===4&&r[3]===0?"undefined":j===8&&v===-1?"—":finiteLabel(v)}</td>)}</tr>)}</tbody></table></div>;
}
