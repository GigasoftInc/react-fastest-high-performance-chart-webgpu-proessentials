import type { PesgoChart } from 'proessentials-react';
import { createWriter, SIGNALS } from './signals';

export interface Feed {
  /** Makes room for this many points in each signal. */
  resize: (points: number) => void;
  /** New values and a new image. The answer is false while the graphics card is not ready yet and nothing was drawn. */
  next: () => boolean;
  /** Changes one single value to the highest one of its axis, in the same frame. Without a sample the frame is as it was. */
  spike: (sample?: number) => void;
  free: () => void;
}

interface GpuStats {
  ok: boolean;
  /** What draws instead of the graphics card. */
  fallback?: string;
}

/** The signals move through the chart in this many seconds, however many points it has. */
const SECONDS = 10;
export const SPIKED = SIGNALS.findIndex(({ name }) => name === 'Pressure');

/**
 * The fast way from the values to the chart. They are written into the memory of the engine, and the chart gets a pointer to that place.
 * It makes no copy, and nothing goes through React.
 */
export function createFeed(Pesgo1: PesgoChart, control: PeControl): Feed {
  const { X, Y } = Pesgo1.PeData;
  let points = 0;
  let samples: ReturnType<typeof X.allocate> | undefined;
  let values: ReturnType<typeof Y.allocate> | undefined;
  let writer = createWriter(1);
  let seconds = 0;
  let last = 0;

  /** The array is fetched each time, because the memory moves when it grows. */
  function write() {
    writer.write(values!.array as Float32Array, Math.round((seconds % 1e5) / SECONDS * points));
    control.dataChanged();
  }

  function free() {
    X.useDataAtLocation();
    Y.useDataAtLocation();
    samples?.free();
    values?.free();
    samples = values = undefined;
  }

  return {
    resize(count) {
      free();
      points = count;
      samples = X.allocate(points);
      values = Y.allocate(SIGNALS.length * points);
      writer = createWriter(points);

      const numbers = samples.array;
      for (let i = 0; i < points; i++) numbers[i] = i + 1;
      write();

      Pesgo1.PeData.Points = points;
      X.useDataAtLocation(samples, points);
      Y.useDataAtLocation(values, SIGNALS.length * points);
    },

    next() {
      const now = performance.now();
      seconds += Math.min(now - last, 250) / 1000;
      last = now;
      write();
      const { ok, fallback } = (control as { gpuStats?: GpuStats }).gpuStats ?? {};
      if (ok) {
        Pesgo1.PeData.ReuseDataX = true;
        Pesgo1.PeFunction.Force3dxVerticeRebuild = true;
        control.invalidate();
      } else if (fallback) {
        // Without WebGPU the processor draws the whole image.
        Pesgo1.PeFunction.ReinitializeResetImage();
      }
      return Boolean(ok || fallback);
    },

    spike(sample) {
      write();
      if (sample !== undefined) values!.array[SPIKED * points + sample] = SIGNALS[SPIKED].highest;
    },

    free,
  };
}
