export function countCatalog(catalog) {
  return {
    providers: catalog.providers.length,
    tools: catalog.tools.length,
    jobs: catalog.jobs.flatMap(file => file.data.jobs).length,
    destinations: catalog.destinations.length,
    recipes: catalog.recipes.length,
    skills: catalog.skills.length,
    assistantPacks: catalog.assistantPacks.length,
  };
}
