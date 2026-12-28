// What a destination file must follow beyond its schema.
const fields = [
  'name', 'summary', 'description', 'url', 'websiteUrl', 'repositoryUrl', 'fullName', 'owner', 'repo', 'license', 'slug', 'category',
];
const identity = ['fullName', 'owner', 'repo', 'websiteUrl', 'repositoryUrl'];
const placeholder = /\{\{\s*([A-Za-z]+)(\|json|\|url)?\s*\}\}/g;
const urlPlaceholder = /\{\{\s*([A-Za-z]+)\|url\s*\}\}/g;

export function destinationProblems(file, all) {
  const { data } = file;
  return [
    ...placeProblems(file),
    ...templateProblems(data),
    ...(data.search ? searchProblems(data) : []),
    ...repositoryProblems(data),
    ...requirementProblems(data, all),
    ...siteProblems(data, all),
  ];
}

const folders = { 'curated-list': 'curated-lists', registry: 'registries', directory: 'directories', 'launch-platform': 'launch-platforms' };

function placeProblems({ path, data }) {
  const name = data.id.slice(data.id.indexOf(':') + 1).replaceAll('/', '--');
  const place = `destinations/${folders[data.kind]}/${name}.json`;
  return path === place ? [] : [`the id "${data.id}" belongs in ${place}`];
}

function templateProblems(data) {
  const templates = {
    'target.path': data.target?.path,
    'target.content': data.target?.content,
    'entry.template': data.entry?.template,
    'pullRequest.title': data.pullRequest?.title,
    'pullRequest.body': data.pullRequest?.body,
    'issue.title': data.issue?.title,
    'issue.body': data.issue?.body,
    'search.match': data.search?.match,
  };
  const problems = Object.entries(templates)
    .filter(([, text]) => text !== undefined && hasUnknownField(text, placeholder))
    .map(([place]) => `${place} may use only the profile fields ${fields.join(', ')}`);
  if (/^[-*+]\s/.test(data.entry?.template ?? '')) problems.push('entry.template leaves out the list bullet');
  return problems;
}

function hasUnknownField(text, form) {
  const rest = text.replace(form, (_match, field) => (fields.includes(field) ? '' : '{{'));
  return rest.includes('{{') || rest.includes('}}');
}

// Profile values enter a search address only encoded and after its host, so a name cannot change where it points.
function searchProblems(data) {
  const { url, match } = data.search;
  const problems = [];
  const first = url.replace(urlPlaceholder, 'x');
  if (first === url || hasUnknownField(url, urlPlaceholder)) {
    problems.push('search.url places profile fields as {{field|url}}');
  } else if (new URL(first).origin !== new URL(url.replace(urlPlaceholder, 'y')).origin) {
    problems.push('search.url may not place a field in its host');
  } else if (!onOwnSite(first, data.url)) {
    problems.push("search.url is on the destination's own site");
  }
  if (match !== undefined) {
    const used = [...match.matchAll(placeholder)];
    const named = used.length > 0 && used.every(([, field, filter]) => filter === undefined && identity.includes(field));
    if (!named) problems.push(`search.match uses only ${identity.join(', ')}`);
  }
  return problems;
}

function onOwnSite(address, site) {
  const host = new URL(address).hostname.replace(/^www\./, '');
  const own = new URL(site).hostname.replace(/^www\./, '');
  return host === own || host.endsWith(`.${own}`);
}

function repositoryProblems(data) {
  const id = /^github:([^/]+\/[^/]+)$/.exec(data.id)?.[1];
  const repository = data.target?.repository ?? data.issue?.repository;
  if (id && repository && id !== repository.toLowerCase()) return ['the id names another repository than target or issue'];
  return [];
}

function requirementProblems(data, all) {
  const known = new Set(all.map(file => file.data.id));
  return (data.requires ?? [])
    .filter(({ destination }) => !known.has(destination))
    .map(({ destination }) => `requires "${destination}", which is not in the catalog`);
}

// A directory or launch site has one playbook, so one product is never sent twice to the same site.
const sites = new Set(['directory', 'launch-platform']);

function siteProblems(data, all) {
  if (!sites.has(data.kind)) return [];
  const host = siteOf(data.url);
  return all
    .filter(({ data: other }) => other.id !== data.id && sites.has(other.kind) && siteOf(other.url) === host)
    .map(({ data: other }) => `has the same site ${host} as "${other.id}"; keep one playbook`);
}

function siteOf(address) {
  return new URL(address).hostname.replace(/^www\./, '');
}
