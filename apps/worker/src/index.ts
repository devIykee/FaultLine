import { configFromEnv, createWorker } from './worker.js';

const w = await createWorker(configFromEnv());
await w.start();
const shutdown = async () => {
  await w.stop();
  process.exit(0);
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
