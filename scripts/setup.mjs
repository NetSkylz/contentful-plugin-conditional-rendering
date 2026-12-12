#!/usr/bin/env node
/**
 * Crée (ou met à jour) la définition de l'app, l'installe sur un environnement,
 * et active son éditeur d'entrée sur les content types qui ont des règles.
 *
 * Lit .env automatiquement. Token : CONTENTFUL_MANAGEMENT_TOKEN, CONTENTFUL_ACCESS_TOKEN
 * ou ~/.contentfulrc.json (contentful login). Espace / environnement : --space / --env,
 * sinon CONTENTFUL_SPACE_ID / CONTENTFUL_ENVIRONMENT_ID, sinon master pour l'environnement.
 *
 * Usage :
 *   npm run setup -- [--space <id>] [--env master] [--rules rules.json [--replace]] [--name "Editor (CF)"] [--menu-name "Conditional rendering"] [--definition-only]
 *
 * --rules fusionne les règles du fichier par id avec celles déjà installées (après validation).
 * --replace remplace toutes les règles de l'environnement par celles du fichier.
 *
 * L'id de la définition créée est mémorisé dans .contentful-app.json.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { getManagementToken, loadDotEnv, parseArgs, readAppState, STATE_FILE } from './lib/env.mjs';

const require = createRequire(import.meta.url);
const { applyConditionalRules } = require('../migrations/lib/conditional-rules.js');

loadDotEnv();
const { options: args } = parseArgs();
const SPACE = args.space || process.env.CONTENTFUL_SPACE_ID;
const ENV = args.env || process.env.CONTENTFUL_ENVIRONMENT_ID || 'master';
// Nom de la définition : c'est aussi le nom de l'onglet dans l'éditeur d'entrée.
const APP_NAME = typeof args.name === 'string' ? args.name : 'Editor (CF)';
// Nom de l'entrée dans le menu « Apps » de Contentful.
const MENU_NAME = typeof args['menu-name'] === 'string' ? args['menu-name'] : 'Conditional rendering';
if (!SPACE) throw new Error('--space is required (or set CONTENTFUL_SPACE_ID in .env)');
if (args.replace && !args.rules) throw new Error('--replace requires --rules <file>');

const token = getManagementToken();

const api = async (method, path, body, headers = {}) => {
  const res = await fetch(`https://api.contentful.com${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/vnd.contentful.management.v1+json',
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const json = text ? JSON.parse(text) : {};
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${text}`);
  return json;
};

const state = readAppState();

const space = await api('GET', `/spaces/${SPACE}`);
const orgId = space.sys.organization.sys.id;

const locations = [
  { location: 'app-config' },
  { location: 'entry-editor' },
  // Entrée dans le menu « Apps » de Contentful.
  { location: 'page', navigationItem: { name: MENU_NAME, path: '/' } },
];
let definition;
if (state.appDefinitionId && state.organizationId === orgId) {
  definition = await api('GET', `/organizations/${orgId}/app_definitions/${state.appDefinitionId}`);
  console.log(`Existing app definition: ${definition.sys.id}`);
  const missing = locations.filter((l) => !definition.locations?.some((d) => d.location === l.location));
  if (missing.length) {
    const { sys, ...body } = definition;
    definition = await api('PUT', `/organizations/${orgId}/app_definitions/${sys.id}`, {
      ...body,
      locations: [...(body.locations ?? []), ...missing],
    });
    console.log(`Locations added: ${missing.map((l) => l.location).join(', ')}`);
  }
} else {
  if (state.appDefinitionId)
    console.log(`${STATE_FILE} belongs to organization ${state.organizationId}: creating a definition in ${orgId}.`);
  definition = await api('POST', `/organizations/${orgId}/app_definitions`, {
    name: APP_NAME,
    locations,
    // Placeholder le temps d'envoyer le bundle (npm run upload-ci).
    src: 'http://localhost:3000',
  });
  console.log(`App definition created: ${definition.sys.id}`);
}
writeFileSync(STATE_FILE, JSON.stringify({ organizationId: orgId, appDefinitionId: definition.sys.id }, null, 2) + '\n');

if (args['definition-only']) process.exit(0);

// Installation : les règles déjà installées sont conservées.
const envPath = `/spaces/${SPACE}/environments/${ENV}`;
let parameters = { version: 1, rulesByContentType: {} };
try {
  const existing = await api('GET', `${envPath}/app_installations/${definition.sys.id}`);
  parameters = existing.parameters ?? parameters;
} catch {}
if (args.rules && args.replace) parameters = { version: 1, rulesByContentType: {} };
await api('PUT', `${envPath}/app_installations/${definition.sys.id}`, { parameters });
console.log(`App installed on ${SPACE}/${ENV}`);

const appDefinitionId = definition.sys.id;
if (args.rules) {
  // Validation + fusion par id + activation de l'éditeur (même logique que npm run migrate).
  const file = JSON.parse(readFileSync(args.rules, 'utf8'));
  const rulesByContentType = file.rulesByContentType ?? file;
  await applyConditionalRules({ accessToken: token, spaceId: SPACE, environmentId: ENV, appDefinitionId, rulesByContentType });
}

// L'éditeur de l'app remplace l'éditeur standard : l'éditeur standard est désactivé,
// sinon les règles ne s'appliqueraient pas dans l'onglet « Editor ».
const installed = await api('GET', `${envPath}/app_installations/${appDefinitionId}`);
for (const ctId of Object.keys(installed.parameters?.rulesByContentType ?? {})) {
  const ei = await api('GET', `${envPath}/content_types/${ctId}/editor_interface`);
  const others = (ei.editors ?? []).filter(
    (e) =>
      !(e.widgetNamespace === 'app' && e.widgetId === appDefinitionId) &&
      !(e.widgetNamespace === 'editor-builtin' && e.widgetId === 'default-editor')
  );
  const editors = [
    { widgetNamespace: 'app', widgetId: appDefinitionId },
    ...others,
    { widgetNamespace: 'editor-builtin', widgetId: 'default-editor', disabled: true },
  ];
  await api('PUT', `${envPath}/content_types/${ctId}/editor_interface`, { controls: ei.controls, sidebar: ei.sidebar, editors }, {
    'X-Contentful-Version': String(ei.sys.version),
  });
  console.log(`App editor enabled on ${ctId}`);
}
