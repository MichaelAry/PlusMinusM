//! Exact decimal decoding and bounded orchestration. Limb arithmetic,
//! reference orbits, perturbation, series and BLA all execute in PlusMinus.
use crate::{ensure_native_fresh,mandelbrot,mandelbrot_tiles,process,StudioState};
use serde::{Deserialize,Serialize};
use std::{fmt::Write,path::PathBuf,sync::Arc,time::Instant};
use tauri::{ipc::Channel,AppHandle,State};
use tokio::task::JoinSet;
use tokio_util::sync::CancellationToken;

const SOURCE:&str=include_str!("../../../../examples/mandelbrot_deep_zoom.pm");
const MAX_PIXELS:u64=19_200;
const MAX_PRECISION:u32=4096;
#[derive(Clone,Debug,Deserialize)]
pub struct Request{
    job_id:String, center_re:String, center_im:String, scale:String,
    precision:u32,width:u32,height:u32,limit:u32,workers:usize,
    direct:bool,series:bool,bla:bool,verify:bool,local_reference:bool,
}
#[derive(Debug)]
struct Decimal{negative:bool,digits:Vec<u8>,point:i32}
fn parse_decimal(s:&str)->Result<Decimal,String>{
    if s.is_empty()||s.len()>MAX_PRECISION as usize+8||s.trim()!=s{return Err("Invalid decimal length or whitespace".into());}
    let (mantissa,exp)=if let Some((m,e))=s.split_once(['e','E']){
        let exp=e.parse::<i32>().map_err(|_|"Invalid decimal exponent")?;
        if !(-(MAX_PRECISION as i32)..=MAX_PRECISION as i32).contains(&exp){return Err("Decimal exponent outside resource budget".into());}
        (m,exp)
    }else{(s,0)};
    let (negative,m)=if let Some(m)=mantissa.strip_prefix('-'){(true,m)}
        else{(false,mantissa.strip_prefix('+').unwrap_or(mantissa))};
    let mut digits=Vec::new();let mut point=None;
    for ch in m.bytes(){
        if ch==b'.'&&point.is_none(){point=Some(digits.len() as i32);}
        else if ch.is_ascii_digit(){digits.push(ch-b'0');}
        else{return Err("Invalid decimal mantissa".into());}
    }
    if digits.is_empty(){return Err("Missing digits".into());}
    let point=point.unwrap_or(digits.len() as i32)+exp;
    Ok(Decimal{negative,digits,point})
}
fn encode_decimal(s:&str,precision:u32,max_integer:u32)->Result<Vec<i32>,String>{
    let d=parse_decimal(s)?;
    let f=(precision/4) as usize;
    let mut out=vec![0;f+2];
    out[0]=if d.negative{-1}else{1};
    for (i,&digit) in d.digits.iter().enumerate(){
        if digit==0{continue;}
        let exponent=d.point-1-i as i32;
        if exponent>=4{return Err("Decimal magnitude too large".into());}
        if exponent< -(precision as i32){return Err("Coordinate has nonzero digits beyond selected precision".into());}
        let shift=(exponent+precision as i32) as u32;
        out[1+(shift/4) as usize]+=i32::from(digit)*10_i32.pow(shift%4);
    }
    if out[f+1]>max_integer as i32 || (out[f+1]==max_integer as i32&&out[1..f+1].iter().any(|&v|v!=0)){
        return Err("Coordinate exceeds supported magnitude".into());
    }
    if out[1..].iter().all(|&v|v==0){out[0]=1;}
    Ok(out)
}
fn literal(digits:&[i32])->String{
    format!("[{}]",digits.iter().map(i32::to_string).collect::<Vec<_>>().join(","))
}
#[derive(Debug)]
struct Input{re:Vec<i32>,im:Vec<i32>,scale:Vec<i32>}
fn validate(r:&Request)->Result<Input,String>{
    if r.precision<32||r.precision>MAX_PRECISION||r.precision%32!=0||!(1..=160).contains(&r.width)||!(1..=120).contains(&r.height)
        ||u64::from(r.width)*u64::from(r.height)>MAX_PIXELS||!(16..=1024).contains(&r.limit)||!(1..=8).contains(&r.workers)
        ||(r.direct&&r.verify)||(r.precision<=128&&(r.direct||r.verify)&&u64::from(r.width)*u64::from(r.height)>1200)
        ||(r.precision>128&&(!r.direct||r.verify||r.series||r.bla||r.local_reference)){
        return Err("Deep zoom geometry, precision or reference verification budget exceeded".into());
    }
    let re=encode_decimal(&r.center_re,r.precision,4)?;
    let im=encode_decimal(&r.center_im,r.precision,4)?;
    let scale=encode_decimal(&r.scale,r.precision,1)?;
    // At least 12 decimal guard digits relative to pixel scale. Limit scale to
    // <= 0.01 (wide scenes use the original faster renderer).
    let highest=scale[1..].iter().rposition(|&n|n!=0).ok_or("Scale must be positive")?;
    let maximum=encode_decimal("0.01",r.precision,1)?;
    let too_large=scale[1..].iter().rev().cmp(maximum[1..].iter().rev()).is_gt();
    let too_small=if (100..=128).contains(&r.precision){
        let minimum=encode_decimal("1e-100",r.precision,1)?;
        scale[1..].iter().rev().cmp(minimum[1..].iter().rev()).is_lt()
    }else{false};
    if scale[0]<0||highest<3||too_large||too_small{
        return Err("Scale must be positive, <=0.01 with twelve guard decimals (legacy minimum 1e-100)".into());
    }
    process::validate_request(&process::RunRequest{job_id:r.job_id.clone(),source:"print(0);".into(),mode:process::RunMode::Run,timeout_ms:120_000})?;
    Ok(Input{re,im,scale})
}
#[derive(Clone,Copy,Debug,Serialize,PartialEq,Eq)]
pub struct Tile{x:u32,y:u32,width:u32,height:u32}
fn plan(r:&Request)->Vec<Tile>{
    // Bound per-process cost. Direct mode uses smaller tiles because fixed
    // point schoolbook multiplication is expensive inside an interpreter.
    let side=if r.precision>128{1}else if r.direct||r.verify{4}else{12};
    let mut tiles=Vec::new();
    for y in (0..r.height).step_by(side){for x in (0..r.width).step_by(side){
        tiles.push(Tile{x,y,width:(side as u32).min(r.width-x),height:(side as u32).min(r.height-y)});
    }}
    tiles.sort_by_key(|t|{
        let dx=i64::from(2*t.x+t.width)-i64::from(r.width);
        let dy=i64::from(2*t.y+t.height)-i64::from(r.height);
        dx*dx+dy*dy
    });
    tiles
}
fn prefix(r:&Request,i:&Input)->String{
    format!("dg_f={};dg_limit={};dg_center_r={};dg_center_i={};dg_scale={};",
        r.precision/4,r.limit,literal(&i.re),literal(&i.im),literal(&i.scale))
}
fn series(report:&serde_json::Value,stride:usize)->Result<Vec<f64>,String>{
    if report["ok"]!=true{return Err(report["error"].as_str().unwrap_or("Deep zoom runner failed").into());}
    let s=&report["series"];
    if s["version"].as_u64()!=Some(1)||s["stride"].as_u64()!=Some(stride as u64)||!report["raster"].is_null(){
        return Err("Invalid deep zoom series".into());
    }
    s["values"].as_array().filter(|v|!v.is_empty()&&v.len()<=8192&&v.len()%stride==0)
        .ok_or("Invalid deep zoom series length")?.iter()
        .map(|v|v.as_f64().filter(|x|x.is_finite()).ok_or_else(||"Nonfinite deep zoom value".into())).collect()
}
fn reference(report:&serde_json::Value,limit:u32)->Result<Vec<f64>,String>{
    let a=series(report,4)?;
    if a.len()>4*(limit as usize+1)||a[..4]!=[0.0,0.0,0.0,0.0]{
        return Err("Invalid reference orbit".into());
    }
    for (n,row) in a.chunks_exact(4).enumerate(){
        if row[0]!=n as f64||row[1].abs()>32.0||row[2].abs()>32.0||!(0.0..=1e6).contains(&row[3]){
            return Err("Invalid reference row".into());
        }
    }
    Ok(a)
}
fn tile_source(r:&Request,i:&Input,t:Tile,ref_data:&[f64],direct:bool)->String{
    let mut s=prefix(r,i);
    let _=write!(s,"dg_mode=2;dg_width={};dg_height={};dg_tx={};dg_ty={};dg_tw={};dg_th={};dg_count={};dg_direct={};dg_series_on={};dg_bla_on={};dg_local={};dg_ref=[",
        r.width,r.height,t.x,t.y,t.width,t.height,ref_data.len()/4,u8::from(direct),u8::from(r.series),u8::from(r.bla),u8::from(r.local_reference));
    for (n,x) in ref_data.iter().enumerate(){if n>0{s.push(',');}s.push_str(&mandelbrot::decimal(*x));}
    s.push_str("];\n");s.push_str(SOURCE);s
}
fn int(n:f64,max:u32)->bool{n>=0.0&&n<=f64::from(max)&&n.fract()==0.0}
fn parse_tile(report:&serde_json::Value,t:Tile,r:&Request,direct:bool)->Result<Vec<f64>,String>{
    let a=series(report,6)?;
    if a.len()!=t.width as usize*t.height as usize*6{return Err("Wrong deep zoom tile length".into());}
    for v in a.chunks_exact(6){
        if !int(v[0],r.limit)||!int(v[1],3)||!int(v[2],2*r.limit)||!int(v[3],16)||!int(v[4],r.limit)||
            v[4]%2.0!=0.0||!(-(f64::from(r.precision)+1.0)..=6.01).contains(&v[5])||
            (v[1]==3.0&&v[0]!=0.0)||(direct&&(v[1]<2.0||v[3]!=0.0||v[4]!=0.0))||
            (!direct&&v[1]==2.0)||(!r.series&&v[3]!=0.0)||(!r.bla&&v[4]!=0.0)||
            (v[1]==0.0&&v[2]+v[3]+v[4]!=(if v[0]>0.0{v[0]}else{f64::from(r.limit)})){
            return Err("Invalid deep zoom pixel fields".into());
        }
    }
    Ok(a)
}
async fn invoke(path:PathBuf,job_id:String,source:String,token:CancellationToken)->Result<process::RunResponse,String>{
    let permit=tokio::select!{
        _=token.cancelled()=>return Err("Canceled".into()),
        p=mandelbrot_tiles::slots().acquire()=>p.map_err(|_|"Worker slots closed")?,
    };
    if token.is_cancelled(){return Err("Canceled".into());}
    let result=process::execute_with_executable(path,process::RunRequest{job_id,source,mode:process::RunMode::Run,timeout_ms:120_000},token).await;
    drop(permit);result
}
#[derive(Clone,Serialize)]
pub struct Part{tile:Tile,values:Vec<f64>,verified:u32,mismatches:u32,indeterminate:u32}
async fn execute_tile(r:Arc<Request>,input:Arc<Input>,t:Tile,ref_data:Arc<Vec<f64>>,path:PathBuf,token:CancellationToken)->Result<(Part,f64),String>{
    let resp=invoke(path.clone(),r.job_id.clone(),tile_source(&r,&input,t,&ref_data,r.direct),token.clone()).await?;
    let mut vm=resp.report["metrics"]["execute_ms"].as_f64().unwrap_or(0.0);
    let mut values=parse_tile(&resp.report,t,&r,r.direct)?;
    let mut verified=0;let mut mismatches=0;let mut indeterminate=0;
    if r.verify&&!r.direct{
        let resp=invoke(path,r.job_id.clone(),tile_source(&r,&input,t,&ref_data,true),token).await?;
        vm+=resp.report["metrics"]["execute_ms"].as_f64().unwrap_or(0.0);
        let cold=parse_tile(&resp.report,t,&r,true)?;
        for (fast,slow) in values.chunks_exact_mut(6).zip(cold.chunks_exact(6)){
            if fast[1]==3.0||slow[1]==3.0{
                indeterminate+=1;
                // Verification does not silently present an ambiguous point
                // as a validated escape. Keep the uncertain state explicit.
                fast[0]=0.0;fast[1]=3.0;
            }else{
                verified+=1;
                if fast[0]!=slow[0]{
                    mismatches+=1;
                    // Do not publish a known disagreement as a fast answer.
                    fast[0]=0.0;fast[1]=3.0;
                }
            }
        }
    }
    Ok((Part{tile:t,values,verified,mismatches,indeterminate},vm))
}
#[derive(Clone,Serialize)]
pub struct Progress{job_id:String,done:usize,total:usize,part:Part}
#[derive(Serialize)]
pub struct Stats{job_id:String,tiles:usize,reference_rows:usize,wall_ms:f64,vm_ms_sum:f64,parts:Vec<Part>}
#[tauri::command]
pub async fn render_deep_zoom(app:AppHandle,state:State<'_,StudioState>,request:Request,channel:Channel<Progress>)->Result<Stats,String>{
    let input=Arc::new(validate(&request)?);
    ensure_native_fresh(&state)?;
    let path=process::resolve_native(&app,"plusminus_runner")?;
    let r=Arc::new(request);let plan=plan(&r);let total=plan.len();
    let shared=!r.direct&&!r.local_reference;
    let token=state.tasks.register(&r.job_id,"deep-zoom",total+if shared{1}else{0})?;
    let batch=token.child_token();let start=Instant::now();
    let mut vm=0.0;
    let ref_data=if !shared{vec![0.0;4]}else{
        let mut s=prefix(&r,&input);s.push_str("dg_mode=1;\n");s.push_str(SOURCE);
        let result=invoke(path.clone(),r.job_id.clone(),s,batch.clone()).await.and_then(|resp|{
            vm+=resp.report["metrics"]["execute_ms"].as_f64().unwrap_or(0.0);
            reference(&resp.report,r.limit)
        });
        match result{
            Ok(rows)=>{
                if let Err(e)=state.tasks.advance(&r.job_id,true){state.tasks.complete(&r.job_id,None,token.is_cancelled(),Some(e.clone()));return Err(e);}
                rows
            }
            Err(e)=>{state.tasks.complete(&r.job_id,None,token.is_cancelled(),Some(e.clone()));return Err(e);}
        }
    };
    let ref_data=Arc::new(ref_data);let mut queue=plan.into_iter();let mut running=JoinSet::new();
    let spawn=|set:&mut JoinSet<Result<(Part,f64),String>>,tile:Tile|{
        set.spawn(execute_tile(r.clone(),input.clone(),tile,ref_data.clone(),path.clone(),batch.clone()));
    };
    for _ in 0..r.workers.min(mandelbrot_tiles::worker_cap()){if let Some(t)=queue.next(){spawn(&mut running,t);}}
    let mut parts=Vec::with_capacity(total);let mut error=None;
    while let Some(join)=running.join_next().await{
        match join{
            Ok(Ok((part,ms))) if error.is_none()&&!token.is_cancelled()=>{
                vm+=ms;parts.push(part.clone());
                let sent=state.tasks.advance(&r.job_id,true).and_then(|_|channel.send(Progress{job_id:r.job_id.clone(),done:parts.len(),total,part}).map_err(|e|e.to_string()));
                if let Err(e)=sent{error=Some(e);batch.cancel();continue;}
                if let Some(t)=queue.next(){spawn(&mut running,t);}
            }
            Ok(Ok(_))=>{},
            Ok(Err(e))=>{if error.is_none()&&!token.is_cancelled(){let _=state.tasks.advance(&r.job_id,false);error=Some(e);}batch.cancel();}
            Err(e)=>{if error.is_none()&&!token.is_cancelled(){error=Some(e.to_string());}batch.cancel();}
        }
    }
    let canceled=token.is_cancelled();if canceled{error=Some("Canceled by user".into());}
    if error.is_none()&&parts.len()!=total{error=Some("Incomplete deep zoom".into());}
    state.tasks.complete(&r.job_id,None,canceled,error.clone());
    if let Some(e)=error{return Err(e);}
    Ok(Stats{job_id:r.job_id.clone(),tiles:total,reference_rows:if !shared{0}else{ref_data.len()/4},wall_ms:start.elapsed().as_secs_f64()*1000.0,vm_ms_sum:vm,parts})
}
#[tauri::command]
pub fn deep_zoom_source()->&'static str{SOURCE}

#[cfg(test)]
mod tests{
    use super::*;
    #[test]
    fn exact_decimal_little_endian(){
        let a=encode_decimal("-0.12345678901234567890123456789012",32,4).unwrap();
        assert_eq!(a,vec![-1,9012,5678,1234,7890,3456,9012,5678,1234,0]);
        let b=encode_decimal("1e-100",128,1).unwrap();
        assert_eq!(b[7],0);assert_eq!(b[8],1);assert_eq!(b[9],0);
        assert!(encode_decimal("1e-33",32,1).is_err());
        assert!(encode_decimal("4.0001",32,4).is_err());
        assert!(encode_decimal("NaN",32,4).is_err());
        assert!(encode_decimal("1e-999999999",32,4).is_err());
    }
    #[test]
    fn exact_scale_bounds_and_guard_digits(){
        let mut r=Request{job_id:"deep-test".into(),center_re:"-2".into(),center_im:"0".into(),scale:"1e-100".into(),
            precision:128,width:2,height:1,limit:16,workers:1,direct:false,series:true,bla:true,verify:false,local_reference:false};
        assert!(validate(&r).is_ok());
        r.scale="9.999999999999999999999999e-101".into();assert!(validate(&r).is_err());
        r.scale="0.0100000000000000000000000001".into();assert!(validate(&r).is_err());
        r.precision=32;r.scale="1e-21".into();assert!(validate(&r).is_err());
        r.scale="1e-20".into();assert!(validate(&r).is_ok());
        r.direct=true;r.verify=true;assert!(validate(&r).is_err());
    }
    #[test]
    fn plans_cover_odd_edges(){
        let r=Request{job_id:"deep-test".into(),center_re:"-0.75".into(),center_im:"0.1".into(),scale:"1e-20".into(),
            precision:64,width:17,height:13,limit:64,workers:2,direct:false,series:true,bla:true,verify:false,local_reference:false};
        assert!(validate(&r).is_ok());
        let mut cover=vec![0;17*13];
        for t in plan(&r){for y in t.y..t.y+t.height{for x in t.x..t.x+t.width{cover[(y*r.width+x) as usize]+=1;}}}
        assert!(cover.iter().all(|&v|v==1));
    }
}
