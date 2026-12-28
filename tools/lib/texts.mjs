// Rules about text: no secret, no real person, plain words.
const secretForms = [
  /\bsk-[A-Za-z0-9_-]{16,}/,
  /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/,
  /\bgh[pousr]_[A-Za-z0-9]{20,}/,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/,
  /\bAIza[A-Za-z0-9_-]{30,}/,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\./,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\b(?:Bearer|Basic)\s+[A-Za-z0-9+/_=-]{20,}/,
];
const reservedHost = /(?:^|\.)(?:example\.(?:com|org|net)|[a-z0-9-]+\.(?:example|test|invalid))$|^(?:example|test|invalid|localhost)$/;
const emailForm = /[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g;
const phoneForm = /^\+?\d[\d ().-]{7,18}\d$/;
// Number ranges that regulators keep free for stories and examples.
const fictionalPhones = [/^1\d{3}55501\d\d$/, /^442079460\d{3}$/, /^447700900\d{3}$/, /^331990\d{5}$/, /^61[2378]\d{4}0\d{3}$|^61491570\d{3}$/];
const emoji = /\p{Extended_Pictographic}/u;

export function secretProblems(text) {
  const found = secretForms.find(form => form.test(text));
  return found ? ['holds something that looks like a key or a password'] : [];
}

/** Example files may name only people, sites and numbers that cannot exist. */
export function personProblems(data) {
  const problems = [];
  walkTexts(data, (text, path) => {
    for (const [address, host] of text.matchAll(emailForm)) {
      if (!reservedHost.test(host.toLowerCase())) problems.push(`${path}: ${address} could be a real address, use example.com`);
    }
    if (phoneForm.test(text) && /phone|mobile|(^|\.)tel|whatsapp|msisdn/i.test(path) && !isFictionalPhone(text)) {
      problems.push(`${path}: ${text} could be a real phone number, use +1 202 555 01xx`);
    }
  });
  return problems;
}

function isFictionalPhone(text) {
  const digits = text.replace(/\D/g, '');
  const withCountry = digits.length === 10 ? `1${digits}` : digits;
  return fictionalPhones.some(form => form.test(withCountry));
}

/** House style for the texts we write ourselves. */
export function styleProblems(text) {
  const problems = [];
  if (text.includes('\u2014')) problems.push('has a long dash, use a comma, a colon or two sentences');
  if (emoji.test(text.replace(/[\u00a9\u00ae\u2122]/g, ''))) problems.push('has an emoji');
  return problems;
}

/** `names` is a private list, one name per line, that stays outside this repository. */
export function nameProblems(text, names) {
  const lower = text.toLowerCase();
  return names
    .filter(name => new RegExp(`(?<![a-z0-9])${escape(name.toLowerCase())}(?![a-z0-9])`).test(lower))
    .map((_name, index) => `names a product that must not be named here (entry ${index + 1} found of the private list)`);
}

function escape(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function walkTexts(data, visit, path = '') {
  if (typeof data === 'string') visit(data, path || 'the file');
  else if (Array.isArray(data)) data.forEach((item, index) => walkTexts(item, visit, `${path}[${index}]`));
  else if (data && typeof data === 'object') {
    for (const [key, value] of Object.entries(data)) walkTexts(value, visit, path ? `${path}.${key}` : key);
  }
}

export function walkKeys(data, visit, path = '') {
  if (Array.isArray(data)) data.forEach((item, index) => walkKeys(item, visit, `${path}[${index}]`));
  else if (data && typeof data === 'object') {
    for (const [key, value] of Object.entries(data)) {
      visit(key, value, path);
      walkKeys(value, visit, path ? `${path}.${key}` : key);
    }
  }
}
