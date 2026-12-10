import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  platform: 'node',
  target: 'node22',
  bundle: true,
  noExternal: [/^@faultline\//],
  sourcemap: true,
  clean: true,
  // Migrations are read from disk at start; copy them next to the bundle.
  onSuccess: 'rm -rf dist/drizzle && cp -r ../../packages/db/drizzle dist/drizzle',
});
