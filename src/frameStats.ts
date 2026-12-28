export interface Speed {
  /** Images the chart has drawn. */
  frames: number;
  /** How often React has rendered the chart component. */
  renders: number;
  perSecond: number;
  /** Average frames per second, by the number of points. */
  reached: Record<number, number>;
}

export type FrameStats = ReturnType<typeof createFrameStats>;

/** Counts the frames outside of React. Components read the result with useSyncExternalStore, a few times per second. */
export function createFrameStats() {
  let speed: Speed = { frames: 0, renders: 0, perSecond: 0, reached: {} };
  let frames = 0;
  let renders = 0;
  let points = 0;
  let start = 0;
  let last = 0;
  let counted = 0;
  /** All frames of this size and their time, without the first ones. */
  let measured = { frames: 0, ms: 0 };
  let warm = false;
  const listeners = new Set<() => void>();
  let waiting: { points: number; ms: number; done: (reached: boolean) => void } | undefined;

  function publish(changed: Partial<Speed>) {
    speed = { ...speed, frames, renders, ...changed };
    for (const listener of listeners) listener();
  }

  return {
    /** After each frame, with the points it has. */
    frame(of: number) {
      const now = performance.now();
      frames++;
      // The first frame after a pause or with another size says nothing about the speed.
      if (of !== points || now - last > 2000) {
        points = of;
        start = now;
        counted = 0;
        measured = { frames: 0, ms: 0 };
        warm = false;
      } else {
        counted++;
      }
      last = now;
      if (now - start < 500 || counted < 3) return;

      const perSecond = counted / (now - start) * 1000;
      if (warm) measured = { frames: measured.frames + counted, ms: measured.ms + now - start };
      warm = true;
      start = now;
      counted = 0;
      const average = measured.ms > 0 ? measured.frames / measured.ms * 1000 : perSecond;
      publish({ perSecond, reached: { ...speed.reached, [of]: average } });
      if (waiting?.points === of && measured.ms >= waiting.ms) {
        waiting.done(true);
        waiting = undefined;
      }
    },
    rendered() {
      renders++;
    },
    stopped() {
      publish({ perSecond: 0 });
    },
    /** Waits until this size has been measured for a while. The answer is false when the size does not work. */
    measure(ofPoints: number, ms: number) {
      return new Promise<boolean>(done => { waiting = { points: ofPoints, ms, done }; });
    },
    failed() {
      waiting?.done(false);
      waiting = undefined;
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    current: () => speed,
  };
}
