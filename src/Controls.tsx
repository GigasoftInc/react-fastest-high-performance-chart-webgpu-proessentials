import type { Dispatch } from 'react';
import { ALL, type Change, type Settings } from './settings';
import { SIGNALS } from './signals';

interface Props {
  settings: Settings;
  onChange: Dispatch<Change>;
}

/** The slider goes from all points at 0 to a ten thousandth of them at 100. */
const STEPS = 25;

export function Controls({ settings, onChange }: Props) {
  const { points, running, range, combined, highlighted, spike } = settings;
  const width = range.to - range.from;
  const whole = width === 1;

  function zoom(width: number, middle = (range.from + range.to) / 2) {
    const from = Math.min(Math.max(middle - width / 2, 0), 1 - width);
    onChange({ range: width === 1 ? ALL : { from, to: from + width } });
  }

  return (
    <div className="controls">
      <div>
        <button aria-pressed={running} onClick={() => onChange({ running: !running })}>{running ? 'Stop' : 'Start'}</button>
        <button onClick={() => onChange({ running: false, range: ALL, spike: Math.floor((0.05 + 0.9 * Math.random()) * points) })}>Hide a spike</button>
        {spike !== undefined && (
          <button onClick={() => onChange({ range: around(spike, points) })}>Zoom to it</button>
        )}
      </div>
      <div>
        <label>
          Zoom
          <input
            type="range" min={0} max={100} value={-Math.log10(width) * STEPS}
            onChange={event => zoom(10 ** (-event.target.valueAsNumber / STEPS))}
          />
        </label>
        <button disabled={whole} onClick={() => onChange({ range: ALL })}>Show all</button>
        <button aria-pressed={combined} onClick={() => onChange({ combined: !combined, highlighted: undefined })}>Combine</button>
      </div>
      <div role="group" aria-label="Signals">
        {SIGNALS.map(({ name, color }, i) => (
          <button
            key={name}
            className="signal"
            aria-pressed={highlighted === i}
            onClick={() => onChange({ highlighted: highlighted === i ? undefined : i, combined: false })}
          >
            <span style={{ background: color }} />{name}
          </button>
        ))}
      </div>
    </div>
  );
}

function around(sample: number, points: number) {
  const width = Math.min(400 / points, 1);
  const from = Math.min(Math.max(sample / points - width / 2, 0), 1 - width);
  return { from, to: from + width };
}
