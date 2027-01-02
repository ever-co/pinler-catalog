// The files in assistant-packs are read here and by the server in ever-co/pinler, and both have to say words.json.
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { asLine, assistantPackProblems, largestPack } from '../lib/assistantPacks.mjs';
import { loadCatalog, parseYaml } from '../lib/load.mjs';
import { checkCatalog } from '../lib/rules.mjs';

const folder = join(import.meta.dirname, 'assistant-packs');
const words = JSON.parse(readFileSync(join(folder, 'words.json'), 'utf8'));
const made = [];
after(() => made.forEach(path => rmSync(path, { recursive: true, force: true })));

function linesOf(kind, file) {
  return assistantPackProblems(parseYaml(readFileSync(join(folder, kind, file), 'utf8'))).map(asLine);
}

for (const file of readdirSync(join(folder, 'good'))) {
  test(`read: ${file}`, () => assert.deepEqual(linesOf('good', file), []));
}

for (const file of readdirSync(join(folder, 'bad'))) {
  test(`refused: ${file}`, () => {
    const expected = words[file.replace('.yaml', '')];
    assert.ok(expected?.length > 0, 'words.json says nothing about it');
    assert.deepEqual(linesOf('bad', file), expected);
  });
}

test('words.json speaks of the bad files and of no other', () => {
  const files = readdirSync(join(folder, 'bad')).map(file => file.replace('.yaml', ''));
  assert.deepEqual(Object.keys(words).sort(), files.sort());
});

test('several mistakes in the form are all named', () => {
  const pack = parseYaml(readFileSync(join(folder, 'good/smallest.yaml'), 'utf8'));
  const lines = assistantPackProblems({ ...pack, job: undefined, plan: 'later', colour: 'red' }).map(asLine);
  assert.deepEqual(lines.sort(), ['colour: A pack has no such field.', 'job: This field is missing.', 'plan: This value does not fit here.']);
});

// The worked example with its pack changed, or put into another folder.
function messagesOf(change) {
  const root = mkdtempSync(join(tmpdir(), 'pinler-catalog-'));
  made.push(root);
  cpSync(join(import.meta.dirname, '../../worked-example'), root, { recursive: true });
  change(join(root, 'assistant-packs/answers-for-the-counter'));
  return checkCatalog(loadCatalog(root)).problems.map(({ path, message }) => `${path}: ${message}`);
}

test('a pack stands in the folder of its name', () => {
  const messages = messagesOf(path => {
    mkdirSync(join(path, '../other'));
    renameSync(join(path, 'pack.yaml'), join(path, '../other/pack.yaml'));
    rmSync(path, { recursive: true });
  });
  const home = 'assistant-packs/answers-for-the-counter/pack.yaml';
  assert.deepEqual(messages, [`assistant-packs/other/pack.yaml: answers-for-the-counter belongs in ${home}`]);
});

test('a pack is smaller than other files', () => {
  const messages = messagesOf(path => writeFileSync(join(path, 'pack.yaml'), `# ${'x'.repeat(largestPack)}\n`));
  assert.deepEqual(messages, ['assistant-packs/answers-for-the-counter/pack.yaml: the file is larger than 64 KB, split it']);
});
