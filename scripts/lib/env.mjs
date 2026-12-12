/**
 * Configuration commune aux scripts Node (setup, migrate, upload).
 *
 * - Charge `.env` (s'il existe) sans écraser les variables déjà définies dans le shell.
 * - Token CMA : CONTENTFUL_MANAGEMENT_TOKEN, sinon CONTENTFUL_ACCESS_TOKEN,
 *   sinon celui de ~/.contentfulrc.json (`contentful login`).
 * - Ids de l'app : variables d'environnement, sinon .contentful-app.json.
 */
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const loadDotEnv = (file = '.env') => {
  if (existsSync(file)) process.loadEnvFile(file);
};

export const getManagementToken = () => {
  const fromEnv = process.env.CONTENTFUL_MANAGEMENT_TOKEN || process.env.CONTENTFUL_ACCESS_TOKEN;
  if (fromEnv) return fromEnv;
  const rc = join(homedir(), '.contentfulrc.json');
  const fromRc = existsSync(rc) ? JSON.parse(readFileSync(rc, 'utf8')).managementToken : undefined;
  if (!fromRc)
    throw new Error(
      'No CMA token: set CONTENTFUL_ACCESS_TOKEN in .env (or CONTENTFUL_MANAGEMENT_TOKEN), or run `contentful login`.'
    );
  return fromRc;
};

export const STATE_FILE = '.contentful-app.json';

/** Ids de l'app : CONTENTFUL_ORG_ID / CONTENTFUL_APP_DEF_ID (.env) en priorité, sinon .contentful-app.json (local, non versionné). */
export const readAppState = () => {
  const file = existsSync(STATE_FILE) ? JSON.parse(readFileSync(STATE_FILE, 'utf8')) : {};
  return {
    organizationId: process.env.CONTENTFUL_ORG_ID || file.organizationId,
    appDefinitionId: process.env.CONTENTFUL_APP_DEF_ID || file.appDefinitionId,
  };
};

/** Options sans valeur : `--yes fichier.js` ne doit pas lire `fichier.js` comme valeur de `--yes`. */
const BOOLEAN_FLAGS = ['yes', 'replace', 'definition-only'];

/** Petit parseur d'arguments : `--name value` ou `--flag` (sans valeur → true). Le reste est positionnel. */
export const parseArgs = (argv = process.argv.slice(2)) => {
  const options = {};
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) {
      positional.push(arg);
      continue;
    }
    const next = argv[i + 1];
    if (BOOLEAN_FLAGS.includes(arg.slice(2))) {
      options[arg.slice(2)] = true;
      if (next === 'true') i++; // ancienne forme `--definition-only true`
    } else if (next === undefined || next.startsWith('--')) options[arg.slice(2)] = true;
    else {
      options[arg.slice(2)] = next;
      i++;
    }
  }
  return { options, positional };
};
