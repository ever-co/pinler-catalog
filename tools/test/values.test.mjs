import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compute, fill, fillText, read, ValueError, withWordLists } from '../lib/values.mjs';
import { toMoment } from '../lib/moments.mjs';

const scope = { input: { domain: 'example.com', list: ['a', 'b'], count: 5, empty: '', off: false } };

test('a text that is one name keeps the type of the value', () => {
  assert.deepEqual(fillText('${input.list}', scope), ['a', 'b']);
  assert.equal(fillText('${input.count}', scope), 5);
  assert.equal(fillText('${input.off}', scope), false);
});

test('a name inside a longer text is written into it', () => {
  assert.equal(fillText('site:${input.domain} (${input.count})', scope), 'site:example.com (5)');
});

test('a missing, null or empty value leaves the key out', () => {
  const node = { a: '${input.nothing}', b: 'x ${input.empty}', c: '${input.domain}' };
  assert.deepEqual(fill(node, scope), { c: 'example.com' });
});

test('an object or list that loses everything is left out, an empty one stays', () => {
  const node = { filters: { a: '${input.nothing}' }, names: ['${input.nothing}'], open: {}, size: 1 };
  assert.deepEqual(fill(node, scope), { open: {}, size: 1 });
});

test('a list inside a longer text is refused', () => {
  assert.throws(() => fillText('x ${input.list}', scope), ValueError);
});

test('anything but plain names inside ${} is refused', () => {
  assert.throws(() => fillText('${input.domain || 1}', scope), ValueError);
  assert.throws(() => fillText('${}', scope), ValueError);
  assert.throws(() => fillText('${a.b.c.d.e.f.g.h.i}', scope), ValueError);
});

test('$${ stands for a plain ${', () => {
  assert.equal(fillText('$${input.domain} is ${input.domain}', scope), '${input.domain} is example.com');
  assert.equal(fillText('$${input.domain}', scope), '${input.domain}');
});

test('names from the prototype have no value', () => {
  assert.equal(fillText('${input.constructor}', scope), undefined);
  assert.equal(fillText('${constructor.name}', scope), undefined);
});

test('a computed value translates, multiplies and converts in that order', () => {
  assert.equal(compute({ $from: "join(',', input.list)" }, scope), 'a,b');
  assert.equal(compute({ $from: 'sort', $words: { newest: 'date_desc', '*': 'relevance' } }, { sort: 'newest' }), 'date_desc');
  assert.equal(compute({ $from: 'sort', $words: { newest: 'date_desc', '*': 'relevance' } }, { sort: 'other' }), 'relevance');
  assert.equal(compute({ $from: 'sort', $words: { newest: 'date_desc' } }, { sort: 'other' }), undefined);
  assert.equal(compute({ $from: 'score', $times: 0.01 }, { score: 57 }), 0.57);
  assert.equal(compute({ $from: 'score', $times: 0.01 }, { score: '57' }), 0.57);
  assert.equal(compute({ $from: 'level', $words: { high: '90' }, $times: 0.01, $as: 'text' }, { level: 'high' }), '0.9');
});

test('a computed value without a source is left out', () => {
  assert.deepEqual(read({ a: { $from: 'nothing', $as: 'integer' }, b: 'yes' }, { yes: 1 }), { b: 1 });
});

test('conversions', () => {
  const as = (value, kind) => compute({ $from: 'value', $as: kind }, { value });
  assert.equal(as('12.6', 'integer'), 13);
  assert.equal(as('1,200', 'number'), undefined);
  assert.equal(as('TRUE', 'boolean'), true);
  assert.equal(as('maybe', 'boolean'), undefined);
  assert.equal(as(7, 'text'), '7');
  assert.equal(as('2026-12-20T10:15:00+02:00', 'day'), '2026-12-20');
  assert.equal(as('2025-12-20', 'seconds'), 1766188800);
  assert.equal(as('https://www.Example.com/about?x=1', 'domain'), 'example.com');
  assert.equal(as('shop.example.com', 'domain'), 'shop.example.com');
  assert.equal(as('not a site', 'domain'), undefined);
  assert.equal(as('US', 'lower'), 'us');
  assert.equal(as('de', 'upper'), 'DE');
});

test('moments', () => {
  assert.equal(toMoment(1766217600), '2025-12-20T08:00:00Z');
  assert.equal(toMoment(1766217600000), '2025-12-20T08:00:00Z');
  assert.equal(toMoment('1766217600'), '2025-12-20T08:00:00Z');
  assert.equal(toMoment('2026-12-20'), '2026-12-20T00:00:00Z');
  assert.equal(toMoment('20261218T143000Z'), '2026-12-18T14:30:00Z');
  assert.equal(toMoment('20261218'), '2026-12-18T00:00:00Z');
  assert.equal(toMoment('2026-12-20 09:30'), '2026-12-20T09:30:00Z');
  assert.equal(toMoment('2026-12-20T09:30:15.123+0100'), '2026-12-20T08:30:15Z');
  assert.equal(toMoment('Sun, 20 Dec 2026 09:30:00 GMT'), '2026-12-20T09:30:00Z');
  assert.equal(toMoment('yesterday'), undefined);
  assert.equal(toMoment('2026'), undefined);
});

test('an expression that fails says which one', () => {
  assert.throws(() => read({ a: "join(',', nothing)" }, {}), /join\(',', nothing\) failed/);
});

test('a named word list comes from the provider', () => {
  const tool = { request: { query: { place: { $from: 'input.country', $words: 'countries' } } } };
  assert.deepEqual(withWordLists(tool, { countries: { DE: 2276 } }).request.query.place.$words, { DE: 2276 });
  assert.throws(() => withWordLists(tool, {}), /no word list "countries"/);
});
