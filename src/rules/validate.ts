import {
  AppInstallationParameters,
  ConditionNode,
  OPERATORS,
  Rule,
  RULES_FORMAT_VERSION,
  RulesByContentType,
  VALUELESS_OPERATORS,
} from './types';
import { MessageKey, t } from '../i18n';

const isPlainObject = (v: unknown): v is Record<string, any> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Valide une liste de règles. Si `fieldIds` est fourni, vérifie aussi que
 * les champs cités existent dans le content type.
 * Retourne la liste des erreurs (vide = valide).
 */
export const validateRules = (rules: unknown, fieldIds?: string[]): string[] => {
  const errors: string[] = [];
  if (!Array.isArray(rules)) return [t('validation.notArray')];
  const known = fieldIds ? new Set(fieldIds) : undefined;
  const seenIds = new Set<string>();

  const checkField = (field: unknown, where: string) => {
    if (typeof field !== 'string' || !field) errors.push(t('validation.missingField', { where }));
    else if (known && !known.has(field)) errors.push(t('validation.unknownField', { where, field }));
  };

  const checkNode = (node: unknown, where: string) => {
    if (!isPlainObject(node)) {
      errors.push(t('validation.invalidCondition', { where }));
      return;
    }
    if ('combinator' in node) {
      if (node.combinator !== 'and' && node.combinator !== 'or')
        errors.push(t('validation.badCombinator', { where }));
      if (!Array.isArray(node.conditions)) errors.push(t('validation.conditionsNotArray', { where }));
      else node.conditions.forEach((c: unknown, i: number) => checkNode(c, `${where}.conditions[${i}]`));
      return;
    }
    checkField(node.field, where);
    if (!OPERATORS.includes(node.operator)) errors.push(t('validation.unknownOperator', { where, operator: String(node.operator) }));
    else if (!VALUELESS_OPERATORS.includes(node.operator) && node.value === undefined)
      errors.push(t('validation.operatorNeedsValue', { where, operator: String(node.operator) }));
  };

  rules.forEach((rule: unknown, i) => {
    const where = t('validation.rule', { n: i + 1 });
    if (!isPlainObject(rule)) {
      errors.push(t('validation.notObject', { where }));
      return;
    }
    if (typeof rule.id !== 'string' || !rule.id) errors.push(t('validation.missingId', { where }));
    else if (seenIds.has(rule.id)) errors.push(t('validation.duplicateId', { where, id: rule.id }));
    else seenIds.add(rule.id);
    if (rule.effect !== 'show' && rule.effect !== 'hide') errors.push(t('validation.badEffect', { where }));
    if (!Array.isArray(rule.targetFields) || rule.targetFields.length === 0)
      errors.push(t('validation.noTargets', { where }));
    else rule.targetFields.forEach((f: unknown) => checkField(f, t('validation.target', { where })));
    if (rule.enabled !== undefined && typeof rule.enabled !== 'boolean')
      errors.push(t('validation.badEnabled', { where }));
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
    return parts.length > 1 ? `(${parts.join(node.combinator === 'and' ? t('summary.and') : t('summary.or'))})` : parts[0] ?? t('summary.always');
  }
  const label = OPERATORS.includes(node.operator) ? t(`operator.${node.operator}` as MessageKey) : node.operator;
  const value = node.value === undefined ? '' : ` “${node.value}”`;
  return `${node.field} ${label}${value}`;
};
