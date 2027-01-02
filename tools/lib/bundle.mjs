// Puts a checked catalog into one object.
import { createHash } from 'node:crypto';
import { countCatalog } from './counts.mjs';

export const format = 1;

export function makeBundle(catalog, version) {
  const jobs = catalog.jobs.flatMap(file => file.data.jobs.map(job => ({ ...job, area: file.data.area })));
  const skillOf = new Map(catalog.recipeSkills.map(file => [file.path.split('/')[1], file.data]));
  const content = {
    format,
    counts: countCatalog(catalog),
    areas: sorted(catalog.jobs.map(({ data }) => ({ id: data.area, title: data.title, about: data.about }))),
    jobs: sorted(jobs),
    providers: sorted(catalog.providers.map(file => file.data)),
    tools: sorted(catalog.tools.map(file => file.data)),
    examples: Object.fromEntries(catalog.examples.map(file => [file.path, file.data])),
    destinations: sorted(catalog.destinations.map(file => file.data)),
    recipes: sorted(catalog.recipes.map(({ data }) => ({ ...data, skill: skillOf.get(data.id) }))),
    skills: sorted(catalog.skills.map(file => ({ id: file.path.split('/')[1], text: file.data }))),
    assistantPacks: sorted(catalog.assistantPacks.map(file => file.data)),
    packs: [],
  };
  const { format: kept, ...rest } = content;
  return { format: kept, version, hash: contentHash(content), ...rest };
}

function sorted(list) {
  return list.toSorted((first, second) => (first.id < second.id ? -1 : 1));
}

/** The same content gives the same hash, whatever the version and the order of the keys. */
export function contentHash(content) {
  return 'sha256:' + createHash('sha256').update(canonical(content)).digest('hex');
}

function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    const pairs = Object.keys(value).filter(key => value[key] !== undefined).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`);
    return `{${pairs.join(',')}}`;
  }
  return JSON.stringify(value);
}
