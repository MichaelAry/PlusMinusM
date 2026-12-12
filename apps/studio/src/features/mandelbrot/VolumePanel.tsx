import {useEffect, useRef, useState} from "react";
import {mountVolume, volumeDefaults, volumeFamilies, type VolumeSettings} from "./volumeRenderer";
import {volumeWorkerCount, workerTints} from "./volumeWorkerProtocol";
import "./volume.css";

const quaternionPresets: ReadonlyArray<{name: string; value: VolumeSettings["julia"]}> = [
  {name: "Coral", value: [-.2,.8,0,0]},
  {name: "Spiral", value: [-.35,.61,.16,.12]},
  {name: "Islands", value: [-.65,.45,.12,0]},
];

export default function VolumePanel({onClose}: {onClose: () => void}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof mountVolume> | null>(null);
  const [settings, setSettings] = useState(volumeDefaults);
  const usesIterations = settings.family !== "Menger sponge" && settings.family !== "Shimanski Fractal";
  const [progress, setProgress] = useState({done: 0, total: 0, counts: [] as number[]});
  const [notice,setNotice] = useState("");
  const workerCount = volumeWorkerCount(navigator.hardwareConcurrency);
  const [cancelled, setCancelled] = useState(false);
  const [error,setError] = useState("");

  useEffect(() => {
    try {
      scene.current = mountVolume(canvas.current!, (done,total,counts=[]) => setProgress({done,total,counts}), setNotice, setError);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    return () => {
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);
  useEffect(() => scene.current?.configure(settings), [settings]);

  function update(change: Partial<VolumeSettings>) {
    setSettings(previous => ({...previous, ...change}));
  }
  function changeComponent(index: number, value: number) {
    setSettings(previous => {
      const julia: VolumeSettings["julia"] = [...previous.julia];
      julia[index] = value;
      return {...previous, julia};
    });
  }

  return <section className="mb-panel volume-panel" aria-label="3D Fractal Explorer">
    <header className="mb-toolbar">
      <strong>3D FRACTAL EXPLORER</strong>
      <label>Fractal <select value={settings.family}
        onChange={e => update({family:e.target.value as VolumeSettings["family"]})}>
        {volumeFamilies.map(family => <option key={family}>{family}</option>)}
      </select></label>
      <label>Quality <select value={settings.resolution} onChange={e => update({resolution:+e.target.value})}>
        <option value={360}>Preview · 360 px</option>
        <option value={640}>Standard · 640 px</option>
        <option value={960}>High · 960 px</option>
      </select></label>
      <label>Palette <select value={settings.palette}
        onChange={e => update({palette:e.target.value as VolumeSettings["palette"]})}>
        <option>Copper</option><option>Glacier</option><option>Violet</option>
      </select></label>
      <label><input type="checkbox" checked={settings.workerMap}
        onChange={e => update({workerMap:e.target.checked})}/> Color by CPU worker</label>
      <button onClick={onClose} className="volume-back">Back to Mandelbrot</button>
    </header>
    <div className="mb-controls volume-controls">
      {usesIterations && <label>Iterations <input type="range" min={6} max={32} value={settings.iterations}
        onChange={e => update({iterations:+e.target.value})}/><output>{settings.iterations}</output></label>}
      {settings.family === "Mandelbulb" &&
        <label>Power <input type="range" min={2} max={12} value={settings.exponent}
          onChange={e => update({exponent:+e.target.value})}/><output>{settings.exponent}</output></label>}
      {settings.family === "Quaternion Julia" &&
        <>
          {quaternionPresets.map(({name,value}) =>
            <button key={name} onClick={() => update({julia:value, slice:0})}>{name}</button>)}
          {settings.julia.map((value,i) =>
            <label key={i}>c{["₀","₁","₂","₃"][i]}
              <input aria-label={`Julia component ${i+1}`} type="range" min={-1} max={1} step={.01} value={value}
                onChange={e => changeComponent(i,+e.target.value)}/>
              <output>{value.toFixed(2)}</output>
            </label>)}
          <label>4D slice <input type="range" min={-.75} max={.75} step={.01} value={settings.slice}
            onChange={e => update({slice:+e.target.value})}/><output>{settings.slice.toFixed(2)}</output></label>
        </>}
      {settings.family === "Mandelbox" && <label>Scale <input type="range" min={-2.2} max={-1.6} step={.02}
        value={settings.boxScale} onChange={e => update({boxScale:+e.target.value})}/><output>{settings.boxScale.toFixed(2)}</output></label>}
      {settings.family === "Menger sponge" && <label>Depth <input type="range" min={1} max={10}
        value={settings.spongeDepth} onChange={e => update({spongeDepth:+e.target.value})}/><output>{settings.spongeDepth}</output></label>}
    </div>
    {settings.family === "Shimanski Fractal" && <div className="mb-controls volume-controls">
      <label>Depth <input type="range" min={1} max={10} value={settings.shimanskiDepth}
        onChange={e => update({shimanskiDepth:+e.target.value})}/><output>{settings.shimanskiDepth}</output></label>
      <label>Twist <input type="range" min={0} max={90} value={settings.shimanskiTwist}
        onChange={e => update({shimanskiTwist:+e.target.value})}/><output>{settings.shimanskiTwist}°</output></label>
    </div>}
    {notice && <div role="status" className="volume-alert">{notice}</div>}
    {settings.workerMap && !notice && <div className="mb-controls volume-workers" aria-label="Tile workers">
      {workerTints.slice(0,workerCount).map((tint,i) =>
        <span key={tint} style={{color:tint}}>
          ■ Worker {i+1} · {progress.counts[i] ?? 0}
        </span>)}
    </div>}
    {error && <div role="alert" className="volume-alert">{error}</div>}
    <div className="mb-stage"><canvas ref={canvas} aria-label="Ray-marched 3D fractal"/></div>
    <footer className="mb-footer volume-footer">
      <button disabled={!!error} onClick={() => {setCancelled(false);scene.current?.render();}}>Render</button>
      <button disabled={!!error || cancelled || progress.done === progress.total}
        onClick={() => {scene.current?.cancel();setCancelled(true);}}>Cancel</button>
      <button disabled={!!error} aria-label="Zoom out" onClick={() => scene.current?.zoom(.8)}>−</button>
      <button disabled={!!error} aria-label="Zoom in" onClick={() => scene.current?.zoom(1.25)}>+</button>
      <button disabled={!!error} onClick={() => scene.current?.reset()}>Reset camera</button>
      <progress aria-label="Rendered tiles" max={progress.total || 1} value={progress.done}/>
      <span>{progress.done} / {progress.total} tiles</span>
      <span role="status">{error ? "Render unavailable" : cancelled ? "Cancelled" :
        !progress.total ? "Preparing preview" : progress.done < progress.total ? "Refining" : "Ready"}</span>
      <span className="volume-hint">Drag to orbit · Right-drag to pan · Scroll to zoom</span>
    </footer>
  </section>;
}
