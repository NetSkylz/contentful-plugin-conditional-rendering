#!/usr/bin/env node
/**
 * Lance une migration contentful-migration, puis enregistre dans l'app « Editor (CF) »
 * les règles de rendu conditionnel déclarées par la migration (withConditionalRules).
 * Les règles ne sont écrites que si la migration a été confirmée et a réussi.
 *
 * Lit .env automatiquement. Token : CONTENTFUL_MANAGEMENT_TOKEN, CONTENTFUL_ACCESS_TOKEN
 * ou ~/.contentfulrc.json (contentful login). Espace / environnement : --space / --env,
 * sinon CONTENTFUL_SPACE_ID / CONTENTFUL_ENVIRONMENT_ID, sinon master pour l'environnement.
 *
 * Usage :
 *   npm run migrate -- [--space <id>] [--env master] migrations/0001-product-secondary-link.js [--yes]
 */
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { getManagementToken, loadDotEnv, parseArgs } from './lib/env.mjs';

const require = createRequire(import.meta.url);
const { runMigration } = require('contentful-migration');
const { applyConditionalRules } = require('../migrations/lib/conditional-rules.js');

loadDotEnv();
const { options, positional } = parseArgs();
const spaceId = options.space || process.env.CONTENTFUL_SPACE_ID;
const environmentId = options.env || process.env.CONTENTFUL_ENVIRONMENT_ID || 'master';
const yes = options.yes === true;
const filePath = positional[0];
if (!spaceId || !filePath) throw new Error('Usage: npm run migrate -- [--space <id>] [--env master] <file> [--yes]');

const accessToken = getManagementToken();
const absPath = resolve(filePath);
const rulesByContentType = require(absPath).conditionalRules;

console.log(`Migration ${filePath} on ${spaceId}/${environmentId}`);
const result = await runMigration({ filePath: absPath, spaceId, environmentId, accessToken, yes });
if (!result) {
  console.log('Migration not applied: conditional rules unchanged.');
  process.exit(0);
}

if (rulesByContentType && Object.keys(rulesByContentType).length) {
  await applyConditionalRules({ accessToken, spaceId, environmentId, rulesByContentType });
}
