import { useCallback,useEffect,useRef } from "react";
import { Channel } from "@tauri-apps/api/core";
import { native } from "../../api/native";
import type { AdvancedRequest,AdvancedStats,AdvancedMessage,AdvancedChunk } from "../../api/visualization";
type Job={id:string;done:Promise<void>;stopping:boolean};

// One advanced render per panel. Ordered Tauri channel avoids broadcasting
// fields or duplicating the full image in the terminal invoke response.
export function useAdvancedLane(){
  const generation=useRef(0),active=useRef<Job|null>(null);
  const stop=useCallback((job:Job)=>{
    if(job.stopping)return;job.stopping=true;
    void(async()=>{while(active.current===job){
      try{if(await native.cancelRun(job.id))return;}catch{/* registration race */}
      await new Promise(resolve=>setTimeout(resolve,80));
    }})();
  },[]);
  const cancel=useCallback(()=>{generation.current++;if(active.current)stop(active.current);},[stop]);
  const submit=useCallback(async(request:Omit<AdvancedRequest,"job_id">,
    onTile:(tile:AdvancedChunk)=>void,onDone:(stats:AdvancedStats)=>void,onError:(error:string)=>void)=>{
    const current=++generation.current,old=active.current;
    if(old){stop(old);await old.done;}
    if(current!==generation.current)return;
    const id="mandelbrot-advanced-"+crypto.randomUUID();
    let fail:string|null=null,terminal:AdvancedStats|null=null;
    let resolveTerminal:()=>void=()=>{};
    const finished=new Promise<void>(resolve=>{resolveTerminal=resolve;});
    const channel=new Channel<AdvancedMessage>();
    channel.onmessage=message=>{
      if(current!==generation.current||fail)return;
      try{
        if(message.kind==="tile"){
          if(message.chunk.job_id!==id)throw Error("Mismatched advanced job");
          onTile(message.chunk);
        }else if(message.kind==="finished"){
          if(message.stats.job_id!==id)throw Error("Mismatched advanced completion");
          terminal=message.stats;resolveTerminal();
        }else throw Error("Unknown advanced message");
      }catch(e){fail=String(e);resolveTerminal();const job=active.current;if(job?.id===id)stop(job);}
    };
    const done=(async()=>{
      try{
        const result=await native.renderMandelbrotAdvanced({...request,job_id:id},channel);
        if(current!==generation.current)return;
        // Invocation result and channel delivery can be scheduled separately.
        let timer:ReturnType<typeof setTimeout>|undefined;
        try{await Promise.race([finished,new Promise<void>((_,reject)=>{timer=setTimeout(()=>reject(Error("Incomplete advanced stream")),10000);})]);}
        finally{if(timer!==undefined)clearTimeout(timer);}
        if(current!==generation.current)return;
        if(fail)throw Error(fail);
        if(!terminal||result.job_id!==id)throw Error("Missing advanced completion");
        onDone(result);
      }catch(e){if(current===generation.current)onError(fail??String(e));}
      finally{channel.onmessage=()=>{};}
    })();
    active.current={id,done,stopping:false};
    await done;
    if(active.current?.id===id)active.current=null;
  },[stop]);
  useEffect(()=>cancel,[cancel]);
  return {submit,cancel};
}
