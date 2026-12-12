/**
 * Format des règles de rendu conditionnel.
 *
 * Les règles sont stockées dans les paramètres d'installation de l'app,
 * indexées par identifiant de content type :
 *
 * {
 *   "version": 1,
 *   "rulesByContentType": {
 *     "product": [
 *       {
 *         "id": "link-needs-label",
 *         "targetFields": ["link"],
 *         "effect": "show",
 *         "when": { "field": "linkLabel", "operator": "isFilled" }
 *       }
 *     ]
 *   }
 * }
 *
 * `when` accepte une condition simple ou un groupe ET/OU imbriquable :
 *
 * { "combinator": "and", "conditions": [
 *     { "field": "a", "operator": "isFilled" },
 *     { "combinator": "or", "conditions": [ ... ] }
 * ] }
 */

export const RULES_FORMAT_VERSION = 1;

export type Operator =
  | 'isFilled'
  | 'isEmpty'
  | 'equals'
  | 'notEquals'
  | 'contains'
  | 'notContains';

export const OPERATORS: Operator[] = ['isFilled', 'isEmpty', 'equals', 'notEquals', 'contains', 'notContains'];

/** Opérateurs qui n'ont pas besoin de valeur de comparaison. */
export const VALUELESS_OPERATORS: Operator[] = ['isFilled', 'isEmpty'];

export type ComparableValue = string | number | boolean;

export interface Condition {
  /** Identifiant du champ observé. */
  field: string;
  operator: Operator;
  /** Valeur de comparaison, pour equals / notEquals / contains / notContains. */
  value?: ComparableValue;
  /** Locale lue pour la condition. Par défaut : locale par défaut de l'espace. */
  locale?: string;
}

export type Combinator = 'and' | 'or';

export interface ConditionGroup {
  combinator: Combinator;
  conditions: ConditionNode[];
}

export type ConditionNode = Condition | ConditionGroup;

/**
 * - `show` : les champs cibles ne sont visibles que si `when` est vrai.
 * - `hide` : les champs cibles sont masqués quand `when` est vrai.
 */
export type Effect = 'show' | 'hide';

export interface Rule {
  id: string;
  /** Description libre, modifiable et affichée dans l'écran de configuration. */
  description?: string;
  targetFields: string[];
  effect: Effect;
  when: ConditionNode;
  /** Vide la valeur des champs cibles quand ils deviennent masqués. */
  clearWhenHidden?: boolean;
  /** `false` = règle désactivée : conservée mais ignorée par le moteur. Absent = active. */
  enabled?: boolean;
}

/** Une règle est active sauf si `enabled` vaut explicitement `false`. */
export const isRuleEnabled = (rule: Rule): boolean => rule.enabled !== false;

export type RulesByContentType = Record<string, Rule[]>;

export interface AppInstallationParameters {
  version: number;
  rulesByContentType: RulesByContentType;
}

export const isGroup = (node: ConditionNode): node is ConditionGroup =>
  typeof node === 'object' && node !== null && 'combinator' in node;
