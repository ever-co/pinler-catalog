// Reads a catalog folder into memory. Every file keeps its path, so a problem can name it.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseDocument } from 'yaml';
import { largestPack } from './assistantPacks.mjs';

// Both readers of the catalog refuse larger files.
const largest = 256 * 1024;

/** Gives { jobs, providers, tools, examples, destinations, recipes, skills, assistantPacks, problems }, each a list of { path, data }. */
export function loadCatalog(root) {
  const problems = [];
  const readYaml = path => readFile(root, path, problems, parseYaml);
  const readJson = path => readFile(root, path, problems, JSON.parse);
  const readPack = id => readFile(root, `assistant-packs/${id}/pack.yaml`, problems, parseYaml, largestPack);
  const recipes = folders(root, 'recipes');
  return {
    jobs: files(root, 'jobs', '.yaml').map(readYaml).filter(Boolean),
    providers: folders(root, 'providers').map(id => readYaml(`providers/${id}/provider.yaml`)).filter(Boolean),
    tools: folders(root, 'providers').flatMap(id => files(root, `providers/${id}/tools`, '.yaml')).map(readYaml).filter(Boolean),
    examples: folders(root, 'examples').flatMap(id => files(root, `examples/${id}`, '.json')).map(readJson).filter(Boolean),
    destinations: folders(root, 'destinations').flatMap(group => files(root, `destinations/${group}`, '.json')).map(readJson).filter(Boolean),
    recipes: recipes.map(id => readYaml(`recipes/${id}/recipe.yaml`)).filter(Boolean),
    recipeSkills: recipes.map(id => readText(root, `recipes/${id}/SKILL.md`, problems)).filter(Boolean),
    assistantPacks: folders(root, 'assistant-packs').map(readPack).filter(Boolean),
    skills: folders(root, 'skills').map(id => readText(root, `skills/${id}/SKILL.md`, problems)).filter(Boolean),
    problems,
  };
}

export function parseYaml(text) {
  const document = parseDocument(text, { version: '1.2', schema: 'core', uniqueKeys: true });
  if (document.errors.length > 0) throw document.errors[0];
  return document.toJS({ maxAliasCount: 200 });
}

function readFile(root, path, problems, parse, most = largest) {
  if (!existsSync(join(root, path))) {
    problems.push({ path, message: 'the file is missing' });
    return undefined;
  }
  const text = readFileSync(join(root, path), 'utf8');
  if (Buffer.byteLength(text) > most) {
    problems.push({ path, message: `the file is larger than ${most / 1024} KB, split it` });
    return undefined;
  }
  try {
    return { path, text, data: parse(text) };
  } catch (error) {
    problems.push({ path, message: `cannot be read: ${error.message.split('\n')[0]}` });
    return undefined;
  }
}

function readText(root, path, problems) {
  return readFile(root, path, problems, text => text);
}

function folders(root, folder) {
  return entries(root, folder).filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
}

function files(root, folder, ending) {
  return entries(root, folder)
    .filter(entry => entry.isFile() && entry.name.endsWith(ending))
    .map(entry => `${folder}/${entry.name}`)
    .sort();
}

function entries(root, folder) {
  const path = join(root, folder);
  return existsSync(path) ? readdirSync(path, { withFileTypes: true }) : [];
}
