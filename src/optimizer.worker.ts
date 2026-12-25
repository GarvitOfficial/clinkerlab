import { optimise } from './model/optimise';
import type { Brief, Lib } from './model/engine';

self.onmessage = (e: MessageEvent<{ id: number; brief: Brief; lib: Lib }>) => {
  const { id, brief, lib } = e.data;
  try {
    const result = optimise(brief, lib);
    (self as unknown as Worker).postMessage({ id, result });
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, error: String(err) });
  }
};
