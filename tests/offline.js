// Fail immediately if a test forgets to inject its provider transport.
globalThis.fetch = () => { throw new Error('External fetch disabled in offline tests'); };
