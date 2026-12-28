import { useEffect, useReducer, useState } from 'react';
import { Controls } from './Controls';
import { LogView } from './csv/LogView';
import { FastChart } from './FastChart';
import { createFrameStats } from './frameStats';
import { change, offeredSizes, SIZES, START } from './settings';
import { SpeedNumbers } from './SpeedNumbers';
import { SpeedTable } from './SpeedTable';
import { useWebGpu } from './useWebGpu';

export function App() {
  const [settings, onChange] = useReducer(change, START);
  const [stats] = useState(createFrameStats);
  const webGpu = useWebGpu();
  const [sizes, setSizes] = useState(SIZES);
  const [page, setPage] = useState<'live' | 'log'>('live');
  const { running } = settings;

  useEffect(() => {
    const offered = offeredSizes(webGpu !== false);
    setSizes(offered);
    if (offered.length < SIZES.length) onChange({ points: offered[0] });
  }, [webGpu]);
  useEffect(() => { if (!running) stats.stopped(); }, [running, stats]);

  return (
    <main>
      <header>
        <h1>React High Performance Chart</h1>
        <p>
          <a href="#how">How it works</a>
          <a href="https://gigasoft.com/react-chart-library">React chart library by Gigasoft</a>
          <a href="https://github.com/GigasoftInc/react-fastest-high-performance-chart-webgpu-proessentials">Source on GitHub</a>
        </p>
      </header>
      <nav>
        <button aria-pressed={page === 'live'} onClick={() => setPage('live')}>Live signals</button>
        <button aria-pressed={page === 'log'} onClick={() => setPage('log')}>Your own data</button>
      </nav>
      {page === 'log'
        ? <LogView />
        : (
          <section>
            <SpeedNumbers stats={stats} settings={settings} />
            <Controls settings={settings} onChange={onChange} />
            {webGpu === false && (
              <p role="alert">This browser offers no WebGPU, so the processor draws the chart. That is many times slower than the graphics card.</p>
            )}
            <div className="view">
              <div className="plot"><FastChart settings={settings} stats={stats} onChange={onChange} /></div>
              <SpeedTable sizes={sizes} settings={settings} stats={stats} onChange={onChange} />
            </div>
          </section>
        )}
    </main>
  );
}
