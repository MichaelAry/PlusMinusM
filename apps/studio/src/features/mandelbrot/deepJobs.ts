import {useCallback,useEffect,useRef,useState} from "react";
import {Channel} from "@tauri-apps/api/core";
import {native} from "../../api/native";
import type {DeepRequest,DeepProgress,DeepResult} from "../../api/deepZoom";
type Job={id:string;done:Promise<void>;stopping:boolean};
export function useDeepJobs(){
  const generation=useRef(0),active=useRef<Job|null>(null);
  const [status,setStatus]=useState("Ready"),[busy,setBusy]=useState(false);
  const [progress,setProgress]=useState({done:0,total:0});
  const stop=useCallback((job:Job)=>{
    if(job.stopping)return;job.stopping=true;
    void(async()=>{while(active.current===job){
      try{if(await native.cancelRun(job.id))return;}catch{/* registration race */}
      await new Promise(resolve=>setTimeout(resolve,80));
    }})();
  },[]);
  const cancel=useCallback(()=>{generation.current++;if(active.current)stop(active.current);setStatus("Cancelled");setBusy(false);},[stop]);
  const run=useCallback(async(request:DeepRequest,onTile:(p:DeepProgress)=>void,onDone:(r:DeepResult)=>void)=>{
    const g=++generation.current,old=active.current;
    setBusy(true);setStatus(request.direct?"Direct fixed-point calculation":request.local_reference?"Tile-local references":"Calculating shared reference orbit");
    setProgress({done:0,total:0});
    if(old){stop(old);await old.done;}if(g!==generation.current)return;
    const id="deep-zoom-"+crypto.randomUUID(),channel=new Channel<DeepProgress>();let error:string|null=null;
    channel.onmessage=p=>{
      if(g!==generation.current||error)return;
      try{
        if(p.job_id!==id||!Number.isInteger(p.done)||!Number.isInteger(p.total)||p.done<1||p.done>p.total)throw Error("Invalid tile progress");
        onTile(p);setStatus("Rendering tiles");setProgress({done:p.done,total:p.total});
      }catch(e){error=String(e);const j=active.current;if(j?.id===id)stop(j);}
    };
    const done=(async()=>{
      try{
        const r=await native.renderDeepZoom(id,request,channel);
        if(g!==generation.current)return;
        if(error)throw Error(error);
        if(r.job_id!==id)throw Error("Mismatched deep zoom job");
        onDone(r);setProgress({done:r.tiles,total:r.tiles});setStatus("Ready");
      }catch(e){if(g===generation.current)setStatus("Error: "+(error??String(e)));}
      finally{channel.onmessage=()=>{};if(g===generation.current)setBusy(false);}
    })();
    active.current={id,done,stopping:false};await done;if(active.current?.id===id)active.current=null;
  },[stop]);
  useEffect(()=>()=>{generation.current++;if(active.current)stop(active.current);},[stop]);
  return {run,cancel,status,busy,progress};
}
