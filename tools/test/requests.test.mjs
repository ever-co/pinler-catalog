import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildRequest, ownOriginProblems, staysInside, withAccess, withDefaults } from '../lib/requests.mjs';

const provider = {
  origin: 'https://api.example.com/v1',
  extraOrigins: ['https://*.example.net'],
  access: { way: 'key', send: { header: 'Authorization', as: 'Bearer ${key}' } },
};

test('headers of the provider go along, a tool header of the same name wins', () => {
  const withHeaders = { ...provider, headers: { Accept: 'application/json', 'X-Version': '2' } };
  const { headers } = buildRequest(withHeaders, { method: 'GET', path: '/a', headers: { accept: 'text/csv' } }, { input: {} });
  assert.deepEqual(headers, { 'X-Version': '2', accept: 'text/csv' });
});

test('values in a path are encoded as one segment', () => {
  const { url } = buildRequest(provider, { method: 'GET', path: '/find/${input.name}' }, { input: { name: 'a/b ?c' } });
  assert.equal(url.href, 'https://api.example.com/v1/find/a%2Fb%20%3Fc');
});

test('a missing value in a path stops the call', () => {
  assert.throws(() => buildRequest(provider, { path: '/find/${input.name}' }, { input: {} }), /has no value/);
});

test('a list repeats its key and a missing value leaves it out', () => {
  const query = { 'tag[]': '${input.tags}', page: 1, name: '${input.name}' };
  const { url } = buildRequest(provider, { path: '/x', query }, { input: { tags: ['a', 'b'] } });
  assert.equal(url.search, '?tag%5B%5D=a&tag%5B%5D=b&page=1');
});

test('credentials go where the provider wants them', () => {
  const call = () => buildRequest(provider, { path: '/x', body: { a: 1 } }, { input: {} });
  const send = (part, fields) => withAccess({ access: { send: part } }, call(), fields);
  assert.equal(send({ header: 'Authorization', as: 'Bearer ${key}' }, { key: 'k' }).headers.Authorization, 'Bearer k');
  assert.equal(send({ query: 'api_key', as: '${key}' }, { key: 'k' }).url.search, '?api_key=k');
  assert.deepEqual(send({ body: 'key', as: '${key}' }, { key: 'k' }).body, { a: 1, key: 'k' });
  assert.equal(send({ user: '${key}', password: '' }, { key: 'k' }).headers.Authorization, 'Basic azo=');
  assert.deepEqual(send({ header: 'X-Key', as: '${key}' }, {}).headers, {});
});

test('calls stay on the hosts of the provider', () => {
  const inside = address => staysInside(provider, new URL(address));
  assert.equal(inside('https://api.example.com/other'), true);
  assert.equal(inside('https://acme.example.net/x'), true);
  assert.equal(inside('https://a.b.example.net/x'), false);
  assert.equal(inside('http://api.example.com/v1'), false);
  assert.equal(inside('https://api.example.com.evil.test/v1'), false);
});

test('a server the customer names is the only origin of its connection', () => {
  const own = { origin: '${access.server}', access: { way: 'none' }, extraOrigins: ['https://files.example.org'] };
  const inside = (address, server) => staysInside(own, new URL(address), { server });
  assert.equal(inside('https://social.example/api/v1/trends', 'https://social.example'), true);
  assert.equal(inside('https://social.example:8443/api', 'https://social.example:8443/'), true);
  assert.equal(inside('https://files.example.org/a.png', 'https://social.example'), true);
  assert.equal(inside('https://other.example/api', 'https://social.example'), false);
  assert.equal(inside('https://social.example/api', undefined), false);
  assert.equal(inside('https://social.example/api', 'http://social.example'), false);
  assert.equal(inside('https://social.example/api', 'https://social.example/api'), false);
});

test('a named server must be a public https origin', () => {
  assert.deepEqual(ownOriginProblems('https://social.example'), []);
  assert.deepEqual(ownOriginProblems('https://social.example/'), []);
  const bad = ['http://social.example', 'https://user:pw@social.example', 'https://social.example/api', 'https://social.example?x=1',
    'https://10.0.0.1', 'https://[::1]', 'https://localhost', 'https://printer.local', 'https://intranet', 'social.example', undefined];
  for (const value of bad) assert.notDeepEqual(ownOriginProblems(value), [], String(value));
});

test('defaults fill only what is missing', () => {
  const fields = { properties: { limit: { type: 'integer', default: 10 }, name: { type: 'string' } } };
  assert.deepEqual(withDefaults(fields, {}), { limit: 10 });
  assert.deepEqual(withDefaults(fields, { limit: 3, name: 'x' }), { limit: 3, name: 'x' });
});
