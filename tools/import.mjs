#!/usr/bin/env node
// Helps to write tool files from an OpenAPI file. Usage:
//   node tools/import.mjs <openapi file or https address> --list [word]      every call, or those with the word
//   node tools/import.mjs <openapi file or https address> "GET /find"        its inputs and the shape of its answer
//   node tools/import.mjs --plan <plan.yaml> [--api <openapi file>]          writes tool and example files
// A plan is a short list of drafts for one provider. CONTRIBUTING.md shows one.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { parse } from 'yaml';
import { expandDraft, writeYaml } from './lib/drafts.mjs';
import { readApi } from './lib/openapi.mjs';

const { values, positionals: [source, operation] } = parseArgs({
  allowPositionals: true,
  options: { list: { type: 'boolean' }, plan: { type: 'string' }, api: { type: 'string' }, folder: { type: 'string' } },
});
const root = resolve(values.folder ?? join(import.meta.dirname, '..'));

if (values.plan) await writePlan(values.plan);
else if (values.list) await listOperations();
else if (source && operation) await showOperation();
else {
  console.error('Say which OpenAPI file and --list, a call such as "GET /find", or --plan <file>.');
  process.exitCode = 1;
}

async function listOperations() {
  const api = await readApi(source);
  const word = operation?.toLowerCase() ?? '';
  const found = api.operations().filter(item => `${item.name} ${item.summary} ${item.tags}`.toLowerCase().includes(word));
  for (const item of found) console.log(`${item.name}  ${item.summary}`);
}

async function showOperation() {
  const api = await readApi(source);
  const { inputs, answer } = api.operation(operation);
  for (const input of inputs) console.log(`${input.at}${input.required ? ' *' : ''}  ${JSON.stringify(input.field)}`);
  console.log(`answer: ${JSON.stringify(api.outline(answer))}`);
}

async function writePlan(path) {
  const plan = parse(readFileSync(path, 'utf8'), { merge: true, maxAliasCount: -1 });
  const api = values.api ? await readApi(values.api) : undefined;
  let failed = 0;
  for (const draft of plan.tools) {
    try {
      const { tool, example } = expandDraft(plan, draft, api);
      write(`providers/${plan.provider}/tools/${draft.id}.yaml`, writeYaml(tool));
      if (example) write(tool.example, JSON.stringify(example, null, 2) + '\n');
    } catch (error) {
      failed += 1;
      console.error(`${draft.id}: ${error.message}`);
    }
  }
  console.log(`${plan.tools.length - failed} tools written, ${failed} not. Next: node tools/check.mjs --fill`);
  if (failed > 0) process.exitCode = 1;
}

function write(path, text) {
  const file = join(root, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}
