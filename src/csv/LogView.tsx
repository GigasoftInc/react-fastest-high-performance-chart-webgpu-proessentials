import { useCallback, useEffect, useState, type DragEvent } from 'react';
import { inDigits } from '../numbers';
import './csv.css';
import { COLORS, LogChart, type Range } from './LogChart';
import { useLog, type Opened } from './useLog';

const EXAMPLE_ROWS = 1_000_000;

/** A CSV file as a chart. It stays in the browser. */
export function LogView() {
  const { opened, progress, error, open } = useLog();
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const paste = (event: ClipboardEvent) => {
      const file = event.clipboardData?.files[0];
      if (file) open(file);
    };
    window.addEventListener('paste', paste);
    return () => window.removeEventListener('paste', paste);
  }, [open]);

  function drop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) open(file);
  }

  return (
    <section
      className="log"
      data-dragging={dragging}
      onDragOver={event => { event.preventDefault(); setDragging(true); }}
      onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false); }}
      onDrop={drop}
    >
      <div className="controls">
        <div>
          <button className={opened ? undefined : 'main'} onClick={() => open(EXAMPLE_ROWS)}>Example log, 1 million rows</button>
          <label className="button">
            Open a CSV file
            <input
              type="file"
              accept=".csv,.txt,.tsv,.log,text/csv,text/plain"
              onChange={event => {
                const file = event.target.files?.[0];
                if (file) open(file);
                event.target.value = '';
              }}
            />
          </label>
        </div>
        {progress !== undefined && <progress value={progress} aria-label="Reading the file" />}
        {error && <p role="alert">{error}</p>}
      </div>
      {opened
        ? <OpenedLog key={`${opened.file.name} ${opened.file.lastModified} ${opened.log.x[0]} ${opened.seconds}`} {...opened} />
        : (
          <p className="log-empty">
            Open or drop a CSV file, a log of a machine for example, and each column with numbers becomes a signal. A first column with times becomes the time axis.
            The file stays in this browser, nothing is sent.
          </p>
        )}
    </section>
  );
}

function OpenedLog({ log, file, seconds }: Opened) {
  const [hidden, setHidden] = useState(() => log.columns.map((_, i) => i >= 5));
  const [range, setRange] = useState<Range>();
  const [saved, setSaved] = useState<string>();
  const columns = log.columns.map((column, i) => ({ ...column, color: COLORS[i % COLORS.length] })).filter((_, i) => !hidden[i]);
  const isExample = file.name === 'example-log.csv';

  useEffect(() => {
    if (!isExample) return;
    const address = URL.createObjectURL(file);
    setSaved(address);
    return () => URL.revokeObjectURL(address);
  }, [file, isExample]);

  const toggle = useCallback((column: number) => {
    setHidden(before => {
      const after = before.map((value, i) => (i === column ? !value : value));
      const shown = after.filter(value => !value).length;
      return shown > 0 && shown <= COLORS.length ? after : before;
    });
  }, []);

  return (
    <>
      <dl className="speed">
        <div><dd>{inDigits(log.rows)}</dd><dt>rows in {file.name}</dt></div>
        <div><dd>{seconds.toFixed(2)} s</dd><dt>to read {(file.size / 1e6).toFixed(file.size < 1e7 ? 1 : 0)} MB</dt></div>
        <div><dd>{inDigits(log.rows * columns.length)}</dd><dt>values in the chart</dt></div>
      </dl>
      <div className="controls">
        <div role="group" aria-label="Columns">
          {log.columns.map(({ name }, i) => (
            <button key={i} className="signal" aria-pressed={!hidden[i]} onClick={() => toggle(i)}>
              <span style={{ background: COLORS[i % COLORS.length] }} />{name}
            </button>
          ))}
        </div>
        <div>
          <button disabled={!range} onClick={() => setRange(undefined)}>Show all</button>
          {saved && <a href={saved} download={file.name}>Save the example as CSV</a>}
        </div>
        {log.leftOut.length > 0 && <p>Without numbers, left out: {log.leftOut.join(', ')}</p>}
      </div>
      <LogChart key={hidden.join()} log={log} columns={columns} range={range} onRange={setRange} />
    </>
  );
}
