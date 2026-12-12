import { Condition, ConditionNode, isGroup, isRuleEnabled, Operator, Rule } from './types';

/** Lit la valeur d'un champ. `locale` absent = locale par défaut. */
export type ValueGetter = (fieldId: string, locale?: string) => unknown;

/** Vrai si un nœud Rich Text ne contient aucun texte ni élément embarqué. */
const isRichTextEmpty = (node: any): boolean => {
  if (!node || typeof node !== 'object') return true;
  if (node.nodeType === 'text') return !String(node.value ?? '').trim();
  if (typeof node.nodeType === 'string' && node.nodeType.startsWith('embedded-')) return false;
  if (node.nodeType === 'hr') return false;
  const children = Array.isArray(node.content) ? node.content : [];
  return children.every(isRichTextEmpty);
};

/** Définit ce qu'est un champ « vide » pour tous les types Contentful. */
export const isEmptyValue = (value: unknown): boolean => {
  if (value === undefined || value === null) return true;
  if (typeof value === 'string') return value.trim() === '';
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if (obj.nodeType === 'document') return isRichTextEmpty(obj);
    return Object.keys(obj).length === 0;
  }
  return false; // nombres (0 compris) et booléens (false compris) sont des valeurs
};

const normalize = (v: unknown): unknown => (typeof v === 'string' ? v.trim().toLowerCase() : v);

const looselyEquals = (a: unknown, b: unknown): boolean => {
  if (typeof a === 'object' && a !== null) {
    // Lien vers une entrée / un asset : on compare l'id.
    const id = (a as any)?.sys?.id;
    if (id !== undefined) return id === b;
    return false;
  }
  if (typeof a === 'number' && typeof b === 'string') return a === Number(b);
  if (typeof a === 'boolean' && typeof b === 'string') return String(a) === b.toLowerCase();
  return normalize(a) === normalize(b);
};

const containsValue = (haystack: unknown, needle: unknown): boolean => {
  if (Array.isArray(haystack)) return haystack.some((item) => looselyEquals(item, needle));
  if (typeof haystack === 'string' && needle !== undefined && needle !== null) {
    return haystack.toLowerCase().includes(String(needle).toLowerCase());
  }
  return false;
};

export const evaluateCondition = (condition: Condition, getValue: ValueGetter): boolean => {
  const value = getValue(condition.field, condition.locale);
  switch (condition.operator) {
    case 'isFilled':
      return !isEmptyValue(value);
    case 'isEmpty':
      return isEmptyValue(value);
    case 'equals':
      return looselyEquals(value, condition.value);
    case 'notEquals':
      return !looselyEquals(value, condition.value);
    case 'contains':
      return containsValue(value, condition.value);
    case 'notContains':
      return !containsValue(value, condition.value);
    default:
      return false;
  }
};

export const evaluate = (node: ConditionNode, getValue: ValueGetter): boolean => {
  if (isGroup(node)) {
    if (node.conditions.length === 0) return true;
    return node.combinator === 'or'
      ? node.conditions.some((child) => evaluate(child, getValue))
      : node.conditions.every((child) => evaluate(child, getValue));
  }
  return evaluateCondition(node, getValue);
};

/** Règles prises en compte par le moteur (les règles désactivées sont ignorées). */
export const activeRules = (rules: Rule[]): Rule[] => rules.filter(isRuleEnabled);

/** Vrai si la règle masque actuellement ses champs cibles. */
export const ruleHides = (rule: Rule, getValue: ValueGetter): boolean => {
  const matches = evaluate(rule.when, getValue);
  return rule.effect === 'show' ? !matches : matches;
};

/** Pour chaque champ masqué, les règles actives responsables (dans l'ordre de définition). */
export const computeHidingRules = (rules: Rule[], getValue: ValueGetter): Map<string, Rule[]> => {
  const byField = new Map<string, Rule[]>();
  for (const rule of activeRules(rules)) {
    if (!ruleHides(rule, getValue)) continue;
    for (const f of rule.targetFields) {
      const list = byField.get(f) ?? [];
      if (!list.includes(rule)) list.push(rule);
      byField.set(f, list);
    }
  }
  return byField;
};

/** Retourne l'ensemble des champs à masquer. Un champ est masqué si au moins une règle le masque. */
export const computeHiddenFields = (rules: Rule[], getValue: ValueGetter): Set<string> =>
  new Set(computeHidingRules(rules, getValue).keys());

const NEGATED_OPERATOR: Record<Operator, Operator> = {
  isFilled: 'isEmpty',
  isEmpty: 'isFilled',
  equals: 'notEquals',
  notEquals: 'equals',
  contains: 'notContains',
  notContains: 'contains',
};

/** Négation logique d'une condition (lois de De Morgan pour les groupes). */
export const negateCondition = (node: ConditionNode): ConditionNode =>
  isGroup(node)
    ? { combinator: node.combinator === 'and' ? 'or' : 'and', conditions: node.conditions.map(negateCondition) }
    : { ...node, operator: NEGATED_OPERATOR[node.operator] ?? node.operator };

/** Condition qui explique pourquoi la règle masque ses champs : `when` pour « hide », sa négation pour « show ». */
export const hidingReason = (rule: Rule): ConditionNode =>
  rule.effect === 'show' ? negateCondition(rule.when) : rule.when;

/** Champs dont la valeur doit être vidée quand ils sont masqués. */
export const fieldsToClearWhenHidden = (rules: Rule[]): Set<string> =>
  new Set(activeRules(rules).filter((r) => r.clearWhenHidden).flatMap((r) => r.targetFields));

/** Liste (sans doublons) de tous les champs lus par les conditions. */
export const collectWatchedFields = (rules: Rule[]): string[] => {
  const ids = new Set<string>();
  const walk = (node: ConditionNode) => {
    if (isGroup(node)) node.conditions.forEach(walk);
    else ids.add(node.field);
  };
  activeRules(rules).forEach((r) => walk(r.when));
  return [...ids];
};
