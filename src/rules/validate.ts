import {
  AppInstallationParameters,
  ConditionNode,
  OPERATORS,
  Rule,
  RULES_FORMAT_VERSION,
  RulesByContentType,
  VALUELESS_OPERATORS,
} from './types';

const isPlainObject = (v: unknown): v is Record<string, any> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Valide une liste de règles. Si `fieldIds` est fourni, vérifie aussi que
 * les champs cités existent dans le content type.
 * Retourne la liste des erreurs (vide = valide).
 */
export const validateRules = (rules: unknown, fieldIds?: string[]): string[] => {
  const errors: string[] = [];
  if (!Array.isArray(rules)) return ['Les règles doivent être un tableau.'];
  const known = fieldIds ? new Set(fieldIds) : undefined;
  const seenIds = new Set<string>();

  const checkField = (field: unknown, where: string) => {
    if (typeof field !== 'string' || !field) errors.push(`${where} : identifiant de champ manquant.`);
    else if (known && !known.has(field)) errors.push(`${where} : le champ « ${field} » n'existe pas.`);
  };

  const checkNode = (node: unknown, where: string) => {
    if (!isPlainObject(node)) {
      errors.push(`${where} : condition invalide.`);
      return;
    }
    if ('combinator' in node) {
      if (node.combinator !== 'and' && node.combinator !== 'or')
        errors.push(`${where} : combinator doit valoir "and" ou "or".`);
      if (!Array.isArray(node.conditions)) errors.push(`${where} : conditions doit être un tableau.`);
      else node.conditions.forEach((c: unknown, i: number) => checkNode(c, `${where}.conditions[${i}]`));
      return;
    }
    checkField(node.field, where);
    if (!OPERATORS.includes(node.operator)) errors.push(`${where} : opérateur « ${node.operator} » inconnu.`);
    else if (!VALUELESS_OPERATORS.includes(node.operator) && node.value === undefined)
      errors.push(`${where} : l'opérateur « ${node.operator} » demande une valeur.`);
  };

  rules.forEach((rule: unknown, i) => {
    const where = `Règle ${i + 1}`;
    if (!isPlainObject(rule)) {
      errors.push(`${where} : doit être un objet.`);
      return;
    }
    if (typeof rule.id !== 'string' || !rule.id) errors.push(`${where} : id manquant.`);
    else if (seenIds.has(rule.id)) errors.push(`${where} : id « ${rule.id} » en double.`);
    else seenIds.add(rule.id);
    if (rule.effect !== 'show' && rule.effect !== 'hide') errors.push(`${where} : effect doit valoir "show" ou "hide".`);
    if (!Array.isArray(rule.targetFields) || rule.targetFields.length === 0)
      errors.push(`${where} : targetFields doit contenir au moins un champ.`);
    else rule.targetFields.forEach((f: unknown) => checkField(f, `${where} (cible)`));
    checkNode(rule.when, `${where} (when)`);
  });
  return errors;
};

/** Lit les paramètres d'installation en tolérant une app fraîchement installée. */
export const readParameters = (raw: unknown): AppInstallationParameters => {
  const rulesByContentType: RulesByContentType = {};
  if (isPlainObject(raw) && isPlainObject(raw.rulesByContentType)) {
    for (const [ct, rules] of Object.entries(raw.rulesByContentType)) {
      if (Array.isArray(rules)) rulesByContentType[ct] = rules as Rule[];
    }
  }
  return { version: RULES_FORMAT_VERSION, rulesByContentType };
};

export const describeCondition = (node: ConditionNode): string => {
  if ('combinator' in node) {
    const parts = node.conditions.map(describeCondition);
    return parts.length > 1 ? `(${parts.join(node.combinator === 'and' ? ' ET ' : ' OU ')})` : parts[0] ?? 'toujours';
  }
  const labels: Record<string, string> = {
    isFilled: 'est rempli',
    isEmpty: 'est vide',
    equals: 'vaut',
    notEquals: 'ne vaut pas',
    contains: 'contient',
    notContains: 'ne contient pas',
  };
  const value = node.value === undefined ? '' : ` « ${node.value} »`;
  return `${node.field} ${labels[node.operator] ?? node.operator}${value}`;
};
