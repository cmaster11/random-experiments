import { parseArgs } from 'node:util';

import * as esbuild from 'esbuild';

const { values } = parseArgs({ options: { serve: { type: 'string' } } });

/** @type {esbuild.BuildOptions} */
const options = {
  absWorkingDir: import.meta.dirname,
  entryPoints: { falafel: 'src/main.ts', index: 'site/index.html' },
  outdir: 'dist',
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2020',
  loader: { '.html': 'copy' },
  logLevel: 'info',
};

if (values.serve) {
  const context = await esbuild.context(options);
  await context.serve({ host: '127.0.0.1', port: Number(values.serve), servedir: 'dist' });
} else {
  await esbuild.build(options);
}
