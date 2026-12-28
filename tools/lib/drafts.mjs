// Makes a tool file and its example from a short draft, with facts from an OpenAPI file when there is one.
import { Document, isCollection, isMap, stringify, visit } from 'yaml';

const schemaKeys = [
  'type', 'title', 'description', 'format', 'enum', 'minimum', 'maximum', 'minLength', 'maxLength', 'minItems', 'maxItems', 'pattern',
  'items', 'properties', 'default', 'examples',
];
const formats = { domain: 'hostname', email: 'email', url: 'uri' };

/** Gives { tool, example } for one entry of a plan. */
export function expandDraft(plan, draft, api) {
  const operation = api && draft.op && !draft.ownOp ? api.operation(draft.op) : undefined;
  const [method, path] = draft.op.split(' ');
  const inputs = Object.entries(draft.in ?? {}).map(([name, given]) => readInput(name, given, operation));
  const request = { method, ...(draft.origin ? { origin: draft.origin } : {}), path: fillPath(path, inputs), ...placeInputs(inputs, draft.fixed) };
  const name = `${plan.provider}.${draft.id}`;
  const tool = {
    kind: 'tool',
    version: 1,
    id: name,
    does: draft.does,
    title: draft.title,
    about: draft.about,
    docs: draft.docs ?? plan.docs,
    effect: draft.effect ?? 'read',
    personal: draft.personal,
    warning: draft.warning,
    needs: draft.needs,
    input: draft.input ?? inputFields([...choices(draft.only), ...inputs], draft),
    gives: draft.output ? draft.gives ?? 'one' : undefined,
    output: draft.output && 'properties' in draft.output ? draft.output : shortOutput(draft.output),
    request: { ...request, ...draft.request },
    wait: draft.wait,
    answer: { form: 'json', ...plan.answer, ...draft.answer },
    price: draft.price ?? plan.price,
    next: draft.next,
    example: `examples/${plan.provider}/${draft.id}.json`,
    checked: plan.checked,
  };
  return { tool: withoutGaps(tool), example: draft.example };
}

// "domain: domain" names the parameter; an object may say more: { at: query.site, required: true, default: 10, words: {...} }.
function readInput(name, given, operation) {
  const { at, to, required, from, words, times, as, fixed, ...own } = typeof given === 'string' ? { at: given } : given;
  const known = operation?.inputs.find(input => input.at === at || input.at.slice(input.at.indexOf('.') + 1) === at);
  const place = known?.at ?? at;
  if (!/^(query|path|body|header|form|parts)\./.test(place)) throw new Error(`"${name}": "${at}" is not in the OpenAPI file, write query.${at} or body.${at}`);
  const { properties: _deep, ...base } = known?.field ?? {};
  const field = { type: 'string', ...base, ...own };
  if (known?.field.type === 'object') field.properties = own.properties ?? known.field.properties;
  if (!field.format && field.type === 'string' && formats[name]) field.format = formats[name];
  const computed = { $from: from ?? `input.${name}`, $words: words, $times: times, $as: as };
  const isPlain = !from && !words && !times && !as;
  return { name, place, required: required ?? known?.required ?? place.startsWith('path.'), field: order(field), value: isPlain ? `\${input.${name}}` : withoutGaps(computed) };
}

// "output: { credits: number }" is short for the full description. The first key is the one that must be there.
function shortOutput(output) {
  if (!output) return undefined;
  const properties = Object.fromEntries(Object.entries(output).map(([name, field]) => [name, typeof field === 'string' ? { type: field } : field]));
  return { type: 'object', required: Object.keys(output).slice(0, 1), properties };
}

// "only: { network: tiktok }" is an input with one possible value: the job asks for it, the call does not need it.
function choices(only = {}) {
  return Object.entries(only).map(([name, value]) => ({ name, field: { type: 'string', enum: [value].flat(), default: [value].flat()[0] } }));
}

function order(field) {
  return Object.fromEntries(schemaKeys.filter(key => field[key] !== undefined).map(key => [key, field[key]]));
}

function inputFields(inputs, draft) {
  const required = inputs.filter(input => input.required).map(input => input.name);
  return withoutGaps({
    type: 'object',
    required: required.length > 0 ? required : undefined,
    anyOf: draft.anyOf?.map(names => ({ required: names })),
    properties: Object.fromEntries(inputs.map(input => [input.name, input.field])),
  });
}

function fillPath(path, inputs) {
  return path.replace(/\{([^}]+)\}/g, (_match, parameter) => {
    const input = inputs.find(item => item.place === `path.${parameter}`);
    if (!input) throw new Error(`the path needs "${parameter}"; name it under "in" as path.${parameter}`);
    return `\${input.${input.name}}`;
  });
}

function placeInputs(inputs, fixed = {}) {
  const groups = { query: {}, header: {}, body: {}, form: {}, parts: {} };
  const put = (place, value) => {
    const [group, ...keys] = place.split('.');
    if (group === 'path') return;
    if (group !== 'body') {
      groups[group][keys.join('.')] = value;
      return;
    }
    const last = keys.pop();
    const target = keys.reduce((node, key) => (node[key] ??= {}), groups.body);
    target[last] = value;
  };
  for (const [place, value] of Object.entries(fixed)) put(place, value);
  for (const input of inputs) put(input.place, input.value);
  const { header: headers, ...rest } = groups;
  const placed = { ...rest, headers };
  return Object.fromEntries(Object.entries(placed).filter(([, group]) => Object.keys(group).length > 0));
}

function withoutGaps(node) {
  return Object.fromEntries(Object.entries(node).filter(([, value]) => value !== undefined));
}

/** Writes YAML the way the catalog looks: short parts on one line, long ones spread out. */
export function writeYaml(data) {
  const document = new Document(data);
  for (const pair of document.contents.items) layOut(pair.value, pair.key.value.length + 2);
  visit(document, { Scalar: (_key, node) => { if (typeof node.value === 'string' && needsQuotes(node.value)) node.type = 'QUOTE_DOUBLE'; } });
  return document.toString({ lineWidth: 0, flowCollectionPadding: true });
}

function layOut(node, used) {
  if (!isCollection(node)) return;
  const inline = stringify(node.toJSON(), { collectionStyle: 'flow', lineWidth: 0 }).trim();
  if (inline.length + used <= 118) {
    node.flow = true;
    return;
  }
  for (const item of node.items) {
    if (isMap(node)) layOut(item.value, used + String(item.key.value).length + 4);
    else layOut(item, used + 4);
  }
}

// ${...} and expressions read better in quotes, and some of them would break a one-line map without.
function needsQuotes(text) {
  return /[{}[\],#&*!|>'%@`]|: |\$\{/.test(text);
}
