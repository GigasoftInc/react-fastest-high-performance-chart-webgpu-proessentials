import { makeExampleLog } from './exampleLog';
import { readCsv, type Log } from './readCsv';

/** A file to read, or the number of rows for an example. */
export type Request = File | number;

export type Reply =
  | { kind: 'progress'; share: number }
  | { kind: 'done'; log: Log; file: File; seconds: number }
  | { kind: 'failed'; message: string };

const reply = (message: Reply, transfer: Transferable[] = []) => postMessage(message, { transfer });

onmessage = async ({ data }: MessageEvent<Request>) => {
  try {
    const file = typeof data === 'number' ? makeExampleLog(data) : data;
    const start = performance.now();
    const log = await readCsv(file, share => reply({ kind: 'progress', share }));
    reply({ kind: 'done', log, file, seconds: (performance.now() - start) / 1000 }, [log.x.buffer, ...log.columns.map(({ values }) => values.buffer)]);
  } catch (error) {
    reply({ kind: 'failed', message: (error as Error).message });
  }
};
