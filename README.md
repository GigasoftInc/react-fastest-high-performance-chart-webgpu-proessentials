# React High Performance Chart: 100 Million Points, All New in Every Frame

The fastest React charting for live data. Five signals, up to 100 million points, and every single value is new in every frame. TypeScript, drawn on WebGPU by the C++ engine
of ProEssentials in WebAssembly. The chart gets a pointer to your values, it makes no copy.

**See this repo live now in your browser, and test the speed of your own computer:**
**[Live React high performance chart demo](https://gigasoft.com/react-high-performance-chart-live-demo/)**. Nothing to install.

![React high performance chart with five signals and 100 million points at 703 million points per second, beside it the frames per second for six sizes](docs/React-High-Performance-Chart-100-Million-Points-WebGPU-ProEssentials.jpg)

| Points, all new in every frame | Frames per second | Points per second |
| ---: | ---: | ---: |
| 400,000 | 165 | 66 million |
| 2,000,000 | 100 | 200 million |
| 5,000,000 | 50 | 250 million |
| 25,000,000 | 26 | 650 million |
| 50,000,000 | 14 | 700 million |
| 100,000,000 | 7 | 700 million |

Measured with this app in Chrome on a GeForce RTX 3090, a graphics card from 2020. "Test all sizes" in the app fills the table for your computer.

- [React chart library](https://gigasoft.com/react-chart-library), what the library does
- [proessentials-react on npm](https://www.npmjs.com/package/proessentials-react)
- [28 React chart examples](https://github.com/GigasoftInc/react-chart-examples-typescript-proessentials), one file each: line, bar, pie, contour, real-time, 3D
- [React 3D surface chart](https://github.com/GigasoftInc/react-3d-surface-chart-webgpu-proessentials), 1.8 million points on WebGPU, or your own picture
- [React 3D animation of DNA repair](https://github.com/GigasoftInc/react-3d-animation-molecular-modeling-visualization-dna-repair-proessentials), a molecular model with four enzymes at work
- [React real-time 3D surface](https://github.com/GigasoftInc/react-realtime-3d-surface-spectrogram-webgpu-proessentials), a ripple tank and a 3D spectrogram, all points new in every picture
- [React CT and MRI viewer](https://github.com/GigasoftInc/react-ct-mri-dicom-nifti-viewer-proessentials), opens DICOM and NIfTI, with 3D, slices, profile and histogram
- [React LiDAR viewer](https://github.com/GigasoftInc/react-lidar-point-cloud-viewer-las-laz-proessentials), opens LAS and LAZ, with map and cross section
- [React 3D weather radar](https://github.com/GigasoftInc/react-nexrad-3d-weather-radar-viewer-proessentials), live NEXRAD scans, storms in 3D
- [React real-time heatmap](https://github.com/GigasoftInc/react-realtime-heatmap-spectrogram-proessentials), live audio spectrogram with microphone
- [React candlestick chart with trading signals](https://github.com/GigasoftInc/react-candlestick-chart-trading-signals-proessentials)
- [React 3D surface, heatmap and candlestick examples](https://github.com/GigasoftInc/proessentials-js-react-charts), a smaller start with four charts
- [100 million points in JavaScript without React](https://github.com/GigasoftInc/proessentials-js-gigaprime2d)
- 100 million points in C#: [WPF](https://github.com/GigasoftInc/wpf-chart-fast-100m-points-proessentials),
  [WinForms](https://github.com/GigasoftInc/winforms-chart-100million-points-proessentials),
  [WinUI](https://github.com/GigasoftInc/winui-chart-fast-100m-points-proessentials)

---

## Run it

```
git clone https://github.com/GigasoftInc/react-fastest-high-performance-chart-webgpu-proessentials.git
cd react-fastest-high-performance-chart-webgpu-proessentials
npm install
npm start
```

Then open the address it prints.

---

## Zero copy: the chart gets a pointer

The values are written into the memory of the chart engine, and the chart reads them there. No array of objects, no JSON, no React state. Shortened from `src/feed.ts`:

```ts
// once
const values = Pesgo1.PeData.Y.allocate(signals * points);
Pesgo1.PeData.Y.useDataAtLocation(values, signals * points);

// in every frame
writer.write(values.array, start);
control.dataChanged();
Pesgo1.PeFunction.Force3dxVerticeRebuild = true;
control.invalidate();
```

`values.array` is fetched in every frame, because the memory moves when it grows.

What happens in a frame with 100 million points:

1. The app writes 400 MB of new values, in about 35 milliseconds.
2. The values are sent to the graphics card.
3. WebGPU compute shaders go through every value and keep the lowest and the highest one of each column of pixels.
4. The image is there, and the next frame begins.

---

## React does not slow it down

React renders the chart component when a setting changes, not when the data does. The page shows both counters: thousands of frames, a handful of renders. The loop runs beside React, from
`src/FastChart.tsx`:

```tsx
useFrames(running, () => {
  if (!feed.current || size.current !== points) return;
  if (feed.current.next()) stats.frame(points);
});
```

The numbers above the chart come through `useSyncExternalStore`, two times per second. Without React the same engine has the same speed.

---

## Nothing is lost

Many charts become fast by leaving out values. "Hide a spike" changes one single value among all of them, and it is visible at once, also among 100 million. "Zoom to it" shows the one value and
its neighbors.

---

## What fastest means here

Charts are fast in different ways. Some load the data once and then zoom, some add a few new points to old ones. This app shows the hardest case: all points are replaced in every frame, as in an
oscilloscope, a data acquisition system or a live filter.

LightningChart has published a comparison of twelve JavaScript chart libraries. Its test of this kind has 1 million points, 10 times per second. That is 10 million points per second.
[The numbers and their sources](https://gigasoft.com/fastest-javascript-chart).

---

## Your own data

"Your own data" opens a CSV file, a log of a machine for example. Each column with numbers becomes a signal, a first column with times becomes the time axis. The file stays in the browser.
"Example log" makes a file with 1 million rows, 52 MB. It is read in about half a second, in a worker, so the page does not stop.

The reader finds commas, semicolons and tabs by itself, a decimal comma, headings, gaps and columns with text. Times are written like `2026-12-01T06:30:15.250`, or as seconds or milliseconds
since 1970. A file can have up to 500 MB.

This part is in `src/csv`. The fast chart does not need it.

---

## What is in it

| file | shows |
| --- | --- |
| `src/FastChart.tsx` | The chart, the file to read first |
| `src/feed.ts` | The pointer, the new values and the next image |
| `src/signals.ts` | Endless random signals: a few small random blocks, copied in a random order |
| `src/useFrames.ts` | A loop beside React, as fast as the computer can |
| `src/frameStats.ts` | Counts frames outside of React, components read it with `useSyncExternalStore` |
| `src/SpeedNumbers.tsx`, `src/SpeedTable.tsx` | The numbers and the speed test |
| `src/settings.ts`, `src/Controls.tsx` | The state in one reducer, and plain React inputs for it |
| `src/useWebGpu.ts` | Tells when there is no graphics card for WebGPU |
| `src/csv` | The CSV reader with its worker, and a chart with a time axis and a popup |

It works with Strict Mode and with Next.js.

---

## Controls

| Input | Action |
| --- | --- |
| Points per frame | The size, from 400,000 to 100 million |
| Test all sizes | Measures each size for two seconds. "Copy the result" copies it as text |
| Start, Stop | New values in every frame, or the last image |
| Hide a spike, Zoom to it | One changed value among all of them |
| Zoom, or the mouse wheel in the chart | Shows a part. The scroll bar moves it, Show all goes back |
| Combine | All signals over each other |
| Vibration, Impact, Beat, Pressure, Valve | Gives this signal most of the space |
| Right click | Menu with export, colors, fonts and grid lines |

A graphics card with WebGPU is needed for this speed. Without it the processor draws the chart, with fewer points. The largest size needs about 700 MB of memory, a phone is offered up to 5 million points.

---

## License

ProEssentials is a commercial product, free for commercial use under USD 250,000 annual revenue. See [PEJS-LICENSE.md](PEJS-LICENSE.md) and
[gigasoft.com/license](https://gigasoft.com/license). The React component `proessentials-react` is MIT licensed.
