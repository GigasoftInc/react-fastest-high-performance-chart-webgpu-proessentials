import { AMBER, BLUE, GREEN, PINK, VIOLET } from './colors';

export interface Signal {
  name: string;
  unit: string;
  lowest: number;
  highest: number;
  color: string;
  /** How many blocks the signal has, from calm to strong. */
  strengths: number;
  /** One value of a block. x goes from 0 to 1 within the block, strength from 0 to 1. */
  value: (x: number, strength: number) => number;
  /** The strength of the signal, block after block. It is repeated without a jump. */
  course: (count: number) => number[];
}

const TURN = 2 * Math.PI;
const noise = () => Math.random() + Math.random() - 1;

/** Whole numbers of waves in a block, so that every block continues the one before. */
export const SIGNALS: Signal[] = [
  {
    name: 'Vibration', unit: 'g', lowest: -5, highest: 5, color: PINK, strengths: 48,
    value: (x, strength) => strength * (3 * Math.sin(8 * TURN * x) + 1.2 * Math.sin(21 * TURN * x)) + 0.25 * noise(),
    course: count => bursts(count, 14),
  },
  {
    name: 'Impact', unit: 'V', lowest: -10, highest: 10, color: AMBER, strengths: 48,
    value: (x, strength) => strength * 9 * Math.exp(-9 * x) * Math.cos(12 * TURN * x) + 0.3 * noise(),
    course: count => Array.from({ length: count }, () => (Math.random() < 0.06 ? 0.2 + 0.8 * Math.random() : 0)),
  },
  {
    name: 'Beat', unit: 'mV', lowest: -100, highest: 100, color: GREEN, strengths: 64,
    value: (x, strength) => strength * 90 * Math.sin(16 * TURN * x) + 2 * noise(),
    course: count => Array.from({ length: count }, (_, i) => Math.abs(Math.sin(8 * TURN * i / count)) * (0.7 + 0.3 * Math.sin(3 * TURN * i / count))),
  },
  {
    name: 'Pressure', unit: 'bar', lowest: 0, highest: 10, color: BLUE, strengths: 128,
    value: (x, strength) => 1 + 8 * strength + 0.12 * Math.sin(3 * TURN * x) + 0.15 * noise(),
    course: count => wander(count),
  },
  {
    name: 'Valve', unit: 'V', lowest: 0, highest: 30, color: VIOLET, strengths: 4,
    value: (_, strength) => 3 + 24 * strength + 0.6 * noise(),
    course: count => steps(count, 26),
  },
];

/** Bursts of different height and length. */
function bursts(count: number, number: number) {
  const course = new Array<number>(count).fill(0.06);
  for (let burst = 0; burst < number; burst++) {
    const middle = count * (burst + Math.random()) / number;
    const width = count / number * (0.12 + 0.3 * Math.random());
    const height = 0.3 + 0.7 * Math.random();
    for (let i = 0; i < count; i++) {
      const distance = Math.min(Math.abs(i - middle), count - Math.abs(i - middle)) / width;
      course[i] = Math.max(course[i], height * Math.exp(-distance * distance));
    }
  }
  return course;
}

/** Slow waves of random size on top of each other. */
function wander(count: number) {
  const waves = Array.from({ length: 24 }, (_, i) => ({ turns: i + 1, size: Math.random() / (i + 1), start: Math.random() * TURN }));
  const course = Array.from({ length: count }, (_, i) =>
    waves.reduce((sum, { turns, size, start }) => sum + size * Math.sin(turns * TURN * i / count + start), 0));
  const low = Math.min(...course), high = Math.max(...course);
  return course.map(value => (value - low) / (high - low));
}

/** A position that is kept for a while. */
function steps(count: number, number: number) {
  const ends = Array.from({ length: number }, () => Math.random() * count).sort((a, b) => a - b);
  let step = 0, position = 0;
  return Array.from({ length: count }, (_, i) => {
    while (step < number && i >= ends[step]) {
      position = (position + 1 + Math.floor(Math.random() * 3)) % 4;
      step++;
    }
    return position / 3;
  });
}

export interface Writer {
  /** Writes the values of all signals, one signal after the other, beginning with this sample. */
  write: (values: Float32Array, start: number) => void;
}

const COURSE = 1024;

/**
 * Endless signals. Random values are slow to make, copying is fast: a few small blocks are made once, and every frame is put together from copies of them.
 * So 100 million new values take a few hundredths of a second.
 */
export function createWriter(points: number): Writer {
  // About 500 blocks across the chart.
  const length = Math.min(16384, Math.max(256, 2 ** Math.round(Math.log2(points / 500))));
  const signals = SIGNALS.map(({ strengths, value, course }) => {
    const blocks = Array.from({ length: strengths }, (_, i) =>
      Float32Array.from({ length }, (_, sample) => value(sample / length, i / (strengths - 1))));
    return course(COURSE).map(strength => blocks[Math.round(strength * (strengths - 1))]);
  });

  return {
    write(values, start) {
      signals.forEach((blocks, signal) => {
        const end = (signal + 1) * points;
        let at = signal * points;
        let next = Math.floor(start / length);
        let skip = start % length;
        while (at < end) {
          const block = blocks[next++ % COURSE];
          const piece = skip > 0 || at + length > end ? block.subarray(skip, skip + end - at) : block;
          values.set(piece, at);
          at += piece.length;
          skip = 0;
        }
      });
    },
  };
}
