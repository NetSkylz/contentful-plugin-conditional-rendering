/**
 * Helper pour déclarer des règles de rendu conditionnel (app « Editor (CF) »)
 * depuis une migration contentful-migration.
 *
 * Pourquoi un helper à part ? contentful-migration exécute la fonction de migration
 * pour *construire le plan*, avant la confirmation et avant de créer les champs.
 * Un appel à l'API fait dans le corps de la migration écrirait donc la règle même
 * si la migration est refusée ou échoue. Les règles sont donc déclarées à côté de
 * la migration, puis appliquées par `npm run migrate` une fois la migration réussie.
 *
 * Usage dans une migration :
 *
 *   const { withConditionalRules } = require('./lib/conditional-rules');
 *   module.exports = withConditionalRules(
 *     function (migration) { ... },
 *     { product: [{ id: 'x', targetFields: ['b'], effect: 'show', when: { field: 'a', operator: 'isFilled' } }] }
 *   );
 *
 * Pour désactiver une règle sans la supprimer : `enabled: false` (la réactiver : `enabled: true`).
 * Pour supprimer une règle : `deleteRule('<id>')` (équivaut à `{ id: '<id>', delete: true }`).
 */
const { readFileSync, existsSync } = require('node:fs');
const { join } = require('node:path');

const OPERATORS = ['isFilled', 'isEmpty', 'equals', 'notEquals', 'contains', 'notContains'];
const VALUELESS = ['isFilled', 'isEmpty'];

/** Attache des règles à une fonction de migration (lues ensuite par scripts/migrate.mjs). */
const withConditionalRules = (migrationFn, rulesByContentType) => {
  migrationFn.conditionalRules = rulesByContentType;
  return migrationFn;
};

/** Raccourci : « targetFields visibles seulement si `field` est rempli ». */
const showWhenFilled = (id, targetFields, field, extra = {}) => ({
  id,
  targetFields: [].concat(targetFields),
  effect: 'show',
  when: { field, operator: 'isFilled' },
  ...extra,
});

/** Marqueur de suppression : la règle `id` est retirée de l'installation. */
const deleteRule = (id) => ({ id, delete: true });

const isDeletion = (r) => !!r && typeof r === 'object' && r.delete === true;

/** Mêmes vérifications que src/rules/validate.ts, en JS pour le runner Node. */
const validateRules = (rules, fieldIds) => {
  const errors = [];
  const known = new Set(fieldIds);
  const checkField = (f, where) => {
    if (typeof f !== 'string' || !f) errors.push(`${where}: missing field id.`);
    else if (!known.has(f)) errors.push(`${where}: field "${f}" does not exist.`);
  };
  const checkNode = (node, where) => {
    if (!node || typeof node !== 'object') return errors.push(`${where}: invalid condition.`);
    if ('combinator' in node) {
      if (!['and', 'or'].includes(node.combinator)) errors.push(`${where}: combinator must be "and" or "or".`);
      if (!Array.isArray(node.conditions)) return errors.push(`${where}: conditions must be an array.`);
      return node.conditions.forEach((c, i) => checkNode(c, `${where}.conditions[${i}]`));
    }
    checkField(node.field, where);
    if (!OPERATORS.includes(node.operator)) errors.push(`${where}: unknown operator "${node.operator}".`);
    else if (!VALUELESS.includes(node.operator) && node.value === undefined)
      errors.push(`${where}: operator "${node.operator}" needs a value.`);
  };
  const ids = new Set();
  rules.forEach((r, i) => {
    const where = `Rule ${r.id ?? i + 1}`;
    if (!r.id) errors.push(`${where}: missing id.`);
    else if (ids.has(r.id)) errors.push(`${where}: duplicate id.`);
    else ids.add(r.id);
    if (isDeletion(r)) return; // une suppression n'a besoin que de l'id
    if (!['show', 'hide'].includes(r.effect)) errors.push(`${where}: effect must be "show" or "hide".`);
    if (!Array.isArray(r.targetFields) || !r.targetFields.length) errors.push(`${where}: targetFields is empty.`);
    else r.targetFields.forEach((f) => checkField(f, `${where} (target)`));
    if (r.enabled !== undefined && typeof r.enabled !== 'boolean')
      errors.push(`${where}: enabled must be true or false.`);
    checkNode(r.when, `${where} (when)`);
  });
  return errors;
};

/** Ajoute ou remplace (par id) des règles dans une liste existante ; `delete: true` retire la règle. */
const upsertRules = (existing, incoming) => {
  const byId = new Map(existing.map((r) => [r.id, r]));
  for (const r of incoming) {
    if (isDeletion(r)) byId.delete(r.id);
    else byId.set(r.id, r);
  }
  return [...byId.values()];
};

/**
 * Applique les règles sur l'installation de l'app :
 *  - vérifie que les champs cités existent dans le content type (après migration) ;
 *  - fusionne par id avec les règles déjà en place (les autres sont conservées),
 *    ou remplace toutes les règles des content types cités si `replace: true` ;
 *  - active l'éditeur de l'app sur le content type s'il ne l'est pas encore.
 */
const applyConditionalRules = async ({
  accessToken,
  spaceId,
  environmentId = 'master',
  appDefinitionId,
  rulesByContentType,
  host = 'api.contentful.com',
  replace = false,
  log = console.log,
}) => {
  appDefinitionId ??= readAppDefinitionId();
  const env = `/spaces/${spaceId}/environments/${environmentId}`;
  const api = async (method, path, body, headers = {}) => {
    const res = await fetch(`https://${host}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/vnd.contentful.management.v1+json',
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${text}`);
    return text ? JSON.parse(text) : {};
  };

  // 1. Validation contre les champs réels.
  for (const [ctId, rules] of Object.entries(rulesByContentType)) {
    const ct = await api('GET', `${env}/content_types/${ctId}`);
    const errors = validateRules(rules, ct.fields.filter((f) => !f.deleted).map((f) => f.id));
    if (errors.length) throw new Error(`Invalid rules for ${ctId}:\n- ${errors.join('\n- ')}`);
  }

  // 2. Fusion dans les paramètres d'installation.
  const installation = await api('GET', `${env}/app_installations/${appDefinitionId}`);
  const parameters = {
    version: 1,
    ...installation.parameters,
    rulesByContentType: { ...(installation.parameters?.rulesByContentType ?? {}) },
  };
  for (const [ctId, rules] of Object.entries(rulesByContentType)) {
    parameters.rulesByContentType[ctId] = upsertRules(replace ? [] : parameters.rulesByContentType[ctId] ?? [], rules);
    const saved = rules.filter((r) => !isDeletion(r)).map((r) => r.id);
    const deleted = rules.filter(isDeletion).map((r) => r.id);
    if (saved.length) log(`Rules ${saved.join(', ')} saved on ${ctId}`);
    if (deleted.length) log(`Rules ${deleted.join(', ')} deleted from ${ctId}`);
    if (!parameters.rulesByContentType[ctId].length) delete parameters.rulesByContentType[ctId];
  }
  await api('PUT', `${env}/app_installations/${appDefinitionId}`, { parameters });

  // 3. L'éditeur de l'app doit être l'éditeur du content type (même logique que scripts/setup.mjs).
  for (const ctId of Object.keys(parameters.rulesByContentType).filter((id) => id in rulesByContentType)) {
    const ei = await api('GET', `${env}/content_types/${ctId}/editor_interface`);
    const editorsBefore = ei.editors ?? [];
    const isFirst = editorsBefore[0]?.widgetNamespace === 'app' && editorsBefore[0]?.widgetId === appDefinitionId;
    const builtin = editorsBefore.find((e) => e.widgetNamespace === 'editor-builtin' && e.widgetId === 'default-editor');
    if (isFirst && (!builtin || builtin.disabled)) continue;
    const others = editorsBefore.filter(
      (e) =>
        !(e.widgetNamespace === 'app' && e.widgetId === appDefinitionId) &&
        !(e.widgetNamespace === 'editor-builtin' && e.widgetId === 'default-editor')
    );
    const editors = [
      { widgetNamespace: 'app', widgetId: appDefinitionId },
      ...others,
      { widgetNamespace: 'editor-builtin', widgetId: 'default-editor', disabled: true },
    ];
    await api('PUT', `${env}/content_types/${ctId}/editor_interface`, { controls: ei.controls, sidebar: ei.sidebar, editors }, {
      'X-Contentful-Version': String(ei.sys.version),
    });
    log(`App editor enabled on ${ctId}`);
  }
};

const readAppDefinitionId = () => {
  if (process.env.CONTENTFUL_APP_DEF_ID) return process.env.CONTENTFUL_APP_DEF_ID;
  const file = join(__dirname, '..', '..', '.contentful-app.json');
  if (!existsSync(file)) throw new Error('.contentful-app.json not found: run `npm run setup` first (or set CONTENTFUL_APP_DEF_ID).');
  return JSON.parse(readFileSync(file, 'utf8')).appDefinitionId;
};

module.exports = { withConditionalRules, showWhenFilled, deleteRule, applyConditionalRules, validateRules, upsertRules };
