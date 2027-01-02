// Checks data against the JSON Schemas in schema/.
import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

const kinds = ['provider', 'tool', 'job', 'recipe', 'destination', 'assistant-pack'];

function readSchema(name) {
  return JSON.parse(readFileSync(new URL(`../../schema/${name}.v1.json`, import.meta.url), 'utf8'));
}

function makeAjv() {
  const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false, strictTypes: false, strictTuples: false });
  addFormats(ajv);
  // The schema of the packs comes from a type of the server, which also says how large a number may be.
  ajv.addFormat('uint32', { type: 'number', validate: number => number <= 0xffff_ffff });
  ajv.addSchema(readSchema('parts'));
  return ajv;
}

const ajv = makeAjv();
const validators = new Map(kinds.map(kind => [kind, ajv.compile(readSchema(kind))]));

/** Gives a list of messages, empty when the data fits. */
export function schemaProblems(kind, data) {
  const errors = schemaErrors(kind, data);
  return errors.length > 0 ? describe(errors) : [];
}

/** Gives what the validator found, for a check with sentences of its own. */
export function schemaErrors(kind, data) {
  const validate = validators.get(kind);
  return validate(data) ? [] : validate.errors;
}

const fieldsAjv = makeAjv();
const compiled = new WeakMap();

/** Checks a value against the `input` or `output` fields of a file. Names the fields do not list are refused. */
export function fieldProblems(fields, value) {
  let validate = compiled.get(fields);
  if (!validate) {
    validate = fieldsAjv.compile(closed(fields));
    compiled.set(fields, validate);
  }
  return validate(value) ? [] : describe(validate.errors);
}

function closed(field) {
  const copy = { ...field };
  if (field.properties) {
    copy.properties = Object.fromEntries(Object.entries(field.properties).map(([name, inner]) => [name, closed(inner)]));
    copy.additionalProperties = false;
  }
  if (field.items) copy.items = closed(field.items);
  return copy;
}

// A choice ("anyOf") reports every branch; the deepest messages say what is really wrong.
function describe(errors) {
  const useful = errors.filter(error => !['anyOf', 'oneOf', 'if', 'not'].includes(error.keyword));
  const chosen = useful.length > 0 ? useful : errors;
  const messages = chosen.map(error => {
    const place = error.instancePath.replace(/^\//, '').replaceAll('/', '.') || 'the file';
    const detail = error.params.additionalProperty ?? error.params.allowedValues?.join(', ') ?? '';
    return `${place} ${error.message}${detail ? ` (${detail})` : ''}`;
  });
  return [...new Set(messages)].slice(0, 12);
}
