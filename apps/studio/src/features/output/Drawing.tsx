import {useEffect, useMemo, useRef, useState} from "react";
import type {ThreadPlot} from "../../api/contracts";
import {drawingData} from "./drawing";

const color = (id:number) => `hsl(${(id * 137.508) % 360} 76% 68%)`;
export default function Drawing({plot}:{plot:ThreadPlot}) {
  const data = useMemo(()=>drawingData(plot.events),[plot]);
  const [thread, setThread] = useState(-1);
  const strokes = useMemo(()=>thread < 0 ? data.strokes : data.strokes.filter(s=>s.thread===thread),[data,thread]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const paint = useRef<(n:number)=>void>(()=>{});
  const [at,setAt] = useState(0);
  const [playing,setPlaying] = useState(true);
  const [speed,setSpeed] = useState(1);
  const total = strokes.length;
  useEffect(()=>{
    const el = canvas.current!, ctx = el.getContext("2d")!;
    let drawn = 0, target = 0;
    const {left,right,top,bottom} = data;
    function draw(n:number) {
      target = n;
      const w=el.clientWidth, h=el.clientHeight;
      if (!w || !h) return;
      if (drawn > n) { ctx.clearRect(0,0,w,h); drawn=0; }
      const x=(a:number)=>12+(w-24)*(left===right?.5:(a-left)/(right-left));
      const y=(a:number)=>12+(h-24)*(bottom===top?.5:(top-a)/(top-bottom));
      for (;drawn<n;drawn++) {
        const s=strokes[drawn];
        ctx.strokeStyle=ctx.fillStyle=color(s.thread);
        if(s.x===s.x2 && s.y===s.y2) ctx.fillRect(x(s.x)-1.5,y(s.y)-1.5,3,3);
        else {
          ctx.beginPath();ctx.moveTo(x(s.x),y(s.y));ctx.lineTo(x(s.x2),y(s.y2));ctx.stroke();
        }
      }
    }
    const observer=new ResizeObserver(()=>{
      const ratio=Math.min(2,window.devicePixelRatio || 1);
      el.width=Math.round(el.clientWidth*ratio);el.height=Math.round(el.clientHeight*ratio);
      ctx.scale(ratio,ratio);ctx.lineWidth=1.5;drawn=0;draw(target);
    });
    observer.observe(el);
    paint.current=draw;
    return ()=>observer.disconnect();
  },[data,strokes]);
  useEffect(()=>paint.current(at),[at,strokes]);
  useEffect(()=>{
    if (!playing) return;
    const timer=setInterval(()=>setAt(n=>Math.min(total,n+Math.ceil(total*speed/180))),33);
    return ()=>clearInterval(timer);
  },[playing,speed,total]);
  useEffect(()=>{if(at>=total)setPlaying(false);},[at,total]);
  return <section className="thread-plot">
    <div>
      <button onClick={()=>{if(at===total)setAt(0);setPlaying(!playing);}}>{playing?"Pause":at===total?"Replay":"Play"}</button>
      <button onClick={()=>{setAt(total);setPlaying(false);}}>Finish</button>
      <select aria-label="Drawing speed" value={speed} onChange={e=>setSpeed(+e.target.value)}>
        {[.25,1,4,16].map(s=><option key={s} value={s}>{s}×</option>)}
      </select>
      <input type="range" min={0} max={total} value={at} aria-label="Drawing event"
        onChange={e=>{setPlaying(false);setAt(+e.target.value);}}/>
      <span>{at} / {total} events · {data.counts.length} drawing / {plot.threads} VM threads</span>
      {plot.truncated&&<strong>Event limit reached</strong>}
    </div>
    <canvas ref={canvas} aria-label="Recorded drawing in VM event order"/>
    <div>x [{data.left}, {data.right}] · y [{data.bottom}, {data.top}] · Replay by event order</div>
    <div className="thread-legend">
      {[[-1,plot.events.length],...data.counts].map(([id,count])=>
        <button key={id} aria-pressed={thread===id} style={{color:id<0?"inherit":color(id)}}
          onClick={()=>{setThread(id);setAt(count);setPlaying(false);}}>
          {id<0?"All":"Thread "+id} · {count}
        </button>)}
    </div>
  </section>;
}
