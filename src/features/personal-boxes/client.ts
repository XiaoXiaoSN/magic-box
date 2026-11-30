import type { Package, Result } from '../../../packages/magic-box-sdk/schema';
export function runPersonal(
  pkg: Package,
  request: unknown,
  signal: AbortSignal,
): Promise<Result[]> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const worker = new Worker(
      new URL(
        '../../../packages/magic-box-sdk/personal.worker.ts',
        import.meta.url,
      ),
      { type: 'module' },
    );
    const finish = () => {
      worker.terminate();
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
    };
    const fail = (message: string) => {
      finish();
      reject(new Error(message));
    };
    const abort = () => fail('Cancelled');
    const timer = setTimeout(() => fail('Worker timed out'), 8000);
    signal.addEventListener('abort', abort, { once: true });
    worker.onerror = (e) => {
      e.preventDefault();
      fail('Worker failed');
    };
    worker.onmessageerror = () => fail('Invalid worker message');
    worker.onmessage = ({ data }) => {
      finish();
      if (data.error !== undefined) reject(Error(data.error));
      else resolve(data.results);
    };
    try {
      worker.postMessage({ pkg, request });
    } catch {
      fail('Cannot start request');
    }
  });
}
