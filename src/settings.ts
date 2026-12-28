/** The visible part of the chart, from 0 to 1. */
export interface Range {
  from: number;
  to: number;
}

export const ALL: Range = { from: 0, to: 1 };

export interface Settings {
  /** In each signal. */
  points: number;
  running: boolean;
  range: Range;
  /** All signals over each other instead of one below the other. */
  combined: boolean;
  /** This signal gets most of the space. */
  highlighted?: number;
  /** One single value that is changed. */
  spike?: number;
  /** A size that this computer refused, in points of each signal. */
  refused?: number;
}

export type Change = Partial<Settings>;

/** Points in each of the five signals. */
export const SIZES = [80_000, 400_000, 1_000_000, 5_000_000, 10_000_000, 20_000_000];

/** The larger ones need several hundred megabytes, too much for a phone. Without WebGPU they would take seconds for one frame. */
export function offeredSizes(webGpu: boolean) {
  if (!webGpu) return SIZES.slice(0, 2);
  const isPhone = Math.min(window.innerWidth, window.innerHeight) < 600;
  return isPhone ? SIZES.slice(0, 3) : SIZES;
}

export const START: Settings = {
  points: SIZES[1],
  running: true,
  range: ALL,
  combined: false,
};

export function change(settings: Settings, changed: Change): Settings {
  return {
    ...settings,
    // The spike belongs to the frame it was put into.
    ...((changed.running || changed.points) && { spike: undefined }),
    ...(changed.points && { range: ALL, refused: undefined }),
    ...changed,
  };
}
