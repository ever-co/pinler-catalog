#!/usr/bin/env node
// Checks every file of the catalog. Usage: node tools/check.mjs [folder] [--fill] [--names <file>]
//   --fill   writes the call and the normal answer of each example into its file; read them before you commit them
//   --names  a private list of product names that must not appear, one per line (or PINLER_CATALOG_NAMES)
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { loadCatalog } from './lib/load.mjs';
import { checkCatalog } from './lib/rules.mjs';
import { countCatalog, withoutSource } from './lib/counts.mjs';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { fill: { type: 'boolean', default: false }, names: { type: 'string' } },
});
const root = resolve(positionals[0] ?? join(import.meta.dirname, '..'));
const namesFile = values.names ?? process.env.PINLER_CATALOG_NAMES;
const names = namesFile ? readFileSync(namesFile, 'utf8').split(/\r?\n/).map(name => name.trim()).filter(Boolean) : [];

let catalog = loadCatalog(root);
let result = checkCatalog(catalog, { names });
if (values.fill) {
  const written = fillExamples(result.filled);
  console.log(`${written} example answers written.`);
  catalog = loadCatalog(root);
  result = checkCatalog(catalog, { names });
}

for (const { path, message } of result.problems) console.error(`${path}: ${message}`);
if (result.problems.length > 0) {
  console.error(`\n${result.problems.length} problems.`);
  process.exitCode = 1;
} else {
  const counts = Object.entries(countCatalog(catalog)).map(([name, count]) => `${count} ${name}`);
  console.log(`Everything fits: ${counts.join(', ')}.`);
  const silent = withoutSource(catalog);
  if (silent.length > 0) console.log(`No word on where the addresses are from, so none is taken: ${silent.join(', ')}.`);
  if (names.length === 0) console.log('Product names were not checked, no list was given.');
}

function fillExamples(filled) {
  let written = 0;
  for (const [path, { call, job, total }] of filled) {
    const file = join(root, path);
    const before = readFileSync(file, 'utf8');
    const { input, call: _call, job: _job, total: _total, ...given } = JSON.parse(before);
    const after = JSON.stringify({ input, call, ...given, job, total }, null, 2) + '\n';
    if (after === before) continue;
    writeFileSync(file, after);
    written += 1;
  }
  return written;
}
