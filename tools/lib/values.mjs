// Fills ${...} texts and works out expressions. The Rust engine in Pinler follows the same rules.
import jmespath from 'jmespath';
import { toMoment } from './moments.mjs';

// A name has at most 8 parts. "$${" stands for a plain "${" and is no hole.
const hole = /\$\$\{|\$\{([A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*){0,7})\}/g;
const wholeHole = /^\$\{([A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*){0,7})\}$/;

export class ValueError extends Error {}

export function isComputed(node) {
  return isObject(node) && Object.hasOwn(node, '$from');
}

export function isObject(node) {
  return node !== null && typeof node === 'object' && !Array.isArray(node);
}

/** A value that is absent, null or an empty text counts as "no value". */
export function hasValue(value) {
  return value !== undefined && value !== null && value !== '';
}

export function lookUp(scope, path) {
  let current = scope;
  for (const name of path.split('.')) {
    if (!isObject(current) || !Object.hasOwn(current, name)) return undefined;
    current = current[name];
  }
  return hasValue(current) ? current : undefined;
}

/** The names a text asks for: "a ${input.b}" gives ["input.b"]. */
export function holesOf(text) {
  return [...text.matchAll(hole)].map(match => match[1]).filter(Boolean);
}

export function assertTemplate(text) {
  const rest = text.replace(hole, '');
  if (rest.includes('${')) throw new ValueError(`"${text}" has a \${ that is not a plain name`);
}

/**
 * Fills one text. Gives undefined when a name in it has no value. A text that is one name keeps the type of its value.
 * With `encode` the result is always a text, and every value goes through it.
 */
export function fillText(text, scope, encode) {
  assertTemplate(text);
  const whole = wholeHole.exec(text);
  if (whole && !encode) return lookUp(scope, whole[1]);
  let missing = false;
  const filled = text.replace(hole, (_match, path) => {
    if (path === undefined) return '${';
    const value = lookUp(scope, path);
    if (value === undefined) {
      missing = true;
      return '';
    }
    if (typeof value === 'object') throw new ValueError(`"${path}" is a list or an object and cannot stand inside "${text}"`);
    return encode ? encode(String(value)) : String(value);
  });
  return missing ? undefined : filled;
}

/** Runs one expression. Null and absent are both "no value". */
export function ask(expression, data) {
  let found;
  try {
    found = jmespath.search(data, expression);
  } catch (error) {
    throw new ValueError(`the expression ${expression} failed: ${error.message}`, { cause: error });
  }
  return found === null ? undefined : found;
}

export function assertExpression(expression) {
  try {
    jmespath.compile(expression);
  } catch (error) {
    throw new ValueError(`the expression ${expression} cannot be read: ${error.message}`, { cause: error });
  }
}

/** What JMESPath calls true: everything but null, false, "", [] and {}. */
export function isTruthy(value) {
  if (!hasValue(value) || value === false) return false;
  if (Array.isArray(value)) return value.length > 0;
  if (isObject(value)) return Object.keys(value).length > 0;
  return true;
}

export function compute(node, scope) {
  let value = ask(node.$from, scope);
  if (value === undefined) return undefined;
  if (node.$words) value = translate(node.$words, value);
  if (value === undefined) return undefined;
  if (node.$times !== undefined) value = multiply(value, node.$times);
  if (node.$as) value = convert(value, node.$as);
  return hasValue(value) ? value : undefined;
}

/** Gives a copy of a tool in which every named word list is replaced by the list of its provider. */
export function withWordLists(node, words = {}) {
  if (Array.isArray(node)) return node.map(item => withWordLists(item, words));
  if (!isObject(node)) return node;
  const copy = Object.fromEntries(Object.entries(node).map(([key, value]) => [key, withWordLists(value, words)]));
  if (typeof copy.$words === 'string') {
    if (!Object.hasOwn(words, copy.$words)) throw new ValueError(`the provider file has no word list "${copy.$words}"`);
    copy.$words = words[copy.$words];
  }
  return copy;
}

function translate(words, value) {
  const key = String(value);
  if (Object.hasOwn(words, key)) return words[key];
  return Object.hasOwn(words, '*') ? words['*'] : undefined;
}

function multiply(value, factor) {
  const number = asNumber(value);
  if (number === undefined) return undefined;
  return Number((number * factor).toPrecision(12));
}

function asNumber(value) {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

function convert(value, kind) {
  switch (kind) {
    case 'text':
      return typeof value === 'object' ? undefined : String(value);
    case 'number':
      return asNumber(value);
    case 'integer': {
      const number = asNumber(value);
      return number === undefined ? undefined : Math.round(number);
    }
    case 'boolean':
      return asBoolean(value);
    case 'date':
      return toMoment(value);
    case 'day':
      return toMoment(value)?.slice(0, 10);
    case 'seconds': {
      const moment = toMoment(value);
      return moment === undefined ? undefined : Date.parse(moment) / 1000;
    }
    case 'domain':
      return asDomain(value);
    case 'lower':
      return String(value).toLowerCase();
    case 'upper':
      return String(value).toUpperCase();
    default:
      throw new ValueError(`"${kind}" is not a known $as`);
  }
}

// "https://www.Example.com/about" and "example.com" both give "example.com".
function asDomain(value) {
  const host = String(value).trim().toLowerCase().replace(/^[a-z][a-z0-9+.-]*:\/\//, '').split(/[/?#]/)[0];
  const bare = host.replace(/^.*@/, '').replace(/:\d+$/, '').replace(/^www\./, '').replace(/\.$/, '');
  return /^[^\s.]+(\.[^\s.]+)+$/.test(bare) ? bare : undefined;
}

function asBoolean(value) {
  if (typeof value === 'boolean') return value;
  const text = String(value).toLowerCase();
  if (['true', 'yes', '1'].includes(text)) return true;
  if (['false', 'no', '0'].includes(text)) return false;
  return undefined;
}

/** Builds a request value: texts are templates. */
export function fill(node, scope) {
  return build(node, text => fillText(text, scope), scope);
}

/** Builds an answer value: texts are expressions. */
export function read(node, data) {
  return build(node, expression => ask(expression, data), data);
}

// Keys without a value are left out. A list or an object that loses everything it had is left out as well.
function build(node, onText, scope) {
  if (typeof node === 'string') {
    const value = onText(node);
    return hasValue(value) ? value : undefined;
  }
  if (isComputed(node)) return compute(node, scope);
  if (Array.isArray(node)) {
    const items = node.map(item => build(item, onText, scope)).filter(item => item !== undefined);
    return node.length > 0 && items.length === 0 ? undefined : items;
  }
  if (isObject(node)) {
    const entries = Object.entries(node).map(([key, value]) => [key, build(value, onText, scope)]);
    const kept = entries.filter(([, value]) => value !== undefined);
    return entries.length > 0 && kept.length === 0 ? undefined : Object.fromEntries(kept);
  }
  return node;
}
