import { useSyncExternalStore } from 'react';
import { SPIKED } from './feed';
import type { FrameStats } from './frameStats';
import type { Settings } from './settings';
import { framesText, inDigits, inWords } from './numbers';
import { SIGNALS } from './signals';

interface Props {
  stats: FrameStats;
  settings: Settings;
}

/** What the chart does at this moment on this computer. */
export function SpeedNumbers({ stats, settings }: Props) {
  const { points, running, spike } = settings;
  const { frames, renders, perSecond, reached } = useSyncExternalStore(stats.subscribe, stats.current, stats.current);
  const values = SIGNALS.length * points;
  // Stopped, the speed that this size has reached stays.
  const speed = running ? perSecond : reached[points];
  return (
    <>
      <dl className="speed" data-running={running}>
        <div><dd>{inDigits(values)}</dd><dt>points, all new in every frame</dt></div>
        <div><dd>{speed ? framesText(speed) : '-'}</dd><dt>frames per second</dt></div>
        <div><dd>{speed ? inWords(values * speed) : '-'}</dd><dt>points per second</dt></div>
      </dl>
      <dl className="proof">
        <div><dt>New values per frame</dt><dd>{inDigits(values * 4 / 1e6)} MB</dd></div>
        <div><dt>Copies made by the chart</dt><dd>0</dd></div>
        <div><dt>Frames drawn</dt><dd>{inDigits(frames)}</dd></div>
        <div><dt>React renders of the chart</dt><dd>{renders}</dd></div>
        {spike !== undefined && (
          <div className="spike"><dt>One value changed</dt><dd>{SIGNALS[SPIKED].name}, sample {inDigits(spike + 1)}</dd></div>
        )}
      </dl>
    </>
  );
}
