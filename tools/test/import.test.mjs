import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { parse } from 'yaml';
import { expandDraft, writeYaml } from '../lib/drafts.mjs';
import { readApi } from '../lib/openapi.mjs';
import { schemaProblems } from '../lib/schemas.mjs';

const api = await readApi(join(import.meta.dirname, 'import/openapi.yaml'));
const price = { per: 'free', source: 'https://example.com/pricing', checked: '2026-12-20' };
const plan = { provider: 'example', checked: '2026-12-20', docs: 'https://docs.example.com', price };

test('lists calls and reads their inputs', () => {
  assert.deepEqual(api.operations().map(item => item.name), ['GET /companies/{domain}/email', 'POST /people/search']);
  const { inputs, answer } = api.operation('GET /companies/{domain}/email');
  assert.deepEqual(inputs, [
    { at: 'path.domain', required: true, field: { type: 'string' } },
    { at: 'query.full_name', required: true, field: { type: 'string', maxLength: 80 } },
    { at: 'query.page_size', required: false, field: { type: 'integer', minimum: 1, maximum: 50, default: 10 } },
  ]);
  assert.deepEqual(api.outline(answer), { email: 'string', tags: ['string'] });
});

test('a draft becomes a sound tool file', () => {
  const draft = {
    id: 'email-find',
    op: 'GET /companies/{domain}/email',
    does: 'people.email.find',
    title: 'Find a work email',
    about: 'Finds the work email of a person.',
    in: { domain: 'domain', fullName: 'full_name', limit: { at: 'page_size', default: 5 } },
    answer: { job: { email: 'email' } },
  };
  const { tool } = expandDraft(plan, draft, api);
  assert.equal(tool.request.path, '/companies/${input.domain}/email');
  assert.deepEqual(tool.request.query, { full_name: '${input.fullName}', page_size: '${input.limit}' });
  assert.deepEqual(tool.input.required, ['domain', 'fullName']);
  assert.deepEqual(tool.input.properties.limit, { type: 'integer', minimum: 1, maximum: 50, default: 5 });
  const text = writeYaml(tool);
  assert.deepEqual(parse(text), tool);
  assert.deepEqual(schemaProblems('tool', parse(text)), []);
});

test('a body is put together from dotted places', () => {
  const draft = {
    id: 'people-search',
    op: 'POST /people/search',
    title: 'Search for people',
    about: 'Lists people by job title.',
    in: { domain: 'filters.company.domain', titles: 'filters.titles', sort: { at: 'body.sort', words: { newest: 'date' } } },
    fixed: { 'body.size': 50 },
  };
  const { tool } = expandDraft(plan, draft, api);
  assert.deepEqual(tool.request.body, {
    size: 50,
    filters: { company: { domain: '${input.domain}' }, titles: '${input.titles}' },
    sort: { $from: 'input.sort', $words: { newest: 'date' } },
  });
});

test('without an OpenAPI file a draft says where its inputs go', () => {
  const draft = { id: 'x', op: 'GET /sites/{site}', in: { domain: 'path.site', limit: { at: 'query.n', type: 'integer' } } };
  const { tool } = expandDraft(plan, draft);
  assert.equal(tool.request.path, '/sites/${input.domain}');
  assert.deepEqual(tool.input, {
    type: 'object',
    required: ['domain'],
    properties: { domain: { type: 'string', format: 'hostname' }, limit: { type: 'integer' } },
  });
});

test('an input with one possible value is in no call', () => {
  const { tool } = expandDraft(plan, { id: 'x', op: 'GET /x', only: { network: 'youtube' }, in: { handle: 'query.name' } });
  assert.deepEqual(tool.input.properties.network, { type: 'string', enum: ['youtube'], default: 'youtube' });
  assert.deepEqual(tool.request.query, { name: '${input.handle}' });
});

test('an input that is nowhere is named', () => {
  const draft = { id: 'x', op: 'POST /people/search', in: { name: 'nickname' } };
  assert.throws(() => expandDraft(plan, draft, api), /"nickname" is not in the OpenAPI file/);
});
