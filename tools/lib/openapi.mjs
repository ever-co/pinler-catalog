// Reads an OpenAPI 3 or Swagger 2 file and gives the facts a tool file needs.
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';

const methods = ['get', 'post', 'put', 'patch', 'delete'];
const keptFormats = new Set(['email', 'uri', 'date', 'date-time', 'hostname']);

export async function readApi(source) {
  const text = /^https:/.test(source) ? await (await fetch(source)).text() : readFileSync(source, 'utf8');
  return new Api(text.trimStart().startsWith('{') ? JSON.parse(text) : parse(text, { maxAliasCount: -1 }));
}

export class Api {
  constructor(document) {
    this.document = document;
  }

  operations() {
    return Object.entries(this.document.paths ?? {}).flatMap(([path, item]) =>
      methods.filter(method => item[method]).map(method => ({
        name: `${method.toUpperCase()} ${path}`,
        path,
        method: method.toUpperCase(),
        summary: (item[method].summary ?? item[method].operationId ?? '').split('\n')[0],
        tags: item[method].tags ?? [],
      })));
  }

  /** Gives { method, path, inputs, answer }; an input is { at: "query.x", required, field }. */
  operation(name) {
    const [method, path] = name.split(' ');
    const item = this.document.paths?.[path];
    const operation = item?.[method.toLowerCase()];
    if (!operation) throw new Error(`"${name}" is not in this file`);
    const given = [...(item.parameters ?? []), ...(operation.parameters ?? [])].map(parameter => this.resolve(parameter));
    const body = this.bodySchema(operation, given);
    const inputs = given
      .filter(parameter => ['query', 'path', 'header'].includes(parameter.in))
      .map(parameter => ({
        at: `${parameter.in}.${parameter.name}`,
        required: Boolean(parameter.required),
        field: this.field(parameter.schema ?? parameter),
      }));
    return { method, path, inputs: [...inputs, ...this.bodyInputs(body, 'body')], answer: this.answerSchema(operation) };
  }

  bodySchema(operation, parameters) {
    const body = this.resolve(operation.requestBody ?? {});
    const content = body.content ?? {};
    const media = content['application/json'] ?? Object.values(content)[0];
    return media?.schema ?? parameters.find(parameter => parameter.in === 'body')?.schema;
  }

  bodyInputs(schema, place, depth = 0) {
    const { properties = {}, required = [] } = this.flatten(schema);
    return Object.entries(properties).flatMap(([name, property]) => {
      const inner = this.flatten(property);
      const at = `${place}.${name}`;
      if (inner.properties && depth < 3) return this.bodyInputs(property, at, depth + 1);
      return [{ at, required: depth === 0 && required.includes(name), field: this.field(property) }];
    });
  }

  answerSchema(operation) {
    const answers = operation.responses ?? {};
    const good = this.resolve(answers['200'] ?? answers['201'] ?? answers['202'] ?? answers.default ?? {});
    const media = good.content?.['application/json'] ?? Object.values(good.content ?? {})[0];
    return media?.schema ?? good.schema;
  }

  resolve(node, seen = 0) {
    if (!node?.$ref) return node;
    if (!node.$ref.startsWith('#/') || seen > 20) return {};
    const target = node.$ref.slice(2).split('/').reduce((current, key) => current?.[decodeURIComponent(key).replaceAll('~1', '/').replaceAll('~0', '~')], this.document);
    return this.resolve(target ?? {}, seen + 1);
  }

  /** One schema without references, joined parts and "or null". */
  flatten(schema) {
    const node = this.resolve(schema) ?? {};
    const choices = (node.anyOf ?? node.oneOf)?.map(choice => this.resolve(choice)).filter(choice => choice.type !== 'null');
    if (choices?.length) return { ...node, anyOf: undefined, oneOf: undefined, ...this.flatten(choices[0]) };
    if (!node.allOf) return node;
    return node.allOf.map(part => this.flatten(part)).reduce((joined, part) => ({
      ...joined,
      ...part,
      properties: { ...joined.properties, ...part.properties },
      required: [...(joined.required ?? []), ...(part.required ?? [])],
    }), { ...node, allOf: undefined });
  }

  /** The schema as the cut-down form of our files. Descriptions are not taken over: ours are our own. */
  field(schema, depth = 0) {
    const node = this.flatten(schema);
    const type = [node.type].flat().find(name => name && name !== 'null') ?? (node.properties ? 'object' : 'string');
    const field = { type };
    if (node.enum) field.enum = node.enum.filter(value => value !== null);
    for (const key of ['minimum', 'maximum', 'maxLength', 'minItems', 'maxItems']) {
      if (typeof node[key] === 'number') field[key] = node[key];
    }
    if (keptFormats.has(node.format)) field.format = node.format;
    if (['string', 'number', 'boolean'].includes(typeof node.default)) field.default = node.default;
    if (type === 'array') field.items = this.field(node.items ?? { type: 'string' }, depth + 1);
    if (type === 'object' && node.properties && depth < 3) {
      field.properties = Object.fromEntries(Object.entries(node.properties).map(([name, inner]) => [name, this.field(inner, depth + 1)]));
    }
    return field;
  }

  /** The shape of an answer in few words, to find paths: { email: string, people: [ { name: string } ] }. */
  outline(schema, depth = 0) {
    const node = this.flatten(schema ?? {});
    if (depth > 7) return '…';
    if (node.properties) return Object.fromEntries(Object.entries(node.properties).map(([name, inner]) => [name, this.outline(inner, depth + 1)]));
    if (node.items) return [this.outline(node.items, depth + 1)];
    if (node.enum) return node.enum.slice(0, 12).join('|');
    return [node.type].flat().find(name => name && name !== 'null') ?? 'any';
  }
}
