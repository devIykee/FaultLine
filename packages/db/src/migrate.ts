// pnpm db:migrate: applies migrations to DATABASE_URL. Prints no connection details.
import { connectPostgres } from './client.js';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('db:migrate: DATABASE_URL is not set');
  process.exit(1);
}
const { close } = await connectPostgres(url);
await close();
console.log('db:migrate: migrations applied');
