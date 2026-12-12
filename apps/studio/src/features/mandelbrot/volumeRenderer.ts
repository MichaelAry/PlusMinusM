import * as THREE from "three";
import {OrbitControls} from "three/addons/controls/OrbitControls.js";
import {viewportTiles, volumeTileSize} from "./volumeTiles";
import {volumeWorkerCount, workerTints, type TileJob, type TileReply, type WorkerView} from "./volumeWorkerProtocol";
import {viewportVertex, volumeFragment, compositeFragment} from "./volumeShader";

export const volumeFamilies = ["Mandelbulb", "Quaternion Julia", "Mandelbox", "Menger sponge", "Shimanski Fractal"] as const;
export interface VolumeSettings {
  family: typeof volumeFamilies[number];
  workerMap: boolean;
  boxScale: number;
  spongeDepth: number;
  shimanskiDepth: number;
  shimanskiTwist: number;
  exponent: number;
  iterations: number;
  resolution: number;
  julia: [number, number, number, number];
  slice: number;
  palette: "Copper" | "Glacier" | "Violet";
}

export const volumeDefaults: VolumeSettings = {
  family: "Mandelbulb", workerMap: false, boxScale: -1.8, spongeDepth: 6, shimanskiDepth: 7, shimanskiTwist: 55, exponent: 8, iterations: 16, resolution: 640,
  julia: [-0.2, 0.8, 0, 0], slice: 0, palette: "Copper",
};

const colors = {
  Copper: [0xb44a22, 0xffc97e],
  Glacier: [0x16677e, 0x94ecfa],
  Violet: [0x54339e, 0xf2a4d5],
};

export function mountVolume(
  canvas: HTMLCanvasElement,
  progress: (done: number, total: number, counts?: number[]) => void,
  workerNotice: (message: string) => void,
  failure: (message: string) => void,
) {
  const viewWindow = canvas.ownerDocument.defaultView!;
  const renderer = new THREE.WebGLRenderer({canvas});
  renderer.autoClear = false;
  const camera = new THREE.PerspectiveCamera(36, 1, .001, 50);
  camera.position.set(2.7, 1.8, 3.5);
  const controls = new OrbitControls(camera, canvas);
  controls.enableZoom = false;
  controls.update();
  controls.saveState();
  const geometry = new THREE.PlaneGeometry(2, 2);
  const screenCamera = new THREE.Camera();
  const preview = new THREE.WebGLRenderTarget(1, 1, {depthBuffer: false});
  // Alpha distinguishes calculated tiles from holes filled by the preview.
  const target = new THREE.WebGLRenderTarget(1, 1, {depthBuffer: false});
  const uniforms = {
    eye: {value: camera.position},
    inverseView: {value: camera.matrixWorld},
    inverseProjection: {value: camera.projectionMatrixInverse},
    family: {value: 0}, exponent: {value: 8}, iterations: {value: 16}, raySteps: {value: 88},
    julia: {value: new THREE.Vector4()}, slice: {value: 0}, pixelAngle: {value: 0},
    boxScale: {value: -1.8}, spongeDepth: {value: 6},
    shimanskiDepth: {value: 7}, shimanskiTwist: {value: 55 * Math.PI / 180},
    tintA: {value: new THREE.Color()}, tintB: {value: new THREE.Color()},
  };
  const shader = new THREE.ShaderMaterial({
    uniforms, vertexShader: viewportVertex, fragmentShader: volumeFragment, depthTest: false, depthWrite: false,
  });
  const composite = new THREE.ShaderMaterial({
    uniforms: {preview: {value: preview.texture}, tiles: {value: target.texture}},
    vertexShader: viewportVertex, fragmentShader: compositeFragment, depthTest: false, depthWrite: false,
  });
  function screen(material: THREE.ShaderMaterial) {
    const scene = new THREE.Scene();
    const quad = new THREE.Mesh(geometry, material);
    quad.frustumCulled = false;
    scene.add(quad);
    return scene;
  }
  const fieldScene = screen(shader), displayScene = screen(composite);
  let settings = volumeDefaults;
  let frame = 0, previewFrame = 0, pending = 0;
  let paused = false, lost = false;
  let generation = 0;
  let dispatch: (() => void) | undefined;
  let accept: ((slot: number, reply: Extract<TileReply,{ok:true}>) => void) | undefined;
  let workers: {worker: Worker; busy: boolean}[] = [];
  let workerUnavailable = false;

  function closeWorkers() {
    for (const {worker} of workers) worker.terminate();
    workers = [];
  }
  function workerFailed() {
    closeWorkers();
    workerUnavailable = true;
    workerNotice("CPU workers unavailable. Rendering on the GPU.");
    restart();
  }
  function prepareWorkers() {
    if (workers.length) return;
    const count = volumeWorkerCount(navigator.hardwareConcurrency);
    try {
      for (let slot = 0; slot < count; slot++) {
        const worker = new Worker(new URL("./volume.worker.ts", import.meta.url), {type: "module"});
        const lane = {worker, busy: false};
        workers.push(lane);
        worker.onmessage = ({data}: MessageEvent<TileReply>) => {
          lane.busy = false;
          if (!data.ok) {
            console.warn(data.message);
            workerFailed();
            return;
          }
          if (data.job.generation === generation) accept?.(slot,data);
          dispatch?.();
        };
        worker.onerror = workerFailed;
      }
    } catch {
      workerFailed();
    }
  }

  function stop() {
    generation++;
    accept = dispatch = undefined;
    viewWindow.cancelAnimationFrame(frame);
    viewWindow.cancelAnimationFrame(previewFrame);
    viewWindow.clearTimeout(pending);
    frame = previewFrame = pending = 0;
  }
  function display() {
    renderer.setRenderTarget(null);
    renderer.render(displayScene, screenCamera);
  }
  function field(height: number, raySteps: number) {
    uniforms.pixelAngle.value = 2 / (height * camera.projectionMatrix.elements[5]);
    uniforms.raySteps.value = raySteps;
    renderer.render(fieldScene, screenCamera);
  }

  function drawPreview() {
    if (lost || paused) return;
    const {clientWidth, clientHeight} = canvas;
    if (!clientWidth || !clientHeight) return;
    const scale = settings.resolution / Math.max(clientWidth, clientHeight);
    const width = Math.max(1, Math.round(clientWidth * scale));
    const height = Math.max(1, Math.round(clientHeight * scale));
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    renderer.setSize(width, height, false);
    target.setSize(width, height);
    preview.setSize(Math.ceil(width/5), Math.ceil(height/5));

    renderer.setRenderTarget(preview);
    field(preview.height, 88);
    if (lost) return;
    target.scissorTest = false;
    renderer.setRenderTarget(target);
    renderer.setClearColor(0, 0);
    renderer.clear(true, false, false);
    display();
    return {width, height};
  }

  function begin() {
    const {width, height} = target;
    if (lost || paused || !canvas.clientWidth || !canvas.clientHeight) return;
    const tiles = viewportTiles(width, height);
    if (settings.workerMap && !workerUnavailable) {
      beginWorkerTiles(width,height,tiles);
      return;
    }

    let done = 0;
    function drawTile() {
      const tile = tiles[done];
      target.scissor.set(tile.x, tile.y, tile.width, tile.height);
      target.scissorTest = true;
      renderer.setRenderTarget(target);
      field(height, 220);
      if (lost) return;
      display();
      progress(++done, tiles.length);
      frame = done < tiles.length ? viewWindow.requestAnimationFrame(drawTile) : 0;
    }
    frame = viewWindow.requestAnimationFrame(drawTile);
  }

  function beginWorkerTiles(width: number, height: number, tiles: ReturnType<typeof viewportTiles>) {
    prepareWorkers();
    if (!workers.length) return;
    const view: WorkerView = {
      width, height,
      eye: camera.position.toArray(),
      inverseView: camera.matrixWorld.toArray(),
      inverseProjection: camera.projectionMatrixInverse.toArray(),
      pixelAngle: 2 / (height * camera.projectionMatrix.elements[5]),
      family: uniforms.family.value,
      iterations: settings.iterations, exponent: settings.exponent, julia: settings.julia,
      slice: settings.slice, boxScale: settings.boxScale, spongeDepth: settings.spongeDepth,
      shimanskiDepth: settings.shimanskiDepth, shimanskiTwist: uniforms.shimanskiTwist.value,
      tintA: uniforms.tintA.value.toArray(), tintB: uniforms.tintB.value.toArray(),
    };
    const counts = workers.map(() => 0);
    let next = 0;
    let done = 0;
    accept = (slot, {job: {tile}, pixels}) => {
      const texture = new THREE.DataTexture(new Uint8Array(pixels), tile.width, tile.height);
      renderer.copyTextureToTexture(texture,target.texture,null,new THREE.Vector2(tile.x,tile.y));
      texture.dispose();
      counts[slot]++;
      progress(++done,tiles.length,[...counts]);
      if (!frame) frame = viewWindow.requestAnimationFrame(() => {frame = 0;display();});
    };
    dispatch = () => workers.forEach((lane,slot) => {
      if (lane.busy || next === tiles.length) return;
      lane.busy = true;
      const job: TileJob = {generation, view, tile: tiles[next++], color:workerTints[slot]};
      lane.worker.postMessage(job);
    });
    dispatch();
  }

  function restart() {
    stop();
    if (paused || lost) return;
    previewFrame = viewWindow.requestAnimationFrame(() => {
      const size = drawPreview();
      if (!size) return;
      progress(0, Math.ceil(size.width/volumeTileSize) * Math.ceil(size.height/volumeTileSize));
      pending = viewWindow.setTimeout(begin, 100);
    });
  }
  function zoom(factor: number) {
    camera.zoom = THREE.MathUtils.clamp(camera.zoom * factor, .5, 2048);
    controls.rotateSpeed = 1 / Math.sqrt(camera.zoom);
    controls.panSpeed = 1 / camera.zoom;
    restart();
  }
  function wheel(event: WheelEvent) {
    event.preventDefault();
    const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 200 : 1;
    zoom(Math.exp(-THREE.MathUtils.clamp(event.deltaY * scale, -240, 240) * .002));
  }
  renderer.debug.onShaderError = (_gl, program, vertex, fragment) => {
    const gl = renderer.getContext();
    console.error(gl.getProgramInfoLog(program), gl.getShaderInfoLog(vertex), gl.getShaderInfoLog(fragment));
    lost = true;
    stop();
    failure("WebGL could not compile the fractal shader.");
  };
  canvas.addEventListener("wheel", wheel, {passive: false});
  canvas.addEventListener("webglcontextlost", contextLost);
  controls.addEventListener("change", restart);
  const observer = new ResizeObserver(restart);
  observer.observe(canvas);
  function contextLost(event: Event) {
    event.preventDefault();
    lost = true;
    stop();
    failure("WebGL context lost. Reopen Fractal Explorer to restart.");
  }
  return {
    configure(next: VolumeSettings) {
      settings = next;
      if (!next.workerMap) {
        closeWorkers();
        workerNotice("");
      } else if (workerUnavailable) {
        workerNotice("CPU workers unavailable. Rendering on the GPU.");
      }
      uniforms.family.value = volumeFamilies.indexOf(next.family);
      uniforms.boxScale.value = next.boxScale;
      uniforms.spongeDepth.value = next.spongeDepth;
      uniforms.shimanskiDepth.value = next.shimanskiDepth;
      uniforms.shimanskiTwist.value = next.shimanskiTwist * Math.PI / 180;
      uniforms.exponent.value = next.exponent;
      uniforms.iterations.value = next.iterations;
      uniforms.julia.value.set(...next.julia);
      uniforms.slice.value = next.slice;
      const [a, b] = colors[next.palette];
      uniforms.tintA.value.setHex(a);
      uniforms.tintB.value.setHex(b);
      restart();
    },
    render() { paused = false; restart(); },
    cancel() { paused = true; stop(); },
    zoom,
    reset() {
      controls.rotateSpeed = controls.panSpeed = 1;
      controls.reset();
      restart();
    },
    dispose() {
      stop();
      closeWorkers();
      observer.disconnect();
      canvas.removeEventListener("wheel", wheel);
      canvas.removeEventListener("webglcontextlost", contextLost);
      controls.dispose();
      preview.dispose();
      target.dispose();
      shader.dispose();
      composite.dispose();
      geometry.dispose();
      renderer.dispose();
    },
  };
}
