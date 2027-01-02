import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { makeBundle } from '../lib/bundle.mjs';
import { withoutSource } from '../lib/counts.mjs';
import { loadCatalog } from '../lib/load.mjs';
import { checkCatalog } from '../lib/rules.mjs';

const root = join(import.meta.dirname, '../..');
const worked = join(root, 'worked-example');
const made = [];
after(() => made.forEach(folder => rmSync(folder, { recursive: true, force: true })));

// Copies the worked example, changes one file and gives the messages of the check.
function messagesAfter(path, change, options) {
  const folder = mkdtempSync(join(tmpdir(), 'pinler-catalog-'));
  made.push(folder);
  cpSync(worked, folder, { recursive: true });
  const file = join(folder, path);
  writeFileSync(file, change(readFileSync(file, 'utf8')));
  return checkCatalog(loadCatalog(folder), options).problems.map(problem => problem.message).join('\n');
}

const provider = 'providers/example/provider.yaml';
const emailTool = 'providers/example/tools/email-find.yaml';
const emailExample = 'examples/example/email-find.json';
// The worked provider, with its calls going to a server the customer names.
const serverField = optional => text => text
  .replace('origin: https://api.example.com/v1', () => 'origin: ${access.server}')
  .replace('  fields:\n', () => `  fields:\n    - { id: server, label: Server, secret: false, format: origin${optional ? ', optional: true' : ''}, help: "Your own server" }\n`);
const swap = (from, to) => text => {
  assert.ok(text.includes(from), `the worked example no longer has ${from}`);
  return text.replace(from, () => to);
};

test('the worked example has no problem', () => {
  assert.deepEqual(checkCatalog(loadCatalog(worked)).problems, []);
});

test('the catalog itself has no problem', () => {
  assert.deepEqual(checkCatalog(loadCatalog(root)).problems, []);
});

const mistakes = [
  ['an unknown key', emailTool, swap('effect: read', 'effect: read\ncolour: red'), /additional properties \(colour\)/],
  ['an id that does not fit the file', emailTool, swap('id: example.email-find', 'id: example.email-search'), /belongs in/],
  ['a job that does not exist', emailTool, swap('people.email.find', 'people.email.guess'), /in no file of jobs/],
  ['an output the job does not have', emailTool, swap('email: email', 'email: email\n    shoeSize: size'), /"shoeSize", which the job/],
  ['a required output that is missing', emailTool, swap('    email: email\n', ''), /does not give "email"/],
  ['an input that does not exist', emailTool, swap('${input.domain}/email', '${input.site}/email'), /asks for "input.site"/],
  ['an expression that cannot be read', emailTool, swap('email == null', 'email ==='), /cannot be read/],
  ['an answer that no longer fits', emailExample, swap('"score": 97', '"score": 50'), /"job" differ/],
  ['a missing price', emailTool, swap('usd: 0.01, ', ''), /must have required property 'usd'/],
  ['a host outside the provider', emailTool, swap('method: GET', 'method: GET\n  origin: https://api.example.org'), /outside origin/],
  ['a source of addresses the format does not know', provider, swap('from: [publicPages]', 'from: [somewhere]'), /must be equal to one of the allowed values/],
  ['a source of addresses without the day it was read', provider, swap('privacy\n  checked: 2026-12-20\n', 'privacy\n'), /must have required property 'checked'/],
  ['a missing mark for personal data', emailTool, swap('personal: true\n', ''), /personal: true/],
  ['a secret in a request', provider, swap('secret: true', 'secret: false'), /^$/],
  ['a field named like the token of a sign-in', provider, swap('{ id: key,', '{ id: token,'), /"token" is taken/],
  ['an unknown field in send', provider, swap('${key}', '${token}'), /asks for "token", which is no field/],
  ['an area without jobs', provider, swap('[people]', '[people, weather]'), /"weather" has no file/],
  ['a date in the future', provider, swap('checked: 2026-12-20\n  note', 'checked: 2999-01-01\n  note'), /in the future/],
  ['something like a key', provider, swap('A made-up service', 'sk-abcdefghijklmnopqrstuvwxyz'), /looks like a key/],
  ['a real address', emailExample, swap('jane.roe@example.com', 'jane.roe@gmail.com'), /could be a real address/],
  ['an example nobody uses', emailTool, swap('examples/example/email-find.json', 'examples/example/account-read.json'), /no tool names this example/],
  ['a step that gives a wrong input', 'recipes/lead-list/recipe.yaml', swap('limit: "${input.limit}" }', 'size: "${input.limit}" }'), /gives "size"/],
  ['a step that reads a later one', 'recipes/lead-list/recipe.yaml', swap('countries: "${input.countries}"', 'countries: "${emails.rows}"'), /before it exists/],
  ['a step over a list the input does not have', 'recipes/lead-list/recipe.yaml', swap('each: people.rows[?domain]', 'each: input.places'), /asks for "input.places", which is no input/],
  ['a destination form without address', 'destinations/directories/example-directory.json', swap('"url": "https://directory.example.com/submit",', ''), /must have required property 'url'/],
  ['an agent route that is not described', 'destinations/directories/example-directory.json', swap('"agents": [', '"agentRoutes": ['), /must have required property 'agents'/],
  ['a field limit without a number', 'destinations/directories/example-directory.json', swap('{ "name": "tagline", "max": 80 }', '{ "name": "tagline" }'), /must have required property 'max'/],
  ['a search on another site', 'destinations/directories/example-directory.json', swap('https://directory.example.com/search', 'https://search.example.org/find'), /own site/],
  ['a tool of an own MCP server', emailTool, swap('effect: read', 'effect: read\nruns: mcp'), /required property 'call'/],
  ['a call that may take too long', emailTool, swap('atMost: 20s', 'atMost: 10m'), /at most 5m/],
  ['an empty example with a result', 'examples/example/email-find-empty.json', swap('"message": "No address found"', '"email": "john.doe@example.com"'), /counts as a result/],
  ['an empty example in the wrong place', emailTool, swap('email-find-empty.json', 'email-find-none.json'), /belongs in examples\/example\/email-find-empty.json/],
  ['a price in two currencies', emailTool, swap('usd: 0.01, plan', 'usd: 0.01, eur: 0.01, plan'), /a price is in one currency/],
  ['a price in euros that differs from its amount', emailTool, swap('unit: credit, usd: 0.01', 'unit: EUR, eur: 0.02'), /price.eur and price.amount differ/],
  ['a named server that may be left empty', provider, serverField(true), /names the server, so it may not be optional/],
  ['a header with a secret', provider, swap('Accept: application/json', 'X-Key: "${access.key}"'), /no open field/],
  ['an error rule that cannot be read', provider, swap(`"code == 'NO_CREDITS'"`, '"code =="'), /cannot be read/],
];

test('a provider may call a server the customer names', () => {
  assert.doesNotMatch(messagesAfter(provider, serverField(false)), /outside origin|names the server/);
});

test('a price may be in euros', () => {
  assert.equal(messagesAfter(emailTool, swap('usd: 0.01, plan', 'eur: 0.01, plan')), '');
});

test('a text may hold a plain ${ written as $${', () => {
  const messages = messagesAfter(emailTool, swap('    # The service', '    note: "$${not a name}"\n    # The service'));
  assert.doesNotMatch(messages, /not a plain name/);
});

test('a step may run over a list of the input', () => {
  const messages = messagesAfter('recipes/lead-list/recipe.yaml', swap('each: people.rows[?domain]', 'each: input.countries'));
  assert.doesNotMatch(messages, /no input|before it exists/);
});

test('a tool of an own MCP server is refused in the catalog', () => {
  const change = text => text.replace(/request:\n(  .*\n)+/, 'request: { call: find_email }\n').replace('effect: read', 'effect: read\nruns: mcp');
  assert.match(messagesAfter(emailTool, change), /only in the own files of a workspace/);
});

test('a token for the account needs its two fields', () => {
  const change = swap('  way: key', '  way: oauth\n  oauth: { grant: account, token: https://api.example.com/token, send: form }');
  assert.match(messagesAfter(provider, change), /needs the field "clientId"/);
});

for (const [name, path, change, expected] of mistakes) {
  test(`found: ${name}`, () => assert.match(messagesAfter(path, change), expected));
}

test('two playbooks for one site are found', () => {
  const folder = mkdtempSync(join(tmpdir(), 'pinler-catalog-'));
  made.push(folder);
  cpSync(worked, folder, { recursive: true });
  const first = join(folder, 'destinations/directories/example-directory.json');
  const second = readFileSync(first, 'utf8').replace('"directory:example-directory"', '"directory:example-directory-2"');
  writeFileSync(join(folder, 'destinations/directories/example-directory-2.json'), second);
  const messages = checkCatalog(loadCatalog(folder)).problems.map(problem => problem.message).join('\n');
  assert.match(messages, /has the same site directory\.example\.com as "directory:example-directory"/);
});

test('a private list of names is checked without showing the name', () => {
  const messages = messagesAfter(provider, swap('A made-up service', 'Better than Acme Rank, a service'), { names: ['acme rank'] });
  assert.match(messages, /must not be named here/);
  assert.doesNotMatch(messages, /acme/i);
});

test('the bundle has the same hash for the same content', () => {
  const first = makeBundle(loadCatalog(worked), '2026.12.20.1');
  const second = makeBundle(loadCatalog(worked), '2026.12.21.1');
  assert.equal(first.hash, second.hash);
  assert.deepEqual(first.counts, { providers: 1, tools: 4, jobs: 2, destinations: 1, recipes: 1, skills: 0 });
  assert.equal(first.tools[0].id, 'example.account-read');
  assert.match(first.recipes[0].skill, /^---\nname: lead-list/);
  assert.equal(first.examples['examples/example/email-find.json'].job.status, 'risky');
});

test('a service that finds persons and does not say where their addresses are from is named', () => {
  const catalog = loadCatalog(worked);
  assert.deepEqual(withoutSource(catalog), []);
  delete catalog.providers[0].data.people;
  assert.deepEqual(withoutSource(catalog), ['example']);
});
