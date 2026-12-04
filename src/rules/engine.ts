import { Condition, ConditionNode, isGroup, Rule } from './types';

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

/** Retourne l'ensemble des champs à masquer. Un champ est masqué si au moins une règle le masque. */
export const computeHiddenFields = (rules: Rule[], getValue: ValueGetter): Set<string> => {
  const hidden = new Set<string>();
  for (const rule of rules) {
    const matches = evaluate(rule.when, getValue);
    const hide = rule.effect === 'show' ? !matches : matches;
    if (hide) rule.targetFields.forEach((f) => hidden.add(f));
  }
  return hidden;
};

/** Champs dont la valeur doit être vidée quand ils sont masqués. */
export const fieldsToClearWhenHidden = (rules: Rule[]): Set<string> =>
  new Set(rules.filter((r) => r.clearWhenHidden).flatMap((r) => r.targetFields));

/** Liste (sans doublons) de tous les champs lus par les conditions. */
export const collectWatchedFields = (rules: Rule[]): string[] => {
  const ids = new Set<string>();
  const walk = (node: ConditionNode) => {
    if (isGroup(node)) node.conditions.forEach(walk);
    else ids.add(node.field);
  };
  rules.forEach((r) => walk(r.when));
  return [...ids];
};
