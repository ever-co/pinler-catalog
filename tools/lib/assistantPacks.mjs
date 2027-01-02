// What is wrong with a pack, in the sentences the server says too: `AssistantPack::problems` in ever-co/pinler,
// crates/contracts/agents-api. The files in tools/test/assistant-packs hold both readers to the same words.
import { schemaErrors } from './schemas.mjs';

/** Both readers refuse a larger pack. */
export const largestPack = 64 * 1024;

const format = 1;
const nameLength = 60;
const sentenceLength = 200;
const jobLength = 4000;
const questionLength = 80;
const idLength = 40;
const mostAbilities = 30;
const mostSteps = 20;
const mostTimes = 100;
const mostSettings = 10;
const mostEntries = 20;
const keyLength = 24;

/** Gives every problem as { field, message }. A pack whose form cannot be read gets no other sentences. */
export function assistantPackProblems(pack) {
  const unread = formProblems(pack);
  if (unread.length > 0) return unread;
  return [
    ...wordProblems(pack),
    ...abilityProblems(pack),
    ...planProblems(pack),
    ...secretProblems(pack),
  ];
}

/** The problem as one line, the field first. */
export function asLine({ field, message }) {
  return field ? `${field}: ${message}` : message;
}

const misfit = 'This value does not fit here.';
const keywordSentences = {
  additionalProperties: 'A pack has no such field.',
  required: 'This field is missing.',
  type: misfit,
  enum: misfit,
  const: misfit,
  pattern: misfit,
  format: misfit,
};
// A file without one of these is read, and the check says what to write.
const readWithout = new Set(['does', 'cannot']);

// How long a text or a list may be is left to the sentences below, which say it better.
function formProblems(pack) {
  const found = new Map();
  for (const error of schemaErrors('assistant-pack', pack)) {
    const problem = formProblem(error);
    if (problem) found.set(asLine(problem), problem);
  }
  return [...found.values()];
}

function formProblem({ instancePath, keyword, params, data }) {
  const parent = instancePath.split('/').slice(1).map(part => part.replaceAll('~1', '/').replaceAll('~0', '~'));
  const member = params.additionalProperty ?? params.missingProperty;
  const field = [...parent, member].filter(part => part !== undefined).join('.');
  // "or nothing" of a field that may be left out is no wish for nothing.
  if (keyword === 'type' && params.type === 'null') return undefined;
  if (keyword === 'required' && readWithout.has(field)) return undefined;
  if (['minimum', 'maximum'].includes(keyword)) return isOutside(field, data) ? { field, message: misfit } : undefined;
  const message = keywordSentences[keyword];
  return message && { field, message };
}

// No count is below 0, and money has its own bounds. Other limits of a number have a sentence.
function isOutside(field, number) {
  return number < 0 || /-usd$/.test(field);
}

function wordProblems(pack) {
  const found = [];
  const unless = (holds, field, message) => {
    if (!holds) found.push({ field, message });
  };
  unless(pack.schema === format, 'schema', `This Pinler reads packs of the format ${format}.`);
  unless(isName(pack.id), 'id', 'Name it with small letters, digits and hyphens, such as weekly-look.');
  unless(isLine(pack.name, nameLength), 'name', `Give it a name of up to ${nameLength} characters.`);
  for (const [field, missing] of [['does', 'Say what it does.'], ['cannot', 'Say what it cannot do.']]) {
    const text = pack[field] ?? '';
    const isEmpty = text.trim() === '';
    unless(!isEmpty, field, missing);
    unless(isEmpty || isLine(text, sentenceLength), field, `Say it in one sentence of up to ${sentenceLength} characters.`);
  }
  unless(pack.job.trim() !== '' && lengthOf(pack.job) <= jobLength, 'job', `Write the job in up to ${jobLength} characters.`);
  unless(pack.most['run-usd'] > 0, 'most.run-usd', 'Say how much one run may cost at most, more than 0.');
  for (const [name, question] of questionsOf(pack)) {
    const message = `Ask with one line of up to ${questionLength} characters, under a name of small letters.`;
    unless(isName(name) && isLine(question.words, questionLength), `ask-for.${name}`, message);
  }
  return found;
}

function abilityProblems(pack) {
  const found = [];
  const named = [...(pack.looks ?? []), ...(pack['does-with'] ?? [])];
  const listed = new Set(named);
  if (named.length < 1 || named.length > mostAbilities) {
    found.push({ field: 'looks', message: `Name 1 to ${mostAbilities} abilities under looks and does-with.` });
  }
  if (listed.size < named.length) found.push({ field: 'does-with', message: 'Name each ability once.' });
  for (const [name, { ability }] of questionsOf(pack)) {
    if (!listed.has(ability)) found.push({ field: `ask-for.${name}`, message: `${ability} stands neither in looks nor in does-with.` });
  }
  pack.plan.forEach((step, at) => {
    const unlisted = [step.do, step.opens].filter(ability => ability && !listed.has(ability));
    for (const ability of unlisted) {
      const message = `Step ${at + 1} names ${ability}, which stands neither in looks nor in does-with.`;
      found.push({ field: `plan.${at}`, message });
    }
  });
  return found;
}

function planProblems(pack) {
  const { plan } = pack;
  const found = [];
  if (plan.length === 0) found.push({ field: 'plan', message: 'A plan needs at least one step.' });
  if (plan.length > mostSteps) found.push({ field: 'plan', message: `A plan has up to ${mostSteps} steps. This one has ${plan.length}.` });
  plan.forEach((_step, at) => {
    for (const message of stepSentences(plan, at)) found.push({ field: `plan.${at}`, message });
  });
  if (!isLine(pack['done-when'], sentenceLength)) {
    const message = `The plan needs one sentence of up to ${sentenceLength} characters that says when it is done.`;
    found.push({ field: 'done-when', message });
  }
  return found;
}

function stepSentences(plan, at) {
  const step = plan[at];
  const number = at + 1;
  const found = [];
  if (!isName(step.id)) {
    found.push(`Step ${number} needs a short name of small letters, digits and hyphens, such as pages.`);
  } else if (numberOf(plan, step.id) < number) {
    found.push(`Step ${number} has the same short name as step ${numberOf(plan, step.id)}: ${step.id}.`);
  }
  if (!isLine(step.words, sentenceLength)) found.push(`Step ${number} needs one sentence of up to ${sentenceLength} characters.`);
  const work = workOf(step);
  if (!work) return [...found, `Step ${number} has to use one ability, or think, or wait for a person.`];
  return [...found, ...fromSentences(plan, at), ...workSentences(number, step, work)];
}

function fromSentences(plan, at) {
  const number = at + 1;
  const found = [];
  const named = new Set();
  for (const id of plan[at].from ?? []) {
    const source = numberOf(plan, id);
    if (named.has(id)) found.push(`Step ${number} names ${id} twice.`);
    else if (source === undefined) found.push(`Step ${number} needs what ${id} finds, and there is no such step.`);
    else if (source >= number) found.push(`Step ${number} needs what step ${source} finds, and that comes no earlier.`);
    else if (workOf(plan[source - 1]) === 'waits') {
      found.push(`Step ${number} needs what step ${source} finds, and step ${source} is for a person.`);
    }
    named.add(id);
  }
  return found;
}

function workSentences(number, step, work) {
  const uses = work === 'uses';
  const waits = work === 'waits';
  const found = [];
  if (!uses) {
    const settings = Object.keys(step.with ?? {}).length > 0 ? ['with'] : [];
    const set = [...settings, ...['at-most', 'most-usd', 'keep'].filter(name => isSet(step[name]))];
    found.push(...set.map(name => `Step ${number} uses no ability, so it has no ${name}.`));
  }
  if (waits && !isSet(step.opens)) found.push(`Step ${number} is for a person, so it has to name the ability whose page opens.`);
  if (!waits && isSet(step.opens)) found.push(`Step ${number} is not for a person, so it opens no page.`);
  if (!uses) return found;
  const times = step['at-most'] ?? 1;
  if (times < 1 || times > mostTimes) found.push(`Step ${number} can use its ability 1 to ${mostTimes} times.`);
  if (isSet(step.keep) && !step.from?.length) found.push(`Step ${number} keeps topics, so it has to name the steps they come from.`);
  return [...found, ...settingSentences(number, step.with ?? {})];
}

function settingSentences(number, settings) {
  const names = Object.keys(settings).sort();
  const found = names.length > mostSettings ? [`Step ${number} has more than ${mostSettings} settings.`] : [];
  for (const name of names) {
    const isMember = /^\w+$/.test(name) && name.length <= idLength;
    if (isMember && isSetting(settings[name])) continue;
    const shortened = [...name].slice(0, idLength).join('');
    found.push(`Step ${number} has a setting that is no text of up to ${sentenceLength} characters, no number, no yes or no, and no list of these: ${shortened}.`);
  }
  return found;
}

// A file is for everybody, so no address and nothing that looks like a key belongs into it.
function secretProblems(pack) {
  const texts = [
    ...['name', 'does', 'cannot', 'job', 'done-when'].map(field => [field, pack[field] ?? '']),
    ...questionsOf(pack).map(([name, question]) => [`ask-for.${name}`, question.words]),
    ...pack.plan.flatMap((step, at) => [step.words, ...settingTexts(step)].map(text => [`plan.${at}`, text])),
  ];
  return texts.flatMap(([field, text]) => {
    const found = [];
    if (text.split(/\s+/u).some(isAddress)) found.push({ field, message: 'A pack holds no address. Describe what to look for instead.' });
    if (text.split(/[^A-Za-z0-9_-]/).some(isKey)) found.push({ field, message: 'This looks like a key. A pack holds none.' });
    return found;
  });
}

function settingTexts(step) {
  const settings = step.with ?? {};
  return Object.keys(settings).sort().flatMap(name => textsIn(settings[name]));
}

function textsIn(value) {
  if (typeof value === 'string') return [value];
  return Array.isArray(value) ? value.flatMap(textsIn) : [];
}

function isAddress(word) {
  const lower = word.toLowerCase();
  const isMail = /^[^@]*[\p{L}\p{N}]@[\p{L}\p{N}]/u.test(lower);
  return isMail || lower.includes('://') || lower.includes('www.');
}

function isKey(word) {
  return word.length >= keyLength && /[0-9]/.test(word) && /[a-z]/.test(word) && /[A-Z]/.test(word);
}

function questionsOf(pack) {
  return Object.entries(pack['ask-for'] ?? {}).sort(([first], [second]) => (first < second ? -1 : 1));
}

/** What a step is, or nothing when it says none of the three or more than one. */
function workOf(step) {
  const said = [isSet(step.do) && 'uses', step.think && 'thinks', isSet(step['waits-for']) && 'waits'].filter(Boolean);
  return said.length === 1 ? said[0] : undefined;
}

function numberOf(plan, id) {
  const at = plan.findIndex(step => step.id === id);
  return at < 0 ? undefined : at + 1;
}

function isSetting(value) {
  if (!Array.isArray(value)) return isPlain(value);
  return value.length <= mostEntries && value.every(isPlain);
}

function isPlain(value) {
  if (typeof value === 'string') return isLine(value, sentenceLength);
  return typeof value === 'number' || typeof value === 'boolean';
}

function isSet(value) {
  return value !== undefined && value !== null;
}

function isName(text) {
  return /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(text) && text.length <= idLength;
}

function isLine(text, most) {
  return text.trim() !== '' && lengthOf(text) <= most && !/\p{Cc}/u.test(text);
}

function lengthOf(text) {
  return [...text].length;
}
