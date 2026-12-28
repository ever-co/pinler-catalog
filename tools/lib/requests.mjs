// Builds the outbound call of a tool from its input.
import { fill, fillText, hasValue, isObject, ValueError } from './values.mjs';

/** Adds the defaults of the top-level inputs. */
export function withDefaults(fields, input) {
  const filled = { ...input };
  for (const [name, field] of Object.entries(fields.properties)) {
    if (!hasValue(filled[name]) && field.default !== undefined) filled[name] = field.default;
  }
  return filled;
}

/** Gives { method, url, headers, body, bodyForm } without any credential. */
export function buildRequest(provider, request, scope) {
  const origin = fillAddress(request.origin ?? provider.origin, scope, value => value);
  const path = fillAddress(request.path, scope, encodeURIComponent);
  const url = new URL(origin.replace(/\/$/, '') + path);
  for (const [name, value] of pairs(request.query, scope)) url.searchParams.append(name, value);
  const headers = mergeHeaders(pairs(provider.headers, scope), pairs(request.headers, scope));
  const built = { method: request.method ?? 'GET', url, headers };
  if (request.body !== undefined) return { ...built, body: fill(request.body, scope) ?? {}, bodyForm: 'json' };
  if (request.form) return { ...built, body: pairs(request.form, scope), bodyForm: 'form' };
  if (request.parts) return { ...built, body: pairs(request.parts, scope), bodyForm: 'parts' };
  if (request.raw !== undefined) return { ...built, body: fillText(request.raw, scope), bodyForm: 'raw' };
  return built;
}

// The provider's headers come first; a tool's own header of the same name, in any case, wins.
function mergeHeaders(general, own) {
  const taken = new Set(own.map(([name]) => name.toLowerCase()));
  return Object.fromEntries([...general.filter(([name]) => !taken.has(name.toLowerCase())), ...own]);
}

function fillAddress(text, scope, encode) {
  const filled = fillText(text, scope, encode);
  if (filled === undefined) throw new ValueError(`an input that the address ${text} needs has no value`);
  return filled;
}

// A list repeats its key. Numbers and booleans become texts.
function pairs(node, scope) {
  const filled = node ? fill(node, scope) ?? {} : {};
  return Object.entries(filled).flatMap(([name, value]) => {
    const values = Array.isArray(value) ? value : [value];
    if (values.some(item => isObject(item) || Array.isArray(item))) {
      throw new ValueError(`"${name}" is a list of lists or an object, which only a JSON body can carry`);
    }
    return values.map(item => [name, String(item)]);
  });
}

/** Adds the credential of a connection to a built call. */
export function withAccess(provider, call, fields) {
  const send = provider.access.send;
  const parts = send === undefined ? [] : [send].flat();
  for (const part of parts) addPart(call, part, fields);
  return call;
}

function addPart(call, part, fields) {
  if (part.user !== undefined) {
    const user = fillText(part.user, fields) ?? '';
    const password = fillText(part.password, fields) ?? '';
    call.headers.Authorization = 'Basic ' + Buffer.from(`${user}:${password}`).toString('base64');
    return;
  }
  const value = fillText(part.as, fields);
  if (value === undefined) return;
  if (part.header) call.headers[part.header] = String(value);
  if (part.query) call.url.searchParams.set(part.query, String(value));
  if (part.body) call.body = { ...call.body, [part.body]: value };
}

/**
 * True when the address lies inside what the provider file allows. `access` holds the open fields of the connection:
 * an origin that is one field, such as `${access.server}`, is the server the customer named when connecting.
 */
export function staysInside(provider, url, access = {}) {
  if (url.protocol !== 'https:') return false;
  const own = ownOriginOf(provider, access);
  if (own && sameHost(own.replace(/\$\{[^}]*\}/g, '*'), url)) return true;
  return (provider.extraOrigins ?? []).some(pattern => sameHost(pattern, url));
}

const fieldOrigin = /^\$\{access\.([A-Za-z_][A-Za-z0-9_]*)\}$/;

function ownOriginOf(provider, access) {
  const field = fieldOrigin.exec(provider.origin)?.[1];
  if (field === undefined) return provider.origin.startsWith('${') ? undefined : provider.origin;
  return ownOriginProblems(access[field]).length === 0 ? new URL(access[field]).origin : undefined;
}

/**
 * What is wrong with a server the customer names: it must be https, a host name with a dot and nothing after the
 * origin. Addresses in numbers and local names are refused here; the engine also refuses a name that resolves to a
 * private, loopback or link-local address, at every call.
 */
export function ownOriginProblems(value) {
  let url;
  try {
    url = new URL(String(value ?? ''));
  } catch {
    return ['is not an address'];
  }
  const problems = [];
  if (url.protocol !== 'https:') problems.push('must start with https://');
  if (url.username || url.password) problems.push('may not hold a user or password');
  if (url.pathname !== '/' || url.search || url.hash || !/^https:\/\/[^/?#]+\/?$/.test(String(value))) {
    problems.push('must be only the origin, such as https://social.example');
  }
  const host = url.hostname.toLowerCase();
  if (/^\[|^\d+(\.\d+){3}$/.test(host)) problems.push('must be a host name, not an address in numbers');
  else if (!host.includes('.') || host === 'localhost' || /\.(localhost|local|internal|lan|home\.arpa)$/.test(host)) {
    problems.push('must be a public host name');
  }
  return problems;
}

function sameHost(pattern, url) {
  const host = pattern.replace(/^https:\/\//, '').split('/')[0];
  const labels = host.split('.');
  const actual = url.host.split('.');
  return labels.length === actual.length && labels.every((label, index) => label === '*' || label === actual[index]);
}
