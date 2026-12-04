#!/usr/bin/env node
/**
 * Crée (ou met à jour) la définition de l'app, l'installe sur un environnement,
 * et active son éditeur d'entrée sur les content types qui ont des règles.
 *
 * Token : CONTENTFUL_MANAGEMENT_TOKEN, sinon celui de ~/.contentfulrc.json (contentful login).
 *
 * Usage :
 *   node scripts/setup.mjs --space kvo6s4nz2k2l --env master [--rules rules.json]
 *
 * L'id de la définition créée est mémorisé dans .contentful-app.json.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, cur, i, arr) => (cur.startsWith('--') ? [...acc, [cur.slice(2), arr[i + 1]]] : acc), [])
);
const SPACE = args.space;
const ENV = args.env ?? 'master';
const APP_NAME = args.name ?? 'Conditional Fields';
if (!SPACE) throw new Error('--space requis');

const token =
  process.env.CONTENTFUL_MANAGEMENT_TOKEN ??
  (() => {
    const rc = join(homedir(), '.contentfulrc.json');
    if (!existsSync(rc)) throw new Error('Aucun token : lance `contentful login` ou définis CONTENTFUL_MANAGEMENT_TOKEN.');
    return JSON.parse(readFileSync(rc, 'utf8')).managementToken;
  })();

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

const STATE_FILE = '.contentful-app.json';
const state = existsSync(STATE_FILE) ? JSON.parse(readFileSync(STATE_FILE, 'utf8')) : {};

const space = await api('GET', `/spaces/${SPACE}`);
const orgId = space.sys.organization.sys.id;

const locations = [{ location: 'app-config' }, { location: 'entry-editor' }];
let definition;
if (state.appDefinitionId) {
  definition = await api('GET', `/organizations/${orgId}/app_definitions/${state.appDefinitionId}`);
  console.log(`Définition existante : ${definition.sys.id}`);
} else {
  definition = await api('POST', `/organizations/${orgId}/app_definitions`, {
    name: APP_NAME,
    locations,
    // Placeholder le temps d'envoyer le bundle (npm run upload-ci).
    src: 'http://localhost:3000',
  });
  console.log(`Définition créée : ${definition.sys.id}`);
}
writeFileSync(STATE_FILE, JSON.stringify({ organizationId: orgId, appDefinitionId: definition.sys.id }, null, 2) + '\n');

if (args['definition-only']) process.exit(0);

// Installation (ou mise à jour des paramètres).
const envPath = `/spaces/${SPACE}/environments/${ENV}`;
let parameters = { version: 1, rulesByContentType: {} };
try {
  const existing = await api('GET', `${envPath}/app_installations/${definition.sys.id}`);
  parameters = existing.parameters ?? parameters;
} catch {}
if (args.rules) parameters = JSON.parse(readFileSync(args.rules, 'utf8'));
await api('PUT', `${envPath}/app_installations/${definition.sys.id}`, { parameters });
console.log(`App installée sur ${SPACE}/${ENV}`);

// L'éditeur de l'app remplace l'éditeur standard : l'éditeur standard est désactivé,
// sinon les règles ne s'appliqueraient pas dans l'onglet « Editor ».
for (const ctId of Object.keys(parameters.rulesByContentType ?? {})) {
  const ei = await api('GET', `${envPath}/content_types/${ctId}/editor_interface`);
  const others = (ei.editors ?? []).filter(
    (e) =>
      !(e.widgetNamespace === 'app' && e.widgetId === definition.sys.id) &&
      !(e.widgetNamespace === 'editor-builtin' && e.widgetId === 'default-editor')
  );
  const editors = [
    { widgetNamespace: 'app', widgetId: definition.sys.id },
    ...others,
    { widgetNamespace: 'editor-builtin', widgetId: 'default-editor', disabled: true },
  ];
  await api('PUT', `${envPath}/content_types/${ctId}/editor_interface`, { controls: ei.controls, sidebar: ei.sidebar, editors }, {
    'X-Contentful-Version': String(ei.sys.version),
  });
  console.log(`Éditeur activé sur ${ctId}`);
}
