import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalAnswer, parseTable } from '../lib/answers.mjs';

const single = { answer: { form: 'json', emptyStatus: [404], error: "status == 'failed' && message", empty: 'email == null', job: { email: 'email' } } };
const many = { answer: { form: 'json', rows: 'people', total: 'count', job: { name: 'name', title: 'title' } } };

test('error rules of tool and provider come before the usual statuses', () => {
  const rules = [{ status: 400, when: "code == 'NO_CREDITS'", is: 'outOfCredit', say: 'message' }, { when: 'blocked', is: 'keyRefused' }];
  const gone = normalAnswer(single, { status: 400, body: { code: 'NO_CREDITS', message: 'Buy more credits' } }, ['email'], rules);
  assert.deepEqual(gone, { state: 'failed', is: 'outOfCredit', message: 'Buy more credits' });
  assert.equal(normalAnswer(single, { status: 400, body: { code: 'BAD_NAME' } }, ['email'], rules).is, 'inputRefused');
  assert.deepEqual(normalAnswer(single, { body: { blocked: true } }, ['email'], rules), { state: 'failed', is: 'keyRefused', message: 'the provider says: keyRefused' });
  assert.equal(normalAnswer(single, { status: 400, body: '<html>' }, ['email'], rules).is, 'inputRefused');
  assert.deepEqual(normalAnswer(single, { status: 404, body: {} }, ['email'], rules), { state: 'nothing' });
});

test('statuses without a rule', () => {
  const kinds = [401, 403, 402, 429, 422, 503, 500].map(status => normalAnswer(single, { status, body: {} }, ['email']).is);
  assert.deepEqual(kinds, ['keyRefused', 'keyRefused', 'outOfCredit', 'tooManyRequests', 'inputRefused', 'busy', 'failed']);
});

test('found, nothing and failed are told apart', () => {
  assert.deepEqual(normalAnswer(single, { body: { email: 'jane@example.com' } }, ['email']), { state: 'found', job: { email: 'jane@example.com' } });
  assert.deepEqual(normalAnswer(single, { body: { email: null } }, ['email']), { state: 'nothing' });
  assert.deepEqual(normalAnswer(single, { status: 404, body: 'none' }, ['email']), { state: 'nothing' });
  assert.deepEqual(normalAnswer(single, { body: { status: 'failed', message: 'no credits' } }, ['email']), { state: 'failed', message: 'no credits' });
  assert.equal(normalAnswer(single, { status: 500, body: {} }, ['email']).state, 'failed');
});

test('a row without the required key is dropped, and no row at all is nothing', () => {
  const body = { count: 2, people: [{ name: 'Jane Roe', title: null }, { title: 'Head' }] };
  assert.deepEqual(normalAnswer(many, { body }, ['name']), { state: 'found', job: [{ name: 'Jane Roe' }], total: 2 });
  assert.deepEqual(normalAnswer(many, { body: { people: [] } }, ['name']), { state: 'nothing' });
  assert.deepEqual(normalAnswer(many, { body: {} }, ['name']), { state: 'nothing' });
});

test('lines of JSON are a list', () => {
  const tool = { answer: { form: 'jsonl', rows: '@', job: { name: 'name' } } };
  assert.deepEqual(normalAnswer(tool, { body: '{"name":"a"}\n\n{"name":"b"}\n' }).job, [{ name: 'a' }, { name: 'b' }]);
});

test('a table keeps separators, quotes and line ends inside quoted cells', () => {
  const text = '\uFEFFName;Note\r\n"Roe; Jane";"says ""hi""\nthere"\r\nDoe;\r\n';
  assert.deepEqual(parseTable(text, ';'), [{ Name: 'Roe; Jane', Note: 'says "hi"\nthere' }, { Name: 'Doe', Note: '' }]);
  assert.deepEqual(parseTable('', ','), []);
});
