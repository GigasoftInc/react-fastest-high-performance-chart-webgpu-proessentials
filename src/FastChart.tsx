import { memo, useEffect, useRef, type Dispatch } from 'react';
import { Pesgo, type PesgoChart, type PesgoEnums } from 'proessentials-react';
import { BACKGROUND, chartColor, TEXT } from './colors';
import { createFeed, type Feed } from './feed';
import type { FrameStats } from './frameStats';
import { ALL, type Change, type Range, type Settings } from './settings';
import { SIGNALS } from './signals';
import { useFrames } from './useFrames';

interface Props {
  settings: Settings;
  stats: FrameStats;
  onChange: Dispatch<Change>;
}

/** Five signals, all values new in every frame. React renders this component when a setting changes, not when the data does. */
export const FastChart = memo(function FastChart({ settings, stats, onChange }: Props) {
  const { points, running, range, combined, highlighted, spike } = settings;
  const feed = useRef<Feed>(undefined);
  /** The points the chart has now. */
  const size = useRef(0);
  /** The chart also reports the zoom that it gets from here. Only its own zooms go to React. */
  const showing = useRef(false);

  useEffect(() => stats.rendered());
  useEffect(() => () => {
    feed.current?.free();
    feed.current = undefined;
    size.current = 0;
  }, []);

  useFrames(running, () => {
    if (!feed.current || size.current !== points) return;
    if (feed.current.next()) stats.frame(points);
  });

  function show(Pesgo1: PesgoChart) {
    if (size.current !== points) {
      const before = size.current;
      size.current = 0;
      try {
        feed.current!.resize(points);
      } catch (error) {
        // Not enough memory for this size, so back to the one before.
        if (before === 0) throw error;
        stats.failed();
        onChange({ points: before, refused: points });
        return;
      }
      size.current = points;
    }
    if (!running) feed.current!.spike(spike);
    showAxes(Pesgo1, combined, highlighted);
    showRange(Pesgo1, points, range);
    showing.current = true;
    feed.current!.redraw();
    showing.current = false;
  }

  return (
    <Pesgo
      className="chart"
      deps={[points, running, range, combined, highlighted, spike]}
      onInit={(Pesgo1, E, control) => {
        initialize(Pesgo1, E);
        feed.current = createFeed(Pesgo1, control);
        show(Pesgo1);

        const zoomed = () => { if (!showing.current) onChange({ range: visibleRange(Pesgo1) }); };
        Pesgo1.PeZoomIn.add(zoomed);
        Pesgo1.PeZoomOut.add(zoomed);
        Pesgo1.PeHorzScroll.add(zoomed);
      }}
      onUpdate={show}
    />
  );
});

/** The fast settings are the first five, the others are the look. */
function initialize(Pesgo1: PesgoChart, E: PesgoEnums) {
  Pesgo1.PeConfigure.RenderEngine = E.RenderEngine.Direct3D;
  Pesgo1.PeData.ComputeShader = true;
  Pesgo1.PeData.StagingBufferX = true;
  Pesgo1.PeData.StagingBufferY = true;
  // Keeps the lowest and the highest value in each column of pixels, and takes only the visible values when zoomed.
  Pesgo1.PeData.Filter2D3D = true;

  Pesgo1.PeData.Subsets = SIGNALS.length;
  // One list of X values for all signals.
  Pesgo1.PeData.DuplicateDataX = E.DuplicateData.PointIncrement;
  Pesgo1.PeData.NullDataValue = -9999999;
  Pesgo1.PeData.NullDataValueX = -9999999;
  Pesgo1.PeSpecial.AutoImageReset = false;
  Pesgo1.PeConfigure.Composite2D3D = E.Composite2D3D.Background;
  Pesgo1.PeConfigure.PrepareImages = true;
  Pesgo1.PeConfigure.CacheBmp = true;
  Pesgo1.PeConfigure.ImageAdjustLeft = 60;
  Pesgo1.PeUserInterface.Cursor.HourGlassThreshold = 2000000000;

  SIGNALS.forEach(({ name, unit, lowest, highest, color }, i) => {
    Pesgo1.PeGrid.MultiAxesSubsets[i] = 1;
    Pesgo1.PeGrid.WorkingAxis = i;
    Pesgo1.PeGrid.Configure.ManualScaleControlY = E.ManualScaleControl.MinMax;
    const { bottom, top } = lane(lowest, highest);
    Pesgo1.PeGrid.Configure.ManualMinY = bottom;
    Pesgo1.PeGrid.Configure.ManualMaxY = top;
    Pesgo1.PeString.YAxisLabel = `${name} ${unit}`;
    Pesgo1.PeColor.YAxis = chartColor(color);
    Pesgo1.PeColor.SubsetColors[i] = chartColor(color);
    Pesgo1.PeString.SubsetLabels[i] = name;
    Pesgo1.PePlot.SubsetLineTypes[i] = E.LineType.ThinSolid;
  });
  Pesgo1.PeGrid.WorkingAxis = 0;
  Pesgo1.PeGrid.Configure.ManualScaleControlX = E.ManualScaleControl.MinMax;
  Pesgo1.PeString.XAxisLabel = 'Sample';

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

  Pesgo1.PeUserInterface.Allow.Zooming = E.AllowZooming.None;
  Pesgo1.PeUserInterface.Scrollbar.ScrollingHorzZoom = true;
  Pesgo1.PeUserInterface.Scrollbar.MouseWheelFunction = E.MouseWheelFunction.HorizontalZoom;
  Pesgo1.PeUserInterface.Scrollbar.MouseWheelZoomFactor = 1.2;
  Pesgo1.PeUserInterface.Scrollbar.MouseWheelZoomEvents = true;
  Pesgo1.PeUserInterface.Allow.FocalRect = false;
  Pesgo1.PeUserInterface.Allow.TextExport = false;
  const { Menu } = Pesgo1.PeUserInterface;
  Menu.PlotMethod = Menu.DataShadow = Menu.MarkDataPoints = Menu.ShowLegend = Menu.DataPrecision = E.MenuControl.Hide;
}

/** A little space above and below a signal, so that the numbers of two axes do not meet. */
function lane(lowest: number, highest: number) {
  const space = (highest - lowest) * 0.07;
  return { bottom: lowest - space, top: highest + space };
}

function showAxes(Pesgo1: PesgoChart, combined: boolean, highlighted?: number) {
  if (combined) Pesgo1.PeGrid.OverlapMultiAxes[0] = SIGNALS.length;
  else Pesgo1.PeGrid.OverlapMultiAxes.clear();

  if (combined || highlighted === undefined) Pesgo1.PeGrid.MultiAxesProportions.clear();
  else SIGNALS.forEach((_, i) => { Pesgo1.PeGrid.MultiAxesProportions[i] = i === highlighted ? 0.8 : 0.05; });
}

/** The axis begins here, so the lines come in from outside. */
const FIRST_SAMPLE = 2;

function showRange(Pesgo1: PesgoChart, points: number, { from, to }: Range) {
  Pesgo1.PeGrid.Configure.ManualMinX = FIRST_SAMPLE;
  Pesgo1.PeGrid.Configure.ManualMaxX = points;
  // Both ends are samples, so the lines reach the edges.
  Pesgo1.PeGrid.Zoom.MinX = Math.max(FIRST_SAMPLE, Math.round(from * points));
  Pesgo1.PeGrid.Zoom.MaxX = Math.round(to * points);
  SIGNALS.forEach(({ lowest, highest }, i) => {
    Pesgo1.PeGrid.WorkingAxis = i;
    const { bottom, top } = lane(lowest, highest);
    Pesgo1.PeGrid.Zoom.MinY = bottom;
    Pesgo1.PeGrid.Zoom.MaxY = top;
  });
  Pesgo1.PeGrid.WorkingAxis = 0;
  Pesgo1.PeGrid.Zoom.Mode = from > 0 || to < 1;
}

function visibleRange(Pesgo1: PesgoChart): Range {
  const { Mode, MinX, MaxX } = Pesgo1.PeGrid.Zoom;
  if (!Mode) return ALL;
  const points = Pesgo1.PeData.Points;
  return { from: Math.max(0, MinX / points), to: Math.min(1, MaxX / points) };
}
