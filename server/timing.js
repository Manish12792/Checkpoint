import { AsyncLocalStorage } from 'node:async_hooks';

const requests = new AsyncLocalStorage();

export function withTiming(work) {
  return requests.run({start:performance.now(), durations:new Map()}, work);
}

// Callers supply fixed operation names only. Parallel durations may overlap.
export async function timed(name, work) {
  const request = requests.getStore();
  if (!request) return work();
  const start = performance.now();
  try {
    return await work();
  } finally {
    const elapsed = performance.now() - start;
    request.durations.set(name, (request.durations.get(name) || 0) + elapsed);
  }
}

export function timingHeader() {
  const {start,durations} = requests.getStore();
  return [...durations, ['total', performance.now()-start]]
    .map(([name,ms])=>name+';dur='+ms.toFixed(1)).join(', ');
}
