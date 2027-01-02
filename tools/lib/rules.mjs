// What files must follow beyond their schema, mostly about other files.
import { isDeepStrictEqual } from 'node:util';
import { asLine, assistantPackProblems } from './assistantPacks.mjs';
import { destinationProblems } from './destinations.mjs';
import { playExample } from './examples.mjs';
import { schemaProblems } from './schemas.mjs';
import { nameProblems, personProblems, secretProblems, styleProblems, walkKeys, walkTexts } from './texts.mjs';
import { assertExpression, assertTemplate, holesOf, isComputed, withWordLists } from './values.mjs';

const dateKeys = new Set(['checked', 'verifiedAt', 'readAt', 'measuredAt']);

/** Gives { problems, filled }: every problem as { path, message }, and the worked-out parts of the examples by path. */
export function checkCatalog(catalog, { today = new Date(), names = [] } = {}) {
  const problems = [...catalog.problems];
  const filled = new Map();
  const report = (file, messages) => messages.forEach(message => problems.push({ path: file.path, message }));
  const sound = { jobs: [], providers: [], tools: [], recipes: [], destinations: [] };
  const kinds = { jobs: 'job', providers: 'provider', tools: 'tool', recipes: 'recipe', destinations: 'destination' };
  for (const [list, kind] of Object.entries(kinds)) {
    for (const file of catalog[list]) {
      const messages = schemaProblems(kind, file.data);
      report(file, messages);
      if (messages.length === 0) sound[list].push(file);
    }
  }
  const index = buildIndex(sound, catalog, report);
  for (const file of sound.jobs) report(file, jobProblems(file));
  for (const file of sound.providers) report(file, guarded(() => providerProblems(file, index)));
  for (const file of sound.tools) report(file, guarded(() => toolProblems(file, index, filled)));
  for (const file of sound.recipes) report(file, guarded(() => recipeProblems(file, index)));
  for (const file of sound.destinations) report(file, guarded(() => destinationProblems(file, sound.destinations)));
  for (const file of catalog.assistantPacks) report(file, packFileProblems(file));
  for (const file of catalog.examples) {
    report(file, personProblems(file.data));
    if (!index.usedExamples.has(file.path)) report(file, ['no tool names this example']);
  }
  for (const file of allFiles(catalog)) {
    report(file, secretProblems(file.text));
    report(file, nameProblems(file.text, names));
    if (typeof file.data === 'object') report(file, dateProblems(file.data, today));
    if (!file.path.startsWith('examples/') && !file.path.startsWith('destinations/')) report(file, styleProblems(file.text));
  }
  return { problems, filled };
}

export function allFiles(catalog) {
  return Object.entries(catalog).filter(([name]) => name !== 'problems').flatMap(([, files]) => files);
}

function guarded(check) {
  try {
    return check();
  } catch (error) {
    return [error.message];
  }
}

function buildIndex(sound, catalog, report) {
  const index = {
    areas: new Set(sound.jobs.map(file => file.data.area)),
    jobs: new Map(),
    providers: new Map(),
    tools: new Map(),
    examples: new Map(catalog.examples.map(file => [file.path, file.data])),
    usedExamples: new Set(sound.tools.flatMap(file => [file.data.example, file.data.emptyExample]).filter(Boolean)),
  };
  const add = (map, id, value, file) => {
    if (map.has(id)) report(file, [`the id "${id}" is used twice`]);
    map.set(id, value);
  };
  for (const file of sound.jobs) for (const job of file.data.jobs) add(index.jobs, job.id, job, file);
  for (const file of sound.providers) add(index.providers, file.data.id, file.data, file);
  for (const file of sound.tools) add(index.tools, file.data.id, file.data, file);
  const destinations = new Map();
  for (const file of sound.destinations) add(destinations, file.data.id, file.data, file);
  return index;
}

function jobProblems(file) {
  const { data } = file;
  const problems = [];
  if (file.path !== `jobs/${data.area}.yaml`) problems.push(`the area "${data.area}" belongs in jobs/${data.area}.yaml`);
  for (const job of data.jobs) {
    problems.push(...fieldsProblems(job.input, `${job.id} input`), ...fieldsProblems(job.output, `${job.id} output`));
    if (!job.output.required?.length) problems.push(`${job.id} output names no required key, so nothing found could not be told`);
  }
  return problems;
}

function fieldsProblems(fields, place) {
  const known = Object.keys(fields.properties);
  const asked = [...(fields.required ?? []), ...(fields.anyOf ?? []).flatMap(choice => choice.required)];
  const problems = asked.filter(name => !known.includes(name)).map(name => `${place} requires "${name}", which it does not describe`);
  walkKeys(fields.properties, (key, value) => {
    if (key === 'pattern' && typeof value === 'string' && !isPattern(value)) problems.push(`${place} has a pattern that cannot be read: ${value}`);
  });
  for (const [name, field] of Object.entries(fields.properties)) {
    if (field.type === 'array' && !field.items) problems.push(`${place} "${name}" is a list and says nothing about its items`);
  }
  return problems;
}

function isPattern(text) {
  try {
    return Boolean(new RegExp(text, 'u'));
  } catch {
    return false;
  }
}

function providerProblems(file, index) {
  const { data } = file;
  const problems = [];
  if (file.path !== `providers/${data.id}/provider.yaml`) problems.push(`the id "${data.id}" belongs in providers/${data.id}/`);
  problems.push(...data.areas.filter(area => !index.areas.has(area)).map(area => `the area "${area}" has no file in jobs/`));
  const fields = data.access.fields ?? [];
  if (fields.some(field => field.id === 'token')) problems.push('access.fields: the name "token" is taken by the token of a signed-in account; name the field apiToken');
  const known = new Set([...fields.map(field => field.id), ...(data.access.way === 'oauth' ? ['token'] : [])]);
  for (const part of [data.access.send ?? []].flat()) {
    for (const text of [part.as, part.user, part.password].filter(text => text !== undefined)) {
      assertTemplate(text);
      problems.push(...holesOf(text).filter(name => !known.has(name)).map(name => `access.send asks for "${name}", which is no field`));
    }
  }
  problems.push(...holesOf(data.origin).flatMap(name => originProblems(name, data)));
  problems.push(...headerProblems(data), ...accountProblems(data));
  problems.push(...compileProblems((data.errors ?? []).flatMap(rule => [rule.when, rule.say])));
  if (data.probe) {
    const tool = index.tools.get(data.probe.tool);
    if (!tool) problems.push(`probe names "${data.probe.tool}", which is no tool`);
    else if (tool.effect !== 'read' || !data.probe.tool.startsWith(`${data.id}.`)) problems.push('probe is a reading tool of the same provider');
  }
  if (![...index.tools.keys()].some(id => id.startsWith(`${data.id}.`))) problems.push('the provider has no tool');
  return problems;
}

// Headers of every call may hold open fields of the connection, never an input or a secret.
function headerProblems(data) {
  const open = new Set((data.access.fields ?? []).filter(field => !field.secret).map(field => `access.${field.id}`));
  const problems = [];
  walkTexts(data.headers ?? {}, (text, path) => {
    if (/\.\$from$/.test(path) || /\.\$words\./.test(path)) return;
    assertTemplate(text);
    problems.push(...holesOf(text).filter(name => !open.has(name)).map(name => `headers ask for "${name}", which is no open field`));
  });
  return problems;
}

function accountProblems(data) {
  if (data.access.oauth?.grant !== 'account') return [];
  const ids = new Set((data.access.fields ?? []).map(field => field.id));
  return ['clientId', 'clientSecret'].filter(id => !ids.has(id)).map(id => `access.oauth with grant account needs the field "${id}"`);
}

function originProblems(name, data) {
  const field = (data.access.fields ?? []).find(item => `access.${item.id}` === name);
  if (!field) return [`origin asks for "${name}", which is no field`];
  if (field.secret) return [`origin may not hold the secret field "${field.id}"`];
  if (data.origin === `\${${name}}`) {
    if (field.format !== 'origin') return [`the field "${field.id}" needs "format: origin"`];
    return field.optional ? [`the field "${field.id}" names the server, so it may not be optional`] : [];
  }
  return field.pattern || field.options ? [] : [`the field "${field.id}" is part of a host name and needs a pattern or options`];
}

function toolProblems(file, index, filled) {
  const [providerId, name] = file.data.id.split('.');
  const provider = index.providers.get(providerId);
  const data = withWordLists(file.data, provider?.words);
  const problems = [];
  if (file.path !== `providers/${providerId}/tools/${name}.yaml`) problems.push(`the id "${data.id}" belongs in providers/${providerId}/tools/${name}.yaml`);
  if (!provider) return [...problems, `the provider "${providerId}" has no sound provider.yaml`];
  const job = data.does ? index.jobs.get(data.does) : ownJob(data);
  if (!job) problems.push(`does "${data.does}", which is in no file of jobs/`);
  problems.push(...fieldsProblems(data.input, 'input'));
  if (job) problems.push(...fitProblems(data, job));
  if (data.needs) problems.push(...scopeProblems(data, provider));
  problems.push(...priceProblems(data));
  if (data.runs === 'mcp') return [...problems, 'runs: mcp belongs only in the own files of a workspace, not in the catalog'];
  if (data.runs === 'native') return problems;
  problems.push(...templateProblems(data, provider), ...expressionProblems(data), ...timeProblems(data));
  const places = { example: `examples/${providerId}/${name}.json`, emptyExample: `examples/${providerId}/${name}-empty.json` };
  for (const [key, place] of Object.entries(places)) {
    if (data[key] !== undefined && data[key] !== place) problems.push(`${key} belongs in ${place}`);
  }
  const missing = [data.example, data.emptyExample].filter(path => path !== undefined && !index.examples.has(path));
  problems.push(...missing.map(path => `${path} is missing`));
  if (problems.length > 0) return problems;
  const found = exampleProblems(data, provider, job, data.example, index, filled);
  return data.emptyExample ? [...found, ...exampleProblems(data, provider, job, data.emptyExample, index, filled)] : found;
}

const longest = 5 * 60_000;

function timeProblems(tool) {
  const atMost = tool.request.atMost;
  return atMost && milliseconds(atMost) > longest ? [`request.atMost is ${atMost}, at most 5m`] : [];
}

function milliseconds(duration) {
  const [, amount, unit] = /^(\d+)(ms|s|m|h)$/.exec(duration);
  return Number(amount) * { ms: 1, s: 1000, m: 60_000, h: 3_600_000 }[unit];
}

// A tool without a known job describes its own answer, so that a machine can check it all the same.
function ownJob(tool) {
  const { id, effect, personal, gives, input, output } = tool;
  return { id, effect, personal, gives, input, output };
}

const exampleKeys = ['input', 'call', 'status', 'started', 'polled', 'answer', 'job', 'total'];

/** An empty example (the tool's `emptyExample`) shows an answer with nothing found, so it has no `job` or `total`. */
function exampleProblems(tool, provider, job, path, index, filled) {
  const example = index.examples.get(path);
  const empty = path === tool.emptyExample;
  const allowed = empty ? exampleKeys.filter(key => !['job', 'total', 'started', 'polled'].includes(key)) : exampleKeys;
  const problems = Object.keys(example).filter(key => !allowed.includes(key)).map(key => `${path} has an unknown key "${key}"`);
  const { call, outcome, problems: played } = playExample(provider, tool, job, example, empty);
  problems.push(...played);
  if (outcome.state !== (empty ? 'nothing' : 'found')) return problems;
  const worked = empty ? { call } : { call, job: outcome.job, total: outcome.total };
  filled.set(path, worked);
  const stale = Object.keys(worked).filter(key => !isDeepStrictEqual(example[key], worked[key]));
  if (stale.length > 0) {
    const keys = stale.map(key => `"${key}"`).join(' and ');
    problems.push(`${path}: ${keys} differ from what the tool gives; run node tools/check.mjs --fill and read the result`);
  }
  return problems;
}

/** A tool that does a job speaks the job's language: same input names, same output keys. */
function fitProblems(tool, job) {
  const problems = [];
  if (tool.effect !== job.effect) problems.push(`effect is "${tool.effect}", the job ${job.id} is "${job.effect}"`);
  if (job.personal && !tool.personal) problems.push(`the job ${job.id} is about people, so the tool says "personal: true"`);
  const offered = job.input.properties;
  for (const name of tool.input.required ?? []) {
    if (!offered[name]) problems.push(`input requires "${name}", which the job ${job.id} never gives`);
  }
  for (const [name, field] of Object.entries(tool.input.properties)) {
    if (offered[name] && !sameType(offered[name], field)) problems.push(`input "${name}" is a ${field.type}, in the job ${job.id} a ${offered[name].type}`);
  }
  if (tool.runs === 'native') return problems;
  if (!tool.answer.job) return [...problems, 'answer.job is missing'];
  if (job.gives === 'list' && !tool.answer.rows) problems.push(`the job ${job.id} gives a list, so answer.rows is needed`);
  if (job.gives === 'one' && tool.answer.rows) problems.push(`the job ${job.id} gives one result, so answer.rows has no place`);
  const keys = Object.keys(tool.answer.job);
  problems.push(...keys.filter(key => !job.output.properties[key]).map(key => `answer.job gives "${key}", which the job ${job.id} does not have`));
  problems.push(...(job.output.required ?? []).filter(key => !keys.includes(key)).map(key => `answer.job does not give "${key}", which the job ${job.id} needs`));
  return problems;
}

function sameType(first, second) {
  const whole = type => (type === 'integer' ? 'number' : type);
  return whole(first.type) === whole(second.type);
}

function scopeProblems(tool, provider) {
  const scopes = provider.access.oauth?.scopes ?? [];
  return tool.needs.filter(scope => !scopes.includes(scope)).map(scope => `needs "${scope}", which is not in access.oauth.scopes`);
}

const currencies = ['usd', 'eur', 'gbp'];

function priceProblems(tool) {
  return [tool.price].flat().flatMap(price => {
    const problems = [];
    const given = currencies.filter(currency => price[currency] !== undefined);
    if (given.length > 1) problems.push('a price is in one currency: usd, eur or gbp');
    for (const currency of given) {
      const unit = currency.toUpperCase();
      if (price.unit === unit && price[currency] !== price.amount) {
        problems.push(`price.${currency} and price.amount differ although the unit is ${unit}`);
      }
    }
    if (price.most && price.per !== 'row' && price.per !== 'unit') problems.push('price.most belongs to a price per row or unit');
    return problems;
  });
}

function templateProblems(tool, provider) {
  const inputs = new Set(Object.keys(tool.input.properties));
  const open = new Set((provider.access.fields ?? []).filter(field => !field.secret).map(field => field.id));
  const problems = new Set();
  const look = name => {
    const [group, key, ...deeper] = name.split('.');
    if (group === 'id' && !key && tool.wait) return;
    if (group === 'input' && inputs.has(key)) return;
    if (group === 'access' && open.has(key) && deeper.length === 0) return;
    problems.add(`a request asks for "${name}", which no input and no open field gives`);
  };
  const addresses = [tool.request, tool.wait?.poll, tool.wait?.result].filter(Boolean);
  walkTexts(addresses, (text, path) => {
    if (/\.\$from$/.test(path)) {
      for (const [, group, key] of text.matchAll(/(?<![\w.'`])(input|access)\.([A-Za-z_]\w*)/g)) look(`${group}.${key}`);
      return;
    }
    if (/\.\$words\./.test(path)) return;
    assertTemplate(text);
    holesOf(text).forEach(look);
  });
  problems.delete(undefined);
  for (const name of holesOf(tool.request.origin ?? '')) {
    const field = tool.input.properties[name.replace(/^input\./, '')];
    if (!field?.pattern && !field?.enum) problems.add(`"${name}" is part of a host name and needs a pattern`);
  }
  return [...problems];
}

function expressionProblems(tool) {
  const expressions = [];
  const collect = (node, readsTexts) => {
    if (typeof node === 'string') {
      if (readsTexts) expressions.push(node);
    } else if (isComputed(node)) expressions.push(node.$from);
    else if (node && typeof node === 'object') Object.values(node).forEach(item => collect(item, readsTexts));
  };
  collect(tool.request, false);
  collect(tool.wait?.poll, false);
  collect(tool.wait?.result, false);
  collect(tool.answer.job, true);
  for (const key of ['rows', 'total', 'error', 'empty']) collect(tool.answer[key], true);
  for (const key of ['id', 'until', 'failed']) collect(tool.wait?.[key], true);
  for (const key of ['cursor', 'url', 'more']) collect(tool.next?.[key], true);
  for (const price of [tool.price].flat()) collect([price.most, price.actual], true);
  for (const rule of tool.errors ?? []) collect([rule.when, rule.say], true);
  return compileProblems(expressions);
}

function compileProblems(expressions) {
  return expressions.filter(Boolean).flatMap(expression => {
    try {
      assertExpression(expression);
      return [];
    } catch (error) {
      return [error.message];
    }
  });
}

function recipeProblems(file, index) {
  const { data } = file;
  const problems = [];
  if (file.path !== `recipes/${data.id}/recipe.yaml`) problems.push(`the id "${data.id}" belongs in recipes/${data.id}/`);
  problems.push(...fieldsProblems(data.input, 'input'));
  const steps = new Map();
  for (const step of data.steps) {
    const job = step.job ? index.jobs.get(step.job) : index.tools.get(step.tool);
    if (!job) problems.push(`step "${step.id}" names ${step.job ?? step.tool}, which is not in the catalog`);
    else problems.push(...stepProblems(step, job, data, steps));
    if (steps.has(step.id) || step.id === 'input' || step.id === 'item') problems.push(`the step name "${step.id}" is taken`);
    steps.set(step.id, { step, job });
  }
  const [source] = data.result.rows.split(/[.[]/);
  const known = steps.get(source);
  if (!known) problems.push(`result.rows starts with "${source}", which is no step`);
  for (const key of data.result.key ?? []) {
    if (known?.job?.output && !known.job.output.properties[key]) problems.push(`result.key "${key}" is not in the answer of ${source}`);
  }
  for (const [name, id] of Object.entries(data.result.join ?? {})) {
    if (!steps.get(id)?.step.each) problems.push(`result.join "${name}" names "${id}", which is no step with "each"`);
  }
  assertExpression(data.result.rows);
  return problems;
}

function stepProblems(step, job, recipe, earlier) {
  const problems = [];
  const known = new Set([...earlier.keys(), 'input', ...(step.each ? ['item'] : [])]);
  const look = name => {
    const [group, key] = name.split('.');
    if (!known.has(group)) problems.push(`step "${step.id}" asks for "${name}" before it exists`);
    else if (group === 'input' && key && !recipe.input.properties[key]) problems.push(`step "${step.id}" asks for "${name}", which is no input`);
  };
  walkTexts(step.with, (text, path) => {
    if (/(^|\.)\$from$/.test(path)) assertExpression(text);
    else {
      assertTemplate(text);
      holesOf(text).forEach(look);
    }
  });
  for (const expression of [step.each, step.when].filter(Boolean)) {
    assertExpression(expression);
    for (const [, group, key] of expression.matchAll(/(?<![\w.'`])(input)\.([A-Za-z_]\w*)/g)) look(`${group}.${key}`);
  }
  if (step.each) look(step.each.split(/[[]/)[0].split('.').slice(0, 2).join('.'));
  const names = Object.keys(step.with);
  problems.push(...names.filter(name => !job.input.properties[name]).map(name => `step "${step.id}" gives "${name}", which ${step.job ?? step.tool} does not take`));
  problems.push(...(job.input.required ?? []).filter(name => !names.includes(name)).map(name => `step "${step.id}" does not give "${name}", which ${step.job ?? step.tool} needs`));
  return problems;
}

function packFileProblems(file) {
  const { data } = file;
  const problems = assistantPackProblems(data).map(asLine);
  const home = `assistant-packs/${data?.id}/pack.yaml`;
  if (data?.id && file.path !== home) problems.push(`${data.id} belongs in ${home}`);
  return problems;
}

function dateProblems(data, today) {
  const limit = new Date(today.getTime() + 86_400_000).toISOString().slice(0, 10);
  const problems = [];
  walkKeys(data, (key, value, path) => {
    if (dateKeys.has(key) && typeof value === 'string' && value > limit) problems.push(`${path ? `${path}.` : ''}${key} is in the future`);
  });
  return problems;
}
