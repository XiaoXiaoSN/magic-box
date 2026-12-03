import { execute } from './execute';

self.onmessage = async ({ data }) => {
  try {
    self.postMessage({ results: await execute(data.pkg, data.request) });
  } catch (e) {
    self.postMessage({
      error: e instanceof Error ? e.message.slice(0, 1000) : 'Execution failed',
    });
  }
};
