import { timed } from './timing.js';

// One bounded queue per upstream. Retries re-enter the queue and respect cooldowns.
export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export function transport({ fetcher = fetch, interval = 300, timeout = 6000, metric = 'upstream', concurrency = 1,
  wait = ms => new Promise(resolve => setTimeout(resolve, ms)), now = Date.now } = {}) {
  let tail = Promise.resolve(), nextStart = 0, pending = 0;
  const running = new Set();
  async function once(url, options, deadline) {
    if (pending >= 48) throw new ApiError(503, 'Provider queue is busy');
    pending++;
    // Serialize starts, not downloads. A 429 can extend the wait while we sleep.
    const start = tail.then(async () => {
      if (running.size >= concurrency) await Promise.race(running);
      for (;;) {
        if (cooldown > now()) throw new ApiError(429, 'Provider is cooling down');
        if (Math.max(now(),nextStart) >= deadline) throw new ApiError(503,'Provider request budget exceeded');
        if (nextStart <= now()) break;
        await wait(nextStart - now());
      }
      nextStart = now() + interval;
    });
    const task = start.then(async () => {
      let response;
      try {
        response = await fetcher(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(Math.max(1, Math.min(timeout,deadline-now()))) });
        if (response.status === 429) {
          const value = response.headers.get('retry-after');
          const seconds = value && /^\d+$/.test(value) ? Number(value) : 0;
          const until = seconds ? now() + 1000 * seconds : Date.parse(value);
          nextStart = Math.max(nextStart, Number.isFinite(until) ? until : now() + 1000);
          // Reject queued calls during a long provider cooldown.
          if (nextStart - now() > 3000) cooldown = nextStart;
        }
        if (!response.ok) throw new ApiError(response.status, 'Provider request failed');
        return await response.json();
      } catch (error) {
        if (error instanceof ApiError) throw error;
        throw new ApiError(502, 'Provider connection failed');
      }
    });
    const done = task.catch(() => {});
    tail = start.then(() => { running.add(done); }, () => {});
    try { return await task; } finally { running.delete(done); pending--; }
  }
  let cooldown = 0;
  return (url, options = {}) => timed(metric, async () => {
    // Include queueing and backoff. Expired queue entries never start a fetch.
    const budget=2*timeout+1000;
    const deadline=now()+budget;
    let timer;
    const expired=new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(new ApiError(503,'Provider request budget exceeded')),budget);
    });
    async function run() {
      for (let attempt = 0; ; attempt++) {
        if (cooldown > now()) throw new ApiError(429, 'Provider is cooling down');
        if (now()>=deadline) throw new ApiError(503,'Provider request budget exceeded');
        try { return await once(url, options, deadline); } catch (error) {
          if (attempt >= 2 || (error.status !== 429 && error.status < 500)) throw error;
          await wait(250 * 2 ** attempt);
        }
      }
    }
    try { return await Promise.race([run(),expired]); } finally { clearTimeout(timer); }
  });
}

export function memo(limit = 300) {
  const entries = new Map();
  return (key, ttl, fn) => {
    const hit = entries.get(key);
    if (hit && hit.until > Date.now()) return hit.promise;
    const entry = { until: Infinity };
    entry.promise = Promise.resolve().then(fn).then(value => {
      entry.until = Date.now() + (typeof ttl==='function' ? ttl(value) : ttl);
      return value;
    }, error => {
      if (entries.get(key) === entry) entries.delete(key);
      throw error;
    });
    if (entries.size >= limit) entries.delete(entries.keys().next().value);
    entries.set(key, entry);
    return entry.promise;
  };
}
