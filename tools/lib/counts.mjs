export function countCatalog(catalog) {
  return {
    providers: catalog.providers.length,
    tools: catalog.tools.length,
    jobs: catalog.jobs.flatMap(file => file.data.jobs).length,
    destinations: catalog.destinations.length,
    recipes: catalog.recipes.length,
    skills: catalog.skills.length,
  };
}

/** The providers that find persons with their addresses and do not say where they have them from. */
export function withoutSource(catalog) {
  const jobs = new Map(catalog.jobs.flatMap(file => file.data.jobs).map(job => [job.id, job]));
  // A tool that lists the contacts of the customer's own account finds nobody new.
  const finds = tool => Boolean(jobs.get(tool.does)?.personal && tool.answer?.job?.email) && !/^(own|list)\./.test(tool.does);
  const finders = new Set(catalog.tools.filter(file => finds(file.data)).map(file => file.data.id.split('.')[0]));
  const told = new Set(catalog.providers.filter(file => file.data.people).map(file => file.data.id));
  return [...finders].filter(id => !told.has(id)).sort();
}
