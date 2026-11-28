/// <reference lib="webworker" />
/**
 * Runs the DEMO ML sandbox off the main thread so training (~200 k gradient
 * steps over ~7 000 khoroo-months) never blocks map interaction.
 */
import { runDemoSandbox } from '../utils/mlDemoSandbox';

self.onmessage = (e: MessageEvent<{ seed: number }>) => {
  const t0 = performance.now();
  try {
    const result = runDemoSandbox(e.data?.seed ?? 20261127);
    (self as unknown as Worker).postMessage({ ok: true, result, ms: Math.round(performance.now() - t0) });
  } catch (err) {
    (self as unknown as Worker).postMessage({ ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
