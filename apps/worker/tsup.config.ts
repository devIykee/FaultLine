import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  platform: 'node',
  target: 'node22',
  bundle: true,
  noExternal: [/^@faultline\//],
  // PGlite loads its WASM and data files from its own package folder.
  external: ['@electric-sql/pglite'],
  sourcemap: true,
  // Bundled CommonJS dependencies (ws, pino, postgres) call require() for Node built-ins.
  banner: {
    js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);",
  },
  clean: true,
  // Migrations are read from disk at start; copy them next to the bundle.
  onSuccess: 'rm -rf dist/drizzle && cp -r ../../packages/db/drizzle dist/drizzle',
});
