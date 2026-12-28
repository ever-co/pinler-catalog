// Turns what a provider sends into the normal answer of a job.
import { ask, isTruthy, read, ValueError } from './values.mjs';

/** Reads the body of an answer into data, by the form the tool names. */
export function parseBody(answer, body) {
  switch (answer.form) {
    case 'json':
      return typeof body === 'string' ? JSON.parse(body) : body;
    case 'jsonl':
      return String(body).split(/\r?\n/).filter(line => line.trim() !== '').map(line => JSON.parse(line));
    case 'csv':
      return parseTable(String(body), answer.separator ?? ',');
    case 'text':
      return String(body);
    default:
      return body;
  }
}

/** A table with a header line becomes a list of objects. Quoted cells may hold separators, quotes and line ends. */
export function parseTable(text, separator) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const source = text.replace(/^\uFEFF/, '');
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quoted) {
      if (char === '"' && source[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') quoted = false;
      else cell += char;
      continue;
    }
    if (char === '"' && cell === '') quoted = true;
    else if (char === separator) {
      row.push(cell);
      cell = '';
    } else if (char === '\n') {
      row.push(cell.replace(/\r$/, ''));
      rows.push(row);
      row = [];
      cell = '';
    } else cell += char;
  }
  if (cell !== '' || row.length > 0) rows.push([...row, cell.replace(/\r$/, '')]);
  const [header = [], ...lines] = rows.filter(cells => cells.some(value => value !== ''));
  return lines.map(cells => Object.fromEntries(header.map((name, index) => [name.trim(), cells[index] ?? ''])));
}

// What a status says when no rule of the provider or tool says more.
const statusKinds = { 401: 'keyRefused', 403: 'keyRefused', 402: 'outOfCredit', 429: 'tooManyRequests', 503: 'busy' };
const refused = new Set([400, 404, 405, 409, 410, 415, 422]);

export function statusKind(status) {
  if (statusKinds[status]) return statusKinds[status];
  return refused.has(status) ? 'inputRefused' : 'failed';
}

/**
 * Gives { state: "found" | "nothing" | "failed", job?, total?, is?, message? }.
 * `required` are the keys the job's output must have for a result to count.
 * `rules` are the `errors` of the tool, then of the provider.
 */
export function normalAnswer(tool, { status = 200, body }, required = [], rules = []) {
  const { answer } = tool;
  if (answer.emptyStatus?.includes(status)) return { state: 'nothing' };
  const broken = ruleFailure(rules, status, () => parseBody(answer, body));
  if (broken) return broken;
  if (status < 200 || status > 299) {
    return { state: 'failed', is: statusKind(status), message: `the provider answered with status ${status}` };
  }
  const data = parseBody(answer, body);
  if (answer.error) {
    const failure = ask(answer.error, data);
    if (isTruthy(failure)) return { state: 'failed', message: typeof failure === 'string' ? failure : 'the provider said the call failed' };
  }
  if (answer.empty && isTruthy(ask(answer.empty, data))) return { state: 'nothing' };
  if (!answer.job) return { state: 'found' };
  if (answer.rows) return listAnswer(answer, data, required);
  const job = read(answer.job, data);
  return isComplete(job, required) ? { state: 'found', job } : { state: 'nothing' };
}

function ruleFailure(rules, status, parse) {
  let data;
  const answer = () => {
    if (data === undefined) {
      try {
        data = parse();
      } catch {
        data = null;
      }
    }
    return data;
  };
  for (const rule of rules) {
    if (rule.status !== undefined && ![rule.status].flat().includes(status)) continue;
    if (rule.when !== undefined && !isTruthy(ask(rule.when, answer()))) continue;
    const said = rule.say === undefined ? undefined : ask(rule.say, answer());
    return { state: 'failed', is: rule.is, message: typeof said === 'string' && said !== '' ? said : `the provider says: ${rule.is}` };
  }
  return undefined;
}

function listAnswer(answer, data, required) {
  const rows = ask(answer.rows, data) ?? [];
  if (!Array.isArray(rows)) throw new ValueError(`answer.rows (${answer.rows}) does not give a list`);
  const job = rows.map(row => read(answer.job, row)).filter(row => isComplete(row, required));
  if (job.length === 0) return { state: 'nothing' };
  const total = answer.total ? ask(answer.total, data) : undefined;
  return { state: 'found', job, ...(total === undefined ? {} : { total }) };
}

function isComplete(result, required) {
  return result !== undefined && required.every(key => Object.hasOwn(result, key));
}
