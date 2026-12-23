await Bun.build({
  entrypoints: ['./src/logger.ts'],
  outdir: 'dist',
  format: 'esm',
  minify: true,
  target: 'browser',
});
