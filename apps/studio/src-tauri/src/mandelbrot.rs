//! Validate parameters, invoke canonical PlusMinus source, validate wire data.
//! No Mandelbrot iteration is performed by Rust.
use crate::{ensure_native_fresh, process, StudioState};
use serde::Deserialize;
use serde_json::Value;
use tauri::{AppHandle, State};

const SOURCE: &str = include_str!("../../../../examples/mandelbrot_interactive.pm");
#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Mode { Raster, Orbit }
#[derive(Clone, Deserialize)]
pub struct Request {
    pub job_id: String,
    pub mode: Mode,
    pub width: u32,
    pub height: u32,
    pub center_re: f64,
    pub center_im: f64,
    pub pixel_scale: f64,
    pub max_iter: u32,
    pub selected_re: f64,
    pub selected_im: f64,
}

pub(crate) fn validate(r: &Request) -> Result<(), String> {
    if !(1..=4096).contains(&r.width) || !(1..=4096).contains(&r.height)
        || u64::from(r.width) * u64::from(r.height) > 540_000 {
        return Err("Invalid raster dimensions".into());
    }
    if !(32..=1024).contains(&r.max_iter) { return Err("maxIter must be 32..1024".into()); }
    for value in [r.center_re, r.center_im, r.selected_re, r.selected_im] {
        if !value.is_finite() || value.abs() > 1e6 || (value != 0.0 && !value.is_normal()) {
            return Err("Invalid complex coordinate".into());
        }
    }
    let precision = 8.0 * f64::EPSILON * 1.0_f64.max(r.center_re.abs()).max(r.center_im.abs());
    if !r.pixel_scale.is_finite() || r.pixel_scale < precision || r.pixel_scale > 1.0 {
        return Err("Scale is outside the double precision range".into());
    }
    Ok(())
}

// The scanner accepts ordinary decimals, not scientific notation.
pub(crate) fn decimal(value: f64) -> String {
    let raw = value.to_string();
    let Some((mantissa, exponent)) = raw.split_once(['e', 'E']) else { return raw; };
    let exp: i32 = exponent.parse().expect("f64 exponent");
    let (sign, mantissa) = if let Some(m) = mantissa.strip_prefix('-') { ("-", m) } else { ("", mantissa) };
    let position = mantissa.find('.').unwrap_or(mantissa.len()) as i32 + exp;
    let digits = mantissa.replace('.', "");
    if position <= 0 {
        format!("{sign}0.{}{digits}", "0".repeat((-position) as usize))
    } else if position as usize >= digits.len() {
        format!("{sign}{digits}{}", "0".repeat(position as usize - digits.len()))
    } else {
        let (a,b) = digits.split_at(position as usize);
        format!("{sign}{a}.{b}")
    }
}
fn source_for(r: &Request) -> String {
    format!("mb_mode={};mb_width={};mb_height={};mb_center_re={};mb_center_im={};mb_pixel_scale={};mb_max_iter={};mb_selected_re={};mb_selected_im={};\n{}",
        match r.mode { Mode::Raster => 1, Mode::Orbit => 2 }, r.width, r.height,
        decimal(r.center_re), decimal(r.center_im), decimal(r.pixel_scale), r.max_iter,
        decimal(r.selected_re), decimal(r.selected_im), SOURCE)
}

fn sextet(c: u8) -> Option<u8> {
    match c { b'A'..=b'Z' => Some(c-b'A'), b'a'..=b'z' => Some(c-b'a'+26),
        b'0'..=b'9' => Some(c-b'0'+52), b'+' => Some(62), b'/' => Some(63), _ => None }
}
pub(crate) fn decode_base64(data: &str, expected: usize) -> Result<Vec<u8>, String> {
    if expected > 1_080_000 || data.len() != expected.div_ceil(3) * 4 {
        return Err("Invalid raster Base64 length".into());
    }
    let mut result = Vec::with_capacity(expected);
    let invalid = || "Invalid raster Base64".to_string();
    let chunks = data.as_bytes().chunks_exact(4);
    let last = chunks.len().saturating_sub(1);
    for (i,c) in chunks.enumerate() {
        let a = sextet(c[0]).ok_or_else(invalid)?;
        let b = sextet(c[1]).ok_or_else(invalid)?;
        result.push((a<<2)|(b>>4));
        if c[2] == b'=' {
            if i != last || c[3] != b'=' || b & 15 != 0 { return Err(invalid()); }
        } else {
            let d = sextet(c[2]).ok_or_else(invalid)?;
            result.push((b<<4)|(d>>2));
            if c[3] == b'=' {
                if i != last || d & 3 != 0 { return Err(invalid()); }
            } else {
                result.push((d<<6)|sextet(c[3]).ok_or_else(invalid)?);
            }
        }
    }
    if result.len() != expected { return Err("Decoded raster length mismatch".into()); }
    Ok(result)
}
fn validate_report(report: &Value, request: &Request) -> Result<(), String> {
    if report["ok"] != true {
        return Err(report["error"].as_str().unwrap_or("PlusMinus execution failed").into());
    }
    match request.mode {
        Mode::Raster => {
            let f = &report["raster"];
            if f["version"].as_u64() != Some(1) || f["width"].as_u64() != Some(u64::from(request.width))
                || f["height"].as_u64() != Some(u64::from(request.height))
                || f["format"].as_str() != Some("u16-le") || f["encoding"].as_str() != Some("base64")
                || !report["series"].is_null() {
                return Err("Invalid raster metadata or missing upgraded runner".into());
            }
            let n = request.width as usize * request.height as usize * 2;
            let raw = decode_base64(f["data"].as_str().ok_or("Missing raster data")?, n)?;
            if raw.chunks_exact(2).any(|p| u32::from(u16::from_le_bytes([p[0],p[1]])) > request.max_iter) {
                return Err("Escape-time value exceeds maxIter".into());
            }
        }
        Mode::Orbit => {
            let s = &report["series"];
            if s["version"].as_u64() != Some(1) || s["stride"].as_u64() != Some(5) || !report["raster"].is_null() {
                return Err("Invalid orbit metadata".into());
            }
            let v = s["values"].as_array().ok_or("Missing orbit data")?;
            if v.len() < 5 || v.len() % 5 != 0 || v.len() > (request.max_iter as usize+1)*5 {
                return Err("Invalid orbit length".into());
            }
            let rows = v.len()/5;
            for (i,row) in v.chunks_exact(5).enumerate() {
                if !row.iter().all(|n| n.as_f64().is_some_and(f64::is_finite)) || row[0].as_f64() != Some(i as f64) {
                    return Err("Invalid orbit row".into());
                }
                let m = row[3].as_f64().unwrap();
                let escaped = row[4].as_f64().unwrap();
                if m < 0.0 || (escaped != 0.0 && escaped != 1.0) || (escaped == 1.0 && i+1 != rows)
                    || (escaped == 1.0 && m < 2.0) || (escaped == 0.0 && m > 2.0) {
                    return Err("Invalid orbit status".into());
                }
                if i == 0 && row.iter().any(|n| n.as_f64() != Some(0.0)) { return Err("Orbit must start at zero".into()); }
                if i+1 == rows && escaped == 0.0 && rows != request.max_iter as usize+1 { return Err("Incomplete orbit".into()); }
            }
        }
    }
    Ok(())
}

#[tauri::command]
pub async fn render_mandelbrot(app: AppHandle, state: State<'_, StudioState>, request: Request) -> Result<process::RunResponse, String> {
    validate(&request)?;
    ensure_native_fresh(&state)?;
    let run = process::RunRequest { job_id: request.job_id.clone(), source: source_for(&request), mode: process::RunMode::Run, timeout_ms: 120_000 };
    process::validate_request(&run)?;
    let id = run.job_id.clone();
    let kind = match request.mode { Mode::Raster => "mandelbrot-raster", Mode::Orbit => "mandelbrot-orbit" };
    let token = state.tasks.register(&id, kind, 1)?;
    let mut result = process::execute(&app, run, token.clone()).await.and_then(|response| {
        validate_report(&response.report, &request)?;
        Ok(response)
    });
    let canceled = token.is_cancelled();
    if canceled { result = Err("Canceled by user".into()); }
    else if let Err(e) = state.tasks.advance(&id, result.is_ok()) { result = Err(e); }
    state.tasks.complete(&id, None, canceled, result.as_ref().err().cloned());
    result
}

#[tauri::command]
pub fn mandelbrot_source() -> &'static str { SOURCE }

#[cfg(test)]
mod tests {
    use super::*;
    fn request() -> Request { Request { job_id: "mandelbrot-123".into(), mode: Mode::Raster, width: 1, height: 1,
        center_re: -0.5, center_im: 0.0, pixel_scale: 0.01, max_iter: 64, selected_re: 0.0, selected_im: 0.0 } }
    #[test]
    fn input_validation() {
        let mut r = request(); assert!(validate(&r).is_ok());
        r.width = u32::MAX; assert!(validate(&r).is_err()); r.width = 1;
        r.pixel_scale = 1e-20; assert!(validate(&r).is_err()); r.pixel_scale = 0.01;
        r.selected_re = f64::NAN; assert!(validate(&r).is_err());
        assert_eq!(decimal(-1e-20).parse::<f64>().unwrap(), -1e-20);
        assert!(!decimal(1e-20).contains('e'));
    }
    #[test]
    fn wire_validation() {
        let r = request();
        assert_eq!(decode_base64("AgE=",2).unwrap(),[2,1]);
        for bad in ["AgF=", "Ag==", "A?E=", "AgE!"] { assert!(decode_base64(bad,2).is_err()); }
        let mut report = serde_json::json!({"ok":true,"raster":{"version":1,"width":1,"height":1,"format":"u16-le","encoding":"base64","data":"QAA="}});
        assert!(validate_report(&report,&r).is_ok());
        report["raster"]["data"] = serde_json::json!("QQA=");
        assert!(validate_report(&report,&r).is_err());
        report["raster"]["version"] = serde_json::json!(2);
        assert!(validate_report(&report,&r).is_err());
    }
}
