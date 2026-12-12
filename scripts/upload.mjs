#!/usr/bin/env node
/**
 * Envoie ./build sur l'hébergement Contentful et active le bundle (non interactif).
 *
 * Lit .env automatiquement. Variables :
 *   CONTENTFUL_ACCESS_TOKEN (ou CONTENTFUL_MANAGEMENT_TOKEN, ou `contentful login`)
 *   CONTENTFUL_ORG_ID, CONTENTFUL_APP_DEF_ID (par défaut : valeurs de .contentful-app.json)
 *
 * Usage : npm run upload-ci [-- --comment "texte"]
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { getManagementToken, loadDotEnv, parseArgs, readAppState } from './lib/env.mjs';

loadDotEnv();
const { options } = parseArgs();
const state = readAppState();
const organizationId = process.env.CONTENTFUL_ORG_ID || state.organizationId;
const definitionId = process.env.CONTENTFUL_APP_DEF_ID || state.appDefinitionId;
if (!organizationId || !definitionId)
  throw new Error('Unknown app definition: run `npm run setup` first, or set CONTENTFUL_ORG_ID and CONTENTFUL_APP_DEF_ID.');
if (!existsSync('build/index.html')) throw new Error('No build found: run `npm run build` first.');

const args = [
  'upload', '--ci', '--bundle-dir', './build',
  '--organization-id', organizationId,
  '--definition-id', definitionId,
  '--token', getManagementToken(),
];
if (typeof options.comment === 'string') args.push('--comment', options.comment);

const { status } = spawnSync('contentful-app-scripts', args, { stdio: 'inherit', shell: process.platform === 'win32' });
process.exit(status ?? 1);
