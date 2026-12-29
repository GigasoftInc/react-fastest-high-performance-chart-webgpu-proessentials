import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { Pesgo, type PesgoChart, type PesgoEnums } from 'proessentials-react';
import { AMBER, BACKGROUND, BLUE, chartColor, GREEN, PINK, TEXT, VIOLET } from '../colors';
import type { Column, Log } from './readCsv';

export const COLORS = [BLUE, AMBER, GREEN, PINK, VIOLET, '#3fd6c6', '#ff8a5c', '#c5cf4a'];

/** The visible part, in the numbers of the X axis. */
export interface Range {
  from: number;
  to: number;
}

export interface Shown extends Column {
  color: string;
}

interface Props {
  log: Log;
  /** They stay the same as long as this component lives, others need a new one. */
  columns: Shown[];
  range?: Range;
  onRange: (range?: Range) => void;
}

const NO_VALUE = -9999999;
const DAY = 86400000;
/** So few rows need no graphics card. */
const SMALL = 10000;

/** Each column of a log below the other, on one time axis. */
export function LogChart({ log, columns, range, onRange }: Props) {
  const chart = useRef<PesgoChart>(null);
  const free = useRef<() => void>(undefined);
  /** The chart also reports the zoom that it gets from here. Only its own zooms go to React. */
  const showing = useRef(false);
  const [pointed, setPointed] = useState<{ x: number; y: number; row: number }>();

  useEffect(() => () => {
    free.current?.();
    free.current = undefined;
  }, []);

  function show(Pesgo1: PesgoChart) {
    showRange(Pesgo1, log, columns, range);
    showing.current = true;
    Pesgo1.PeFunction.ReinitializeResetImage();
    showing.current = false;
  }

  function pointAt(event: PointerEvent<HTMLDivElement>) {
    const { left, top } = event.currentTarget.getBoundingClientRect();
    const [x, y] = [event.clientX - left, event.clientY - top];
    const place = chart.current?.PeFunction.ConvPixelToGraph(x, y);
    return place?.ok ? { x, y, row: nearestRow(log.x, fromAxis(log, place.graphX)) } : undefined;
  }

  return (
    <div className="log-chart">
      <Pesgo
        ref={chart}
        className="chart"
        deps={[range]}
        onInit={(Pesgo1, E) => {
          initialize(Pesgo1, E, log, columns);
          free.current = passValues(Pesgo1, log, columns);
          show(Pesgo1);
          const zoomed = () => {
            if (showing.current) return;
            const { Mode, MinX, MaxX } = Pesgo1.PeGrid.Zoom;
            onRange(Mode ? { from: MinX, to: MaxX } : undefined);
          };
          Pesgo1.PeZoomIn.add(zoomed);
          Pesgo1.PeZoomOut.add(zoomed);
          Pesgo1.PeHorzScroll.add(zoomed);
        }}
        onUpdate={Pesgo1 => {
          // The values stay the same, so they are not sent to the graphics card again.
          Pesgo1.PeData.ReuseDataX = true;
          Pesgo1.PeData.ReuseDataY = true;
          show(Pesgo1);
        }}
        onPointerDown={event => setPointed(pointAt(event))}
        onPointerMove={event => setPointed(pointAt(event))}
        onPointerLeave={event => { if (event.pointerType === 'mouse') setPointed(undefined); }}
      />
      {pointed && (
        <>
          <div className="log-line" style={{ left: pointed.x }} />
          <dl className="log-popup" style={{ '--x': `${pointed.x}px`, '--y': `${pointed.y}px` } as CSSProperties}>
            <dt>{log.kind === 'time' ? 'Time' : log.xName}</dt>
            <dd>{log.kind === 'time' ? timeText(log.x[pointed.row]) : log.x[pointed.row].toLocaleString('en-US')}</dd>
            {columns.map(({ name, values, color }) => (
              <div key={name}>
                <dt style={{ color }}>{name}</dt>
                <dd>{Number.isNaN(values[pointed.row]) ? '-' : Number(values[pointed.row].toPrecision(6)).toLocaleString('en-US', { maximumFractionDigits: 6 })}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </div>
  );
}

function initialize(Pesgo1: PesgoChart, E: PesgoEnums, log: Log, columns: Shown[]) {
  if (log.rows > SMALL) {
    Pesgo1.PeConfigure.RenderEngine = E.RenderEngine.Direct3D;
    Pesgo1.PeData.ComputeShader = true;
    Pesgo1.PeData.StagingBufferX = true;
    Pesgo1.PeData.StagingBufferY = true;
  } else {
    Pesgo1.PeConfigure.RenderEngine = E.RenderEngine.Direct2D;
  }

  Pesgo1.PeData.Subsets = columns.length;
  Pesgo1.PeData.Points = log.rows;
  Pesgo1.PeData.DuplicateDataX = E.DuplicateData.PointIncrement;
  Pesgo1.PeData.UsingXDataii = true;
  Pesgo1.PeData.DateTimeMode = log.kind === 'time';
  Pesgo1.PeData.NullDataValue = NO_VALUE;
  Pesgo1.PeData.NullDataValueX = NO_VALUE;
  Pesgo1.PePlot.Option.NullDataGaps = true;
  Pesgo1.PeSpecial.AutoImageReset = false;
  Pesgo1.PeConfigure.Composite2D3D = E.Composite2D3D.Background;
  Pesgo1.PeConfigure.PrepareImages = true;
  Pesgo1.PeConfigure.CacheBmp = true;
  Pesgo1.PeConfigure.ImageAdjustLeft = 60;
  Pesgo1.PeUserInterface.Cursor.HourGlassThreshold = 2000000000;

  columns.forEach(({ name, color, ...column }, i) => {
    const { bottom, top } = lane(column);
    Pesgo1.PeGrid.MultiAxesSubsets[i] = 1;
    Pesgo1.PeGrid.WorkingAxis = i;
    Pesgo1.PeGrid.Configure.ManualScaleControlY = E.ManualScaleControl.MinMax;
    Pesgo1.PeGrid.Configure.ManualMinY = bottom;
    Pesgo1.PeGrid.Configure.ManualMaxY = top;
    Pesgo1.PeString.YAxisLabel = name;
    Pesgo1.PeColor.YAxis = chartColor(color);
    Pesgo1.PeColor.SubsetColors[i] = chartColor(color);
    Pesgo1.PeString.SubsetLabels[i] = name;
    Pesgo1.PePlot.SubsetLineTypes[i] = E.LineType.ThinSolid;
  });
  Pesgo1.PeGrid.WorkingAxis = 0;
  Pesgo1.PeGrid.Configure.ManualScaleControlX = E.ManualScaleControl.MinMax;
  Pesgo1.PeString.XAxisLabel = log.kind === 'time' ? '' : log.xName;

  Pesgo1.PeString.MainTitle = '';
  Pesgo1.PeString.SubTitle = '';
  Pesgo1.PeColor.BitmapGradientMode = false;
  Pesgo1.PeColor.QuickStyle = E.QuickStyle.DarkNoBorder;
  Pesgo1.PeColor.Desk = chartColor(BACKGROUND);
  Pesgo1.PeColor.GraphBackground = chartColor(BACKGROUND);
  Pesgo1.PeColor.GraphForeground = chartColor(TEXT);
  Pesgo1.PeColor.Text = chartColor(TEXT);
  Pesgo1.PeGrid.GridBands = false;
  Pesgo1.PeFont.Fixed = true;
  Pesgo1.PeFont.FontSize = E.FontSize.Medium;
  Pesgo1.PeLegend.Show = false;
  Pesgo1.PePlot.DataShadows = E.DataShadows.None;

  Pesgo1.PeUserInterface.Allow.Zooming = E.AllowZooming.Horizontal;
  Pesgo1.PeUserInterface.Allow.ZoomStyle = E.ZoomStyle.Ro2Not;
  Pesgo1.PeUserInterface.Scrollbar.ScrollingHorzZoom = true;
  Pesgo1.PeUserInterface.Scrollbar.MouseWheelFunction = E.MouseWheelFunction.HorizontalZoom;
  Pesgo1.PeUserInterface.Scrollbar.MouseWheelZoomFactor = 1.2;
  Pesgo1.PeUserInterface.Scrollbar.MouseWheelZoomEvents = true;
  Pesgo1.PeUserInterface.Allow.FocalRect = false;
  const { Menu } = Pesgo1.PeUserInterface;
  Menu.PlotMethod = Menu.DataShadow = Menu.MarkDataPoints = Menu.ShowLegend = Menu.DataPrecision = E.MenuControl.Hide;
}

/** Puts the values into the memory of the engine, where the chart reads them. Returns a function that gives the memory back. */
function passValues(Pesgo1: PesgoChart, log: Log, columns: Shown[]) {
  const { Xii, Y } = Pesgo1.PeData;
  const x = Xii.allocate(log.rows);
  const y = Y.allocate(columns.length * log.rows);
  const places = x.array;
  for (let i = 0; i < log.rows; i++) places[i] = toAxis(log, log.x[i]);
  const values = y.array;
  columns.forEach((column, i) => {
    const start = i * log.rows;
    values.set(column.values, start);
    for (let row = 0; row < log.rows; row++) if (Number.isNaN(column.values[row])) values[start + row] = NO_VALUE;
  });
  Xii.useDataAtLocation(x, log.rows);
  Y.useDataAtLocation(y, columns.length * log.rows);
  Pesgo1.PeFunction.Force3dxVerticeRebuild = true;

  return () => {
    Xii.useDataAtLocation();
    Y.useDataAtLocation();
    x.free();
    y.free();
  };
}

function showRange(Pesgo1: PesgoChart, log: Log, columns: Column[], range?: Range) {
  // On the graphics card the lines come in from outside, one row in ten thousand is not missed.
  const first = toAxis(log, log.x[log.rows > SMALL ? 1 : 0]);
  const last = toAxis(log, log.x[log.rows - 1]);
  Pesgo1.PeGrid.Configure.ManualMinX = first;
  Pesgo1.PeGrid.Configure.ManualMaxX = last;
  const from = Math.max(range?.from ?? first, first);
  const to = Math.min(range?.to ?? last, last);
  Pesgo1.PeGrid.Zoom.MinX = from;
  Pesgo1.PeGrid.Zoom.MaxX = to;
  columns.forEach((column, i) => {
    const { bottom, top } = lane(column);
    Pesgo1.PeGrid.WorkingAxis = i;
    Pesgo1.PeGrid.Zoom.MinY = bottom;
    Pesgo1.PeGrid.Zoom.MaxY = top;
  });
  Pesgo1.PeGrid.WorkingAxis = 0;
  Pesgo1.PeGrid.Zoom.Mode = range !== undefined;

  // Many points: the lowest and the highest one in each column of pixels. A few are drawn as they are.
  const visible = nearestRow(log.x, fromAxis(log, to)) - nearestRow(log.x, fromAxis(log, from));
  Pesgo1.PeData.Filter2D3D = log.rows > 5_000_000 || visible > 200_000;
}

/** A little space above and below, also for a column that never changes. */
function lane({ lowest, highest }: Pick<Column, 'lowest' | 'highest'>) {
  const space = (highest - lowest || Math.abs(highest) || 1) * 0.07;
  return { bottom: lowest - space, top: highest + space };
}

/** The chart counts times in days since the end of 1899, as .NET and Excel do. */
const toAxis = ({ kind }: Log, x: number) => (kind === 'time' ? x / DAY + 25569 : x);
const fromAxis = ({ kind }: Log, x: number) => (kind === 'time' ? (x - 25569) * DAY : x);

function nearestRow(x: Float64Array, place: number) {
  let low = 0;
  let high = x.length - 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (x[middle] < place) low = middle + 1;
    else high = middle;
  }
  return low > 0 && place - x[low - 1] < x[low] - place ? low - 1 : low;
}

const timeText = (milliseconds: number) => new Date(milliseconds).toISOString().slice(0, 23).replace('T', ' ');
