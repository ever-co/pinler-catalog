#!/usr/bin/env node
// Runs one tool for real and prints the normal answer. Usage:
//   node tools/try.mjs <tool id> ['{"input":"as JSON"}'] [--raw] [--folder <catalog>]
// Without an input it uses the one of the example. A key comes from the environment, never from the command line:
// PINLER_TRY_KEY for the field "key", PINLER_TRY_<FIELD> for others. The call may cost what the tool file says.
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { normalAnswer } from './lib/answers.mjs';
import { loadCatalog } from './lib/load.mjs';
import { buildRequest, ownOriginProblems, staysInside, withAccess, withDefaults } from './lib/requests.mjs';
import { fieldProblems } from './lib/schemas.mjs';
import { ask, isTruthy, withWordLists } from './lib/values.mjs';

const agent = 'pinler-catalog-try/1 (+https://pinler.com)';
const { values: options, positionals: [id, givenInput] } = parseArgs({
  allowPositionals: true,
  options: { raw: { type: 'boolean', default: false }, folder: { type: 'string' } },
});
const root = resolve(options.folder ?? join(import.meta.dirname, '..'));
const catalog = loadCatalog(root);
const written = catalog.tools.find(file => file.data.id === id)?.data;
if (!written || written.runs === 'native') fail(`"${id}" is no tool that runs over http.`);
const provider = catalog.providers.find(file => file.data.id === id.split('.')[0]).data;
const tool = withWordLists(written, provider.words);
const job = tool.does ? catalog.jobs.flatMap(file => file.data.jobs).find(item => item.id === tool.does) : tool.output && { id: tool.id, output: tool.output };
const fields = connection();
const serverField = /^\$\{access\.(\w+)\}$/.exec(provider.origin)?.[1];
if (serverField && ownOriginProblems(fields[serverField]).length > 0) {
  fail(`PINLER_TRY_${serverField.toUpperCase()} ${ownOriginProblems(fields[serverField]).join(', ')}.`);
}

const input = withDefaults(tool.input, givenInput ? JSON.parse(givenInput) : exampleInput());
const problems = fieldProblems(tool.input, input);
if (problems.length > 0) fail(problems.join('\n'));
const scope = { input, access: Object.fromEntries(Object.entries(fields).filter(([name]) => !isSecret(name))) };

const first = await call(tool.request, scope);
const last = tool.wait && first.status < 400 ? await finish(first) : first;
if (options.raw) print(last.body);
const outcome = normalAnswer(tool, last, job?.output.required, [...(tool.errors ?? []), ...(provider.errors ?? [])]);
print(outcome);
for (const row of [outcome.job ?? []].flat().slice(0, 50)) {
  if (job) fieldProblems(job.output, row).forEach(message => console.error(`does not fit ${job.id}: ${message}`));
}

function exampleInput() {
  return catalog.examples.find(file => file.path === tool.example)?.data.input ?? {};
}

function connection() {
  const list = provider.access.fields ?? [];
  const found = list.map(field => [field.id, process.env[`PINLER_TRY_${field.id.toUpperCase()}`] ?? field.default]);
  if (provider.access.way === 'oauth') found.push(['token', process.env.PINLER_TRY_TOKEN]);
  return Object.fromEntries(found.filter(([, value]) => value !== undefined));
}

function isSecret(name) {
  return name === 'token' || provider.access.fields?.find(field => field.id === name)?.secret;
}

async function call(request, data) {
  const built = withAccess(provider, buildRequest(provider, request, data), fields);
  if (!staysInside(provider, built.url, data.access)) fail(`${built.url.origin} is outside what the provider file allows.`);
  const response = await send(built);
  const text = await response.text();
  console.error(`${built.method} ${built.url.origin}${built.url.pathname}: ${response.status}, ${text.length} characters`);
  if (response.status >= 400) console.error(text.slice(0, 600));
  return { status: response.status, body: text };
}

function send(built) {
  return fetch(built.url, {
    method: built.method,
    headers: { 'User-Agent': agent, ...typeOf(built.bodyForm), ...built.headers },
    body: encodeBody(built),
    redirect: 'follow',
    signal: AbortSignal.timeout(60_000),
  }).catch(error => fail(`${built.url.host} could not be reached: ${error.cause?.code ?? error.message}`));
}

function typeOf(bodyForm) {
  if (bodyForm === 'json') return { 'Content-Type': 'application/json' };
  return bodyForm === 'form' ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {};
}

function encodeBody({ body, bodyForm }) {
  if (bodyForm === 'json') return JSON.stringify(body);
  if (bodyForm === 'form') return new URLSearchParams(body).toString();
  if (bodyForm !== 'parts') return body;
  const data = new FormData();
  for (const [name, value] of body) data.append(name, value);
  return data;
}

async function finish(started) {
  const { wait } = tool;
  const data = { ...scope, id: ask(wait.id, JSON.parse(started.body)) };
  const follow = step => ({ method: 'GET', origin: tool.request.origin, ...(typeof step === 'string' ? { path: step } : step) });
  const end = Date.now() + milliseconds(wait.atMost);
  for (;;) {
    const polled = await call(follow(wait.poll), data);
    const state = JSON.parse(polled.body);
    if (wait.failed && isTruthy(ask(wait.failed, state))) fail('The provider says the work failed.');
    if (isTruthy(ask(wait.until, state))) return wait.result ? call(follow(wait.result), data) : polled;
    if (Date.now() > end) fail(`Not ready after ${wait.atMost}.`);
    await sleep(milliseconds(wait.every));
  }
}

function milliseconds(text) {
  const [, count, unit] = /^(\d+)(ms|s|m|h)$/.exec(text);
  return Number(count) * { ms: 1, s: 1000, m: 60_000, h: 3_600_000 }[unit];
}

function print(value) {
  const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  console.log(text.length > 6000 ? `${text.slice(0, 6000)}\n… ${text.length} characters` : text);
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
