import { useEffect, useMemo, useRef, useState } from 'react';
import CameraView from './components/CameraView';
import { createFPSCounter } from './utils/fps';
import { saveCanvasScreenshot, recordCanvasGif } from './utils/export';
import type { WorkerMessageFromMain, WorkerMessageFromWorker, DemoMode } from './types/messages';

const defaultParams = {
  cannyThreshold1: 50,
  cannyThreshold2: 150,
  orbMaxFeatures: 500,
  matchRatio: 0.75
};

export default function App() {
  const [demo, setDemo] = useState<DemoMode>('grayscale');
  const [width, setWidth] = useState(640);
  const [height, setHeight] = useState(480);
  const [fps, setFps] = useState(0);
  const [params, setParams] = useState(defaultParams);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const worker = useMemo(() => new Worker(new URL('./workers/cvWorker.ts', import.meta.url), { type: 'module' }), []);
  const fpsCounter = useMemo(() => createFPSCounter(30, setFps), []);

  useEffect(() => {
    const onMsg = (ev: MessageEvent<WorkerMessageFromWorker>) => {
      if (ev.data.type === 'frameRendered') {
        fpsCounter.tick();
      }
    };
    worker.addEventListener('message', onMsg);
    return () => worker.removeEventListener('message', onMsg);
  }, [worker, fpsCounter]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const offscreen = (c as any).transferControlToOffscreen?.();
    const msg: WorkerMessageFromMain = {
      type: 'init',
      canvas: offscreen ?? null,
      size: { width, height },
      demo,
      params
    };
    if (offscreen) {
      worker.postMessage(msg, [offscreen]);
    } else {
      worker.postMessage(msg);
    }
  }, [worker, demo, width, height, params]);

  const handleFrame = async (bitmap: ImageBitmap) => {
    const m: WorkerMessageFromMain = { type: 'frame', bitmap };
    worker.postMessage(m, [bitmap]);
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '320px 1fr', gap: 16, padding: 16 }}>
      <div>
        <h2>Controls</h2>
        <div>
          <label>Demo:&nbsp;</label>
          <select value={demo} onChange={(e) => setDemo(e.target.value as DemoMode)}>
            <option value="grayscale">Grayscale</option>
            <option value="canny">Canny</option>
            <option value="orb">ORB keypoints</option>
            <option value="match">Feature match</option>
            <option value="ar">Planar AR</option>
          </select>
        </div>
        <div style={{ marginTop: 8 }}>
          <label>Resolution:&nbsp;</label>
          <select value={`${width}x${height}`} onChange={(e) => {
            const [w, h] = e.target.value.split('x').map(Number);
            setWidth(w); setHeight(h);
          }}>
            <option>640x480</option>
            <option>1280x720</option>
            <option>1920x1080</option>
          </select>
        </div>
        {demo === 'canny' && (
          <div style={{ marginTop: 8 }}>
            <div>
              <label>Threshold1: {params.cannyThreshold1}</label>
              <input type="range" min={0} max={200} value={params.cannyThreshold1} onChange={(e) => setParams(p => ({...p, cannyThreshold1: Number(e.target.value)}))} />
            </div>
            <div>
              <label>Threshold2: {params.cannyThreshold2}</label>
              <input type="range" min={0} max={300} value={params.cannyThreshold2} onChange={(e) => setParams(p => ({...p, cannyThreshold2: Number(e.target.value)}))} />
            </div>
          </div>
        )}
        {demo !== 'grayscale' && (
          <div style={{ marginTop: 8 }}>
            <div>
              <label>ORB max features: {params.orbMaxFeatures}</label>
              <input type="range" min={100} max={2000} value={params.orbMaxFeatures} onChange={(e) => setParams(p => ({...p, orbMaxFeatures: Number(e.target.value)}))} />
            </div>
            <div>
              <label>Match ratio: {params.matchRatio.toFixed(2)}</label>
              <input type="range" step={0.01} min={0.5} max={0.95} value={params.matchRatio} onChange={(e) => setParams(p => ({...p, matchRatio: Number(e.target.value)}))} />
            </div>
          </div>
        )}
        <div style={{ marginTop: 12 }}>
          <button onClick={() => saveCanvasScreenshot(canvasRef.current!, 'screenshot.png')}>Screenshot</button>
          <button onClick={() => recordCanvasGif(canvasRef.current!, 3)}>Record GIF (3s)</button>
        </div>
        <div style={{ marginTop: 12 }}>FPS: <strong>{fps.toFixed(1)}</strong></div>
      </div>
      <div>
        <CameraView width={width} height={height} onFrame={handleFrame} canvasRef={canvasRef} />
      </div>
    </div>
  );
}

