//! Advanced render transport: PM computes all scientific fields; Rust validates
//! and streams bounded f32 presentation tiles. No orbit math in the host.
use crate::{ensure_native_fresh, mandelbrot, mandelbrot_tiles, process, StudioState};
use serde::{Deserialize, Serialize};
use std::{io::Write, path::PathBuf, sync::Arc, time::Instant};
use tauri::{ipc::Channel, AppHandle, State};
use tauri_plugin_dialog::DialogExt;
use tokio::task::JoinSet;
use tokio_util::sync::CancellationToken;

const SOURCE: &str = include_str!("../../../../examples/mandelbrot_advanced.pm");
const MAX_SAMPLES: u64 = 2_100_000;
const MAX_PNG_BYTES: usize = 16 * 1024 * 1024;
const INVALID_DISTANCE: f64 = -1_000_000.0;

#[derive(Clone, Deserialize)]
pub struct AdvancedRequest {
    pub job_id: String,
    pub width: u32,
    pub height: u32,
    pub center_re: f64,
    pub center_im: f64,
    pub pixel_scale: f64,
    pub max_iter: u32,
    pub samples: u32, // subpixels per side (1, 2, 3, 4)
    pub workers: usize,
    pub trap_kind: u32,
    pub trap_re: f64,
    pub trap_im: f64,
    pub trap_radius: f64,
}
fn validate(r:&AdvancedRequest)->Result<(),String>{
    if !(1..=4096).contains(&r.width)||!(1..=4096).contains(&r.height)||
        !(1..=4).contains(&r.samples)||!(1..=8).contains(&r.workers)||
        !(32..=1024).contains(&r.max_iter)||!(1..=3).contains(&r.trap_kind)||
        u64::from(r.width)*u64::from(r.height)*u64::from(r.samples).pow(2)>MAX_SAMPLES {
        return Err("Advanced render exceeds geometry or sample budget".into());
    }
    for value in [r.center_re,r.center_im,r.trap_re,r.trap_im]{
        if !value.is_finite()||value.abs()>1e6||(value!=0.0&&value.abs()<1e-290){
            return Err("Invalid complex coordinate".into());
        }
    }
    let floor=8.0*f64::EPSILON*1.0_f64.max(r.center_re.abs()).max(r.center_im.abs());
    if !r.pixel_scale.is_finite()||r.pixel_scale>1.0||r.pixel_scale/f64::from(r.samples)<floor||
        !r.trap_radius.is_finite()||!(0.000001..=1e6).contains(&r.trap_radius){
        return Err("Invalid scale, precision or trap radius".into());
    }
    process::validate_request(&process::RunRequest{job_id:r.job_id.clone(),source:"print(0);".into(),mode:process::RunMode::Run,timeout_ms:120_000})
}
#[derive(Clone,Copy,Debug,Serialize)]
struct Tile {x:u32,y:u32,width:u32,height:u32}
fn plan(r:&AdvancedRequest)->Vec<Tile>{
    // Tile size divisible by the sampling factor so all samples of an output
    // pixel arrive together. Every PM series has <= 8000 values.
    let side=(40/r.samples)*r.samples;
    let w=r.width*r.samples;
    let h=r.height*r.samples;
    let mut tiles=Vec::new();
    for y in (0..h).step_by(side as usize){
        for x in (0..w).step_by(side as usize){
            tiles.push(Tile{x,y,width:side.min(w-x),height:side.min(h-y)});
        }
    }
    tiles.sort_by_key(|t|{
        let dx=i64::from(2*t.x+t.width)-i64::from(w);
        let dy=i64::from(2*t.y+t.height)-i64::from(h);
        dx*dx+dy*dy
    });
    tiles
}
fn source(r:&AdvancedRequest,t:Tile)->String{
    format!("mba_width={};mba_height={};mba_center_re={};mba_center_im={};mba_scale={};mba_samples={};mba_limit={};mba_x={};mba_y={};mba_tw={};mba_th={};mba_trap_kind={};mba_trap_re={};mba_trap_im={};mba_trap_radius={};\n{}",
        r.width,r.height,mandelbrot::decimal(r.center_re),mandelbrot::decimal(r.center_im),
        mandelbrot::decimal(r.pixel_scale),r.samples,r.max_iter,t.x,t.y,t.width,t.height,
        r.trap_kind,mandelbrot::decimal(r.trap_re),mandelbrot::decimal(r.trap_im),mandelbrot::decimal(r.trap_radius),SOURCE)
}
const ALPHABET:&[u8;64]=b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
fn encode(data:&[u8])->String{
    let mut out=String::with_capacity(data.len().div_ceil(3)*4);
    for c in data.chunks(3){
        let a=c[0];let b=c.get(1).copied().unwrap_or(0);let d=c.get(2).copied().unwrap_or(0);
        out.push(ALPHABET[(a>>2) as usize] as char);
        out.push(ALPHABET[(((a&3)<<4)|(b>>4)) as usize] as char);
        out.push(if c.len()>1{ALPHABET[(((b&15)<<2)|(d>>6)) as usize] as char}else{'='});
        out.push(if c.len()>2{ALPHABET[(d&63) as usize] as char}else{'='});
    }
    out
}
fn field_bytes(report:&serde_json::Value,t:Tile,limit:u32)->Result<Vec<u8>,String>{
    if report["ok"]!=true{return Err(report["error"].as_str().unwrap_or("PM failed").into());}
    let s=&report["series"];
    if s["version"].as_u64()!=Some(1)||s["stride"].as_u64()!=Some(5)||!report["raster"].is_null(){
        return Err("Invalid advanced field schema".into());
    }
    let count=t.width as usize*t.height as usize*5;
    let rows=s["values"].as_array().filter(|v|v.len()==count).ok_or("Invalid advanced field count")?;
    let mut bytes=Vec::with_capacity(count*4);
    for row in rows.chunks_exact(5){
        let mut a=[0.0;5];
        for (i,n) in row.iter().enumerate(){a[i]=n.as_f64().filter(|v|v.is_finite()).ok_or("Nonfinite field")?;}
        let [n,smooth,dist,trap,period]=a;
        let lim=f64::from(limit);
        if n<0.0||n>lim||n.fract()!=0.0||period<0.0||period>lim||period.fract()!=0.0||
            !(-32.0..=lim+4.0).contains(&smooth)||
            !(0.0..=1e8).contains(&trap)||
            (dist!=INVALID_DISTANCE&&!(-1e5..=1e5).contains(&dist))||
            (n==0.0&&(smooth!=0.0||dist!=INVALID_DISTANCE))||(n>0.0&&period!=0.0){
            return Err("Invalid advanced field domain".into());
        }
        for n in a {bytes.extend_from_slice(&(n as f32).to_le_bytes());}
    }
    Ok(bytes)
}
#[derive(Clone,Serialize)]
pub(crate) struct Chunk{
    job_id:String,
    tile:Tile,
    // f32-le, stride 5, row-major. The conversion is presentation precision,
    // not the arithmetic precision used by PM.
    data:String,
    done:usize,
    total:usize,
}
#[derive(Clone,Serialize)]
pub struct AdvancedStats{
    job_id:String,
    tiles:usize,
    samples:u64,
    wall_ms:f64,
    vm_ms_sum:f64,
    compile_ms_sum:f64,
}
#[derive(Clone,Serialize)]
#[serde(tag="kind",rename_all="snake_case")]
pub enum Message { Tile{chunk:Chunk}, Finished{stats:AdvancedStats} }
async fn execute(r:Arc<AdvancedRequest>,t:Tile,path:PathBuf,token:CancellationToken)->Result<(Tile,String,f64,f64),String>{
    let permit=tokio::select!{
        _=token.cancelled()=>return Err("Canceled".into()),
        p=mandelbrot_tiles::slots().acquire()=>p.map_err(|_|"Worker slots closed")?,
    };
    if token.is_cancelled(){return Err("Canceled".into());}
    let response=process::execute_with_executable(path,process::RunRequest{
        job_id:r.job_id.clone(),source:source(&r,t),mode:process::RunMode::Run,timeout_ms:120_000
    },token).await?;
    drop(permit);
    let bytes=field_bytes(&response.report,t,r.max_iter)?;
    Ok((t,encode(&bytes),response.report["metrics"]["execute_ms"].as_f64().unwrap_or(0.0),
        response.report["metrics"]["compile_ms"].as_f64().unwrap_or(0.0)))
}

#[tauri::command]
pub async fn render_mandelbrot_advanced(app:AppHandle,state:State<'_,StudioState>,request:AdvancedRequest,
    channel:Channel<Message>)->Result<AdvancedStats,String>{
    validate(&request)?;
    ensure_native_fresh(&state)?;
    let path=process::resolve_native(&app,"plusminus_runner")?;
    let r=Arc::new(request);
    let plan=plan(&r);
    let total=plan.len();
    let mut queue=plan.into_iter();
    let token=state.tasks.register(&r.job_id,"mandelbrot-advanced",total)?;
    let batch=token.child_token();
    let mut running=JoinSet::new();
    let spawn=|set:&mut JoinSet<Result<(Tile,String,f64,f64),String>>,tile:Tile|{
        set.spawn(execute(r.clone(),tile,path.clone(),batch.clone()));
    };
    let start=Instant::now();
    for _ in 0..r.workers.min(mandelbrot_tiles::worker_cap()){
        if let Some(t)=queue.next(){spawn(&mut running,t);}
    }
    let mut done=0;
    let mut vm=0.0;
    let mut compile=0.0;
    let mut error=None;
    while let Some(join)=running.join_next().await{
        match join{
            Ok(Ok((tile,data,vm_ms,compile_ms))) if error.is_none()&&!token.is_cancelled()=>{
                done+=1;vm+=vm_ms;compile+=compile_ms;
                let sent=state.tasks.advance(&r.job_id,true).and_then(|_|channel.send(Message::Tile{
                    chunk:Chunk{job_id:r.job_id.clone(),tile,data,done,total}
                }).map_err(|e|e.to_string()));
                if let Err(e)=sent{error=Some(e);batch.cancel();continue;}
                if let Some(t)=queue.next(){spawn(&mut running,t);}
            }
            Ok(Ok(_))=>{},
            Ok(Err(e))=>{
                if error.is_none()&&!token.is_cancelled(){let _=state.tasks.advance(&r.job_id,false);error=Some(e);}
                batch.cancel();
            }
            Err(e)=>{
                if error.is_none()&&!token.is_cancelled(){error=Some(e.to_string());}
                batch.cancel();
            }
        }
    }
    let canceled=token.is_cancelled();
    if canceled{error=Some("Canceled by user".into());}
    if error.is_none()&&done!=total{error=Some("Incomplete advanced render".into());}
    let stats=AdvancedStats{job_id:r.job_id.clone(),tiles:total,
        samples:u64::from(r.width)*u64::from(r.height)*u64::from(r.samples).pow(2),
        wall_ms:start.elapsed().as_secs_f64()*1000.0,vm_ms_sum:vm,compile_ms_sum:compile};
    if error.is_none(){
        if let Err(e)=channel.send(Message::Finished{stats:stats.clone()}){error=Some(e.to_string());}
    }
    state.tasks.complete(&r.job_id,None,canceled,error.clone());
    if let Some(e)=error{return Err(e);}
    Ok(stats)
}

#[tauri::command]
pub fn mandelbrot_advanced_source()->&'static str{SOURCE}

// Validate bounded PNG from the canvas, then prompt for a destination in the
// native OS dialog. No caller-supplied path, generic write capability or URL.
fn decode_png(data:&str)->Result<Vec<u8>,String>{
    if data.is_empty()||data.len()>MAX_PNG_BYTES.div_ceil(3)*4||data.len()%4!=0{
        return Err("Invalid PNG size".into());
    }
    let val=|c:u8|ALPHABET.iter().position(|&x|x==c).map(|n|n as u8).ok_or("Invalid PNG Base64");
    let mut out=Vec::with_capacity(data.len()/4*3);
    let blocks=data.as_bytes().chunks_exact(4);
    let last=blocks.len()-1;
    for (i,c) in blocks.enumerate(){
        let a=val(c[0])?;let b=val(c[1])?;
        out.push((a<<2)|(b>>4));
        if c[2]==b'='{
            if i!=last||c[3]!=b'='||b&15!=0{return Err("Invalid PNG Base64 padding".into());}
        }else{
            let d=val(c[2])?;out.push((b<<4)|(d>>2));
            if c[3]==b'='{
                if i!=last||d&3!=0{return Err("Invalid PNG Base64 padding".into());}
            }else{out.push((d<<6)|val(c[3])?);}
        }
    }
    if out.len()<45||out.len()>MAX_PNG_BYTES||!out.starts_with(b"\x89PNG\r\n\x1a\n")||
        out[8..16]!=*b"\0\0\0\rIHDR"||!out.ends_with(b"\0\0\0\0IEND\xaeB\x60\x82"){
        return Err("Invalid PNG container".into());
    }
    let w=u32::from_be_bytes(out[16..20].try_into().unwrap());
    let h=u32::from_be_bytes(out[20..24].try_into().unwrap());
    if !(1..=4096).contains(&w)||!(1..=4096).contains(&h)||u64::from(w)*u64::from(h)>MAX_SAMPLES{
        return Err("PNG dimensions exceed render budget".into());
    }
    Ok(out)
}

#[tauri::command]
pub async fn save_mandelbrot_png(app:AppHandle,data:String)->Result<Option<String>,String>{
    tauri::async_runtime::spawn_blocking(move||{
        let bytes=decode_png(&data)?;
        let Some(file)=app.dialog().file().add_filter("PNG image",&["png"])
            .set_file_name("mandelbrot.png").blocking_save_file() else{return Ok(None);};
        let path=file.into_path().map_err(|e|e.to_string())?;
        if !path.extension().and_then(|s|s.to_str()).is_some_and(|s|s.eq_ignore_ascii_case("png")){
            return Err("Choose a filename ending in .png".into());
        }
        // No extension rewrite after the dialog's overwrite confirmation.
        if path.symlink_metadata().is_ok_and(|m|m.file_type().is_symlink()){
            return Err("Refusing to overwrite a symbolic link".into());
        }
        let parent=path.parent().ok_or("Invalid save location")?;
        let mut temp=tempfile::NamedTempFile::new_in(parent).map_err(|e|e.to_string())?;
        temp.write_all(&bytes).map_err(|e|e.to_string())?;
        temp.as_file().sync_all().map_err(|e|e.to_string())?;
        temp.persist(&path).map_err(|e|e.error.to_string())?;
        Ok(Some(path.to_string_lossy().into_owned()))
    }).await.map_err(|e|e.to_string())?
}

#[cfg(test)]
mod tests{
    use super::*;
    fn req()->AdvancedRequest{AdvancedRequest{job_id:"advanced-test".into(),width:81,height:63,
        center_re:-0.5,center_im:0.0,pixel_scale:0.02,max_iter:64,samples:3,workers:4,
        trap_kind:1,trap_re:0.0,trap_im:0.0,trap_radius:1.0}}
    #[test]
    fn sample_grid_is_complete_and_bounded(){
        let mut r=req();
        for s in 1..=4{
            r.samples=s;validate(&r).unwrap();
            let w=r.width*s;let h=r.height*s;let mut cover=vec![0u8;(w*h) as usize];
            for t in plan(&r){
                assert_eq!((t.x%s,t.y%s,t.width%s,t.height%s),(0,0,0,0));
                assert!(t.width*t.height*5<=8192);
                for y in t.y..t.y+t.height{for x in t.x..t.x+t.width{cover[(y*w+x) as usize]+=1;}}
            }
            assert!(cover.iter().all(|n|*n==1));
        }
        r.width=1920;r.height=1080;r.samples=2;assert!(validate(&r).is_err());
        r.samples=1;assert!(validate(&r).is_ok());
    }
    #[test]
    fn field_validation_and_endianness(){
        let t=Tile{x:0,y:0,width:1,height:1};
        let mut report=serde_json::json!({"ok":true,"series":{"version":1,"stride":5,"values":[3,3.2,-2.0,0.5,0]}});
        let bytes=field_bytes(&report,t,64).unwrap();
        assert_eq!(&bytes[..4],&3f32.to_le_bytes());
        assert_eq!(encode(&[1,2,3,4]),"AQIDBA==");
        report["series"]["values"][4]=serde_json::json!(1);
        assert!(field_bytes(&report,t,64).is_err());
        assert!(decode_png("AAAA").is_err());
    }
}
