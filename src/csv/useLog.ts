import { useCallback, useEffect, useRef, useState } from 'react';
import type { Reply, Request } from './csv.worker';
import type { Log } from './readCsv';

export interface Opened {
  log: Log;
  file: File;
  seconds: number;
}

const LARGEST_FILE = 500e6;

/** Reads CSV files in a worker, so the page does not stop. Another file ends the one before. */
export function useLog() {
  const [opened, setOpened] = useState<Opened>();
  /** From 0 to 1 while a file is read. */
  const [progress, setProgress] = useState<number>();
  const [error, setError] = useState<string>();
  const worker = useRef<Worker>(undefined);

  const stop = useCallback(() => {
    worker.current?.terminate();
    worker.current = undefined;
  }, []);
  useEffect(() => stop, [stop]);

  const open = useCallback((request: Request) => {
    stop();
    setError(undefined);
    if (request instanceof File && request.size > LARGEST_FILE) {
      setProgress(undefined);
      setError('Please choose a file with less than 500 MB.');
      return;
    }
    setProgress(0);
    worker.current = new Worker(new URL('./csv.worker.ts', import.meta.url), { type: 'module' });
    const failed = (message: string) => {
      stop();
      setProgress(undefined);
      setError(message);
    };
    worker.current.onerror = () => failed('This file could not be read.');
    worker.current.onmessage = ({ data }: MessageEvent<Reply>) => {
      if (data.kind === 'progress') setProgress(data.share);
      else if (data.kind === 'failed') failed(data.message);
      else {
        stop();
        setProgress(undefined);
        setOpened(data);
      }
    };
    worker.current.postMessage(request);
  }, [stop]);

  return { opened, progress, error, open };
}
