import esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const outFile = path.resolve('dist/f.js');
fs.mkdirSync(path.dirname(outFile), { recursive: true });

await esbuild.build({
  entryPoints: [path.resolve('src/prism.ts')],
  outfile: outFile,
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2020'],
  legalComments: 'none',
});

const raw = fs.readFileSync(outFile);
const gz = zlib.gzipSync(raw, { level: 9 });
console.log(`Built ${outFile}: ${raw.length} B raw, ${gz.length} B gzip`);
if (raw.length > 16384 || gz.length > 5632) {
  console.error(`SDK size budget exceeded! raw=${raw.length} gz=${gz.length}`);
  process.exit(1);
}
