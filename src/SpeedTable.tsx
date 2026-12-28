import { useEffect, useState, useSyncExternalStore, type Dispatch } from 'react';
import type { FrameStats } from './frameStats';
import { framesText, inDigits, inWords } from './numbers';
import { ALL, type Change, type Settings } from './settings';
import { SIGNALS } from './signals';

/** Frames per second on a GeForce RTX 3090, by points in each signal. */
const RTX_3090: Record<number, number> = { 80_000: 165, 400_000: 100, 1_000_000: 50, 5_000_000: 26, 10_000_000: 14, 20_000_000: 7 };

const TEST_MS = 2000;

interface Props {
  sizes: number[];
  settings: Settings;
  stats: FrameStats;
  onChange: Dispatch<Change>;
}

/** The sizes to choose from, each with the speed it has reached here. The speed test runs them all. */
export function SpeedTable({ sizes, settings, stats, onChange }: Props) {
  const { reached } = useSyncExternalStore(stats.subscribe, stats.current, stats.current);
  const [testing, setTesting] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!testing) return;
    let active = true;
    (async () => {
      for (const points of sizes) {
        onChange({ points, running: true, range: ALL, combined: false, highlighted: undefined });
        const worked = await stats.measure(points, TEST_MS);
        if (!active) return;
        if (!worked) break;
      }
      setTesting(false);
    })();
    return () => { active = false; };
  }, [testing, sizes, stats, onChange]);

  const complete = sizes.every(points => reached[points]);
  return (
    <aside>
      <table>
        <thead>
          <tr><th>Points per frame</th><th>Your frames<br />per second</th><th>RTX 3090</th></tr>
        </thead>
        <tbody>
          {sizes.map(points => (
            <tr key={points} data-current={points === settings.points}>
              <th>
                <button aria-pressed={points === settings.points} disabled={testing} onClick={() => onChange({ points, running: true })}>
                  {inDigits(points * SIGNALS.length)}
                </button>
              </th>
              <td>{reached[points] ? framesText(reached[points]) : ''}</td>
              <td>{RTX_3090[points]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        <button className="main" onClick={() => setTesting(!testing)}>{testing ? 'Stop the test' : 'Test all sizes'}</button>
        {complete && !testing && (
          <button
            onClick={() => navigator.clipboard.writeText(asText(sizes, reached)).then(() => setCopied(true), () => setCopied(false))}
          >
            {copied ? 'Copied' : 'Copy the result'}
          </button>
        )}
      </p>
      {settings.refused && <p role="alert">{inDigits(settings.refused * SIGNALS.length)} points need more memory than this browser gives.</p>}
      <p className="note">
        The largest size writes 400 MB in every frame. The page needs about 700 MB for it.
      </p>
    </aside>
  );
}

function asText(sizes: number[], reached: Record<number, number>) {
  const rows = sizes.map(points => {
    const values = points * SIGNALS.length;
    return `${inDigits(values).padStart(11)} points  ${framesText(reached[points]).padStart(5)} frames per second  ${inWords(values * reached[points])} points per second`;
  });
  return ['ProEssentials in React, all points new in every frame', ...rows, 'https://gigasoft.com/react-high-performance-chart-live-demo/'].join('\n');
}
