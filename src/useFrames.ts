import { useEffect, useRef } from 'react';

/**
 * Calls the latest version of a function again and again, beside React and as fast as the computer can.
 * A timer and not requestAnimationFrame, which never goes beyond the speed of the screen.
 */
export function useFrames(active: boolean, step: () => void) {
  const latest = useRef(step);
  useEffect(() => { latest.current = step; });

  useEffect(() => {
    if (!active) return;
    let timer = setTimeout(function next() {
      if (!document.hidden) latest.current();
      timer = setTimeout(next, 0);
    }, 0);
    return () => clearTimeout(timer);
  }, [active]);
}
