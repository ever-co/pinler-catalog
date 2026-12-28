#!/usr/bin/env node
// Checks the catalog and writes it as one file. Usage: node tools/bundle.mjs [folder] [--number 1] [--out dist]
// The version is today's date and a number: raise the number for a second release on the same day.
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { constants, zstdCompressSync } from 'node:zlib';
import { format, makeBundle } from './lib/bundle.mjs';
import { loadCatalog } from './lib/load.mjs';
import { checkCatalog } from './lib/rules.mjs';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { number: { type: 'string', default: '1' }, out: { type: 'string' } },
});
const root = resolve(positionals[0] ?? join(import.meta.dirname, '..'));
const out = resolve(values.out ?? join(root, 'dist'));

const catalog = loadCatalog(root);
const { problems } = checkCatalog(catalog);
if (problems.length > 0) {
  for (const { path, message } of problems) console.error(`${path}: ${message}`);
  console.error(`\n${problems.length} problems, nothing written.`);
  process.exit(1);
}

const version = `${new Date().toISOString().slice(0, 10).replaceAll('-', '.')}.${Number(values.number)}`;
const bundle = makeBundle(catalog, version);
const text = JSON.stringify(bundle);
const packed = zstdCompressSync(text, { params: { [constants.ZSTD_c_compressionLevel]: 19 } });
const file = `pinler-catalog.v${format}.json.zst`;
const release = {
  file,
  version,
  hash: bundle.hash,
  sha256: createHash('sha256').update(packed).digest('hex'),
  bytes: packed.length,
  bytesUnpacked: Buffer.byteLength(text),
  counts: bundle.counts,
};
mkdirSync(out, { recursive: true });
writeFileSync(join(out, file), packed);
writeFileSync(join(out, 'release.json'), JSON.stringify(release, null, 2) + '\n');
console.log(`${file} ${version}: ${packed.length} bytes, ${JSON.stringify(bundle.counts)}`);
