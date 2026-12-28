// Plays a tool's example without any network: input to call, answer to the normal answer of the job.
import { normalAnswer } from './answers.mjs';
import { buildRequest, staysInside, withAccess, withDefaults } from './requests.mjs';
import { fieldProblems } from './schemas.mjs';
import { ask, hasValue, isTruthy } from './values.mjs';

/** Gives { call, outcome, problems }. An `empty` example shows an answer in which nothing was found. */
export function playExample(provider, tool, job, example, empty = false) {
  const input = withDefaults(tool.input, example.input ?? {});
  const problems = fieldProblems(tool.input, input).map(message => `example input: ${message}`);
  const scope = { input, access: exampleFields(provider, false) };
  const built = buildRequest(provider, tool.request, scope);
  const call = describeCall(built);
  if (!staysInside(provider, built.url, scope.access)) problems.push(`the call goes to ${built.url.origin}, outside origin and extraOrigins`);
  withAccess(provider, built, { ...exampleFields(provider, true), token: 'example-token' });
  if (tool.wait && !empty) problems.push(...waitProblems(provider, tool, scope, example));
  if (tool.next && !empty) problems.push(...nextProblems(tool, example));
  if (example.status === undefined && !('answer' in example)) problems.push('the example has no answer');
  const rules = [...(tool.errors ?? []), ...(provider.errors ?? [])];
  const outcome = normalAnswer(tool, { status: example.status, body: example.answer }, job?.output.required, rules);
  problems.push(...(empty ? emptyProblems(outcome) : outcomeProblems(outcome, job)));
  return { call, outcome, problems };
}

function emptyProblems(outcome) {
  if (outcome.state === 'nothing') return [];
  if (outcome.state === 'failed') return [`the empty example counts as a failed call: ${outcome.message}`];
  return ['the empty example counts as a result, not as nothing found'];
}

/** The call as an example file shows it: without any credential. */
function describeCall({ method, url, headers, body, bodyForm }) {
  const shown = { method, url: url.href };
  if (Object.keys(headers).length > 0) shown.headers = { ...headers };
  if (bodyForm) shown[bodyForm === 'json' ? 'body' : bodyForm] = structuredClone(body);
  return shown;
}

function outcomeProblems(outcome, job) {
  if (outcome.state === 'failed') return [`the example answer counts as a failed call: ${outcome.message}`];
  if (outcome.state === 'nothing') return ['the example answer counts as nothing found, show one with a result'];
  if (!job) return [];
  const rows = job.gives === 'list' ? outcome.job : [outcome.job];
  return rows.flatMap((row, index) => fieldProblems(job.output, row).map(message => `normal answer ${index + 1}: ${message}`));
}

function waitProblems(provider, tool, scope, example) {
  const { wait } = tool;
  if (example.started === undefined) return ['a tool that waits shows the first answer as "started"'];
  const id = ask(wait.id, example.started);
  if (!hasValue(id)) return [`wait.id (${wait.id}) finds nothing in "started"`];
  const problems = [];
  for (const step of [wait.poll, wait.result].filter(Boolean)) {
    const request = typeof step === 'string' ? { method: 'GET', path: step } : step;
    const { url } = buildRequest(provider, { ...request, origin: tool.request.origin }, { ...scope, id });
    if (!staysInside(provider, url, scope.access)) problems.push(`waiting goes to ${url.origin}, outside origin and extraOrigins`);
  }
  const polled = example.polled ?? example.answer;
  if (!isTruthy(ask(wait.until, polled))) problems.push(`wait.until (${wait.until}) is not true for the example`);
  if (wait.failed && isTruthy(ask(wait.failed, polled))) problems.push(`wait.failed (${wait.failed}) is true for the example`);
  return problems;
}

function nextProblems(tool, example) {
  const expression = tool.next.cursor ?? tool.next.url;
  if (expression === undefined || typeof example.answer === 'string') return [];
  return hasValue(ask(expression, example.answer)) ? [] : [`next (${expression}) finds nothing in the example, show an answer with more pages`];
}

/** Made-up connection values, good enough to build a call. */
export function exampleFields(provider, withSecrets) {
  const fields = (provider.access.fields ?? []).filter(field => withSecrets || !field.secret);
  return Object.fromEntries(fields.map(field => [field.id, exampleField(field)]));
}

function exampleField(field) {
  if (field.format === 'origin') return 'https://own-server.example.com';
  if (field.format === 'email') return 'jane.roe@example.com';
  if (field.options) return field.options[0];
  return field.default ?? 'example';
}
