import { configFromEnv, createWorker } from './worker.js';

const w = await createWorker(configFromEnv());
await w.start();
const shutdown = async () => {
  try {
    await w.stop();
  } catch (e) {
    console.error('worker: stop failed', (e as Error).message);
  }
  process.exit(0);
};
// Log and keep running: one bad promise must not take the always-on worker down.
process.on('unhandledRejection', (e) =>
  console.error('worker: unhandled rejection', (e as Error)?.message ?? e),
);
process.on('uncaughtException', (e) => console.error('worker: uncaught exception', e.message));
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
