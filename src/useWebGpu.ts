import { useEffect, useState } from 'react';

/** Whether the browser has a graphics card for WebGPU, undefined until it has answered. */
export function useWebGpu() {
  const [available, setAvailable] = useState<boolean>();

  useEffect(() => {
    let mounted = true;
    const answer = (found: boolean) => { if (mounted) setAvailable(found); };
    const { gpu } = navigator as { gpu?: { requestAdapter: () => Promise<object | null> } };
    if (gpu) gpu.requestAdapter().then(adapter => answer(adapter !== null), () => answer(false));
    else answer(false);
    return () => { mounted = false; };
  }, []);

  return available;
}
