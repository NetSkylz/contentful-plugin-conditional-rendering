/**
 * Internationalisation of the app UI.
 *
 * The language follows the Contentful web app UI language (`sdk.uiLanguageLocale`),
 * with English as the default and fallback. Supported: English, French, Dutch.
 */

export type Language = 'en' | 'fr' | 'nl';
export const SUPPORTED_LANGUAGES: Language[] = ['en', 'fr', 'nl'];
export const DEFAULT_LANGUAGE: Language = 'en';

const en = {
  // Operators
  'operator.isFilled': 'is filled',
  'operator.isEmpty': 'is empty',
  'operator.equals': 'equals',
  'operator.notEquals': 'does not equal',
  'operator.contains': 'contains',
  'operator.notContains': 'does not contain',

  // Condition summary
  'summary.and': ' AND ',
  'summary.or': ' OR ',
  'summary.always': 'always',

  // Validation
  'validation.notArray': 'Rules must be an array.',
  'validation.missingField': '{where}: missing field id.',
  'validation.unknownField': '{where}: field “{field}” does not exist.',
  'validation.invalidCondition': '{where}: invalid condition.',
  'validation.badCombinator': '{where}: combinator must be "and" or "or".',
  'validation.conditionsNotArray': '{where}: conditions must be an array.',
  'validation.unknownOperator': '{where}: unknown operator “{operator}”.',
  'validation.operatorNeedsValue': '{where}: operator “{operator}” requires a value.',
  'validation.rule': 'Rule {n}',
  'validation.target': '{where} (target)',
  'validation.notObject': '{where}: must be an object.',
  'validation.missingId': '{where}: missing id.',
  'validation.duplicateId': '{where}: duplicate id “{id}”.',
  'validation.badEffect': '{where}: effect must be "show" or "hide".',
  'validation.noTargets': '{where}: targetFields must contain at least one field.',
  'validation.badEnabled': '{where}: enabled must be true or false.',

  // Config screen: condition row
  'config.watchedField': 'Watched field',
  'config.chooseField': 'Choose a field…',
  'config.operator': 'Operator',
  'config.value': 'Value',
  'config.remove': 'Remove',

  // Config screen: rule editor
  'config.ruleEnabled': 'Enabled',
  'config.ruleDisabled': 'Disabled',
  'config.deleteRule': 'Delete rule',
  'config.deleteRuleTitle': 'Delete this rule?',
  'config.deleteRuleMessage': 'The rule “{id}” will be removed.',
  'config.cancel': 'Cancel',
  'config.targetFields': 'Affected fields',
  'config.effect': 'Effect',
  'config.effect.show': 'Show only if',
  'config.effect.hide': 'Hide if',
  'config.combinator': 'Combination',
  'config.combinator.and': 'all conditions (AND)',
  'config.combinator.or': 'at least one condition (OR)',
  'config.jsonLabel': 'Condition (JSON, nested AND/OR groups)',
  'config.invalidJson': 'Invalid JSON',
  'config.addCondition': 'Add a condition',
  'config.backToForm': 'Back to form',
  'config.editJson': 'Edit as JSON',
  'config.clearWhenHidden': 'Clear the value when the field is hidden',
  'config.ruleId': 'Rule ID',
  'config.ruleIdHelp': 'Used by migrations to update this rule. Must be unique in the content type.',
  'config.ruleDescription': 'Description',
  'config.ruleDescriptionPlaceholder': 'Optional: why this rule exists',
  'config.editorUpdateFailed': 'Rules saved, but the standard entry editor could not be updated on: {list}.',

  // Config screen: page
  'config.unknownContentType': 'Content type “{id}” does not exist in this environment.',
  'config.invalidRulesFor': 'Invalid rules for: {list}. Fix them before saving.',
  'config.ruleCount.one': '{count} rule',
  'config.ruleCount.other': '{count} rules',
  'config.noRules': 'No rules yet for this content type.',
  'config.addRule': 'Add a rule',
  'config.removeContentType': 'Remove this content type',
  'config.title': 'Conditional field rendering',
  'config.intro':
    'For each content type, define which fields are shown depending on the value of other fields. The app’s entry editor is enabled automatically on content types that have at least one rule. Click “Save” in the top right corner to save.',
  'config.addRulesTo': 'Add rules to a content type',
  'config.contentTypeToAdd': 'Content type to add',
  'config.choose': 'Choose…',
  'config.add': 'Add',
  'config.contentTypesWithRules': 'Content types with rules',
  'config.noneYet': 'None yet.',
  'config.getStarted': 'Add a content type in the left column to start defining rules.',

  // Entry editor
  'editor.hiddenBecause': 'This field is hidden because {reason}',

  'page.openConfig': 'Edit the rules',
};

export type MessageKey = keyof typeof en;
type Catalog = Record<MessageKey, string>;

const fr: Catalog = {
  'operator.isFilled': 'est rempli',
  'operator.isEmpty': 'est vide',
  'operator.equals': 'vaut',
  'operator.notEquals': 'ne vaut pas',
  'operator.contains': 'contient',
  'operator.notContains': 'ne contient pas',

  'summary.and': ' ET ',
  'summary.or': ' OU ',
  'summary.always': 'toujours',

  'validation.notArray': 'Les règles doivent être un tableau.',
  'validation.missingField': '{where} : identifiant de champ manquant.',
  'validation.unknownField': '{where} : le champ « {field} » n’existe pas.',
  'validation.invalidCondition': '{where} : condition invalide.',
  'validation.badCombinator': '{where} : combinator doit valoir "and" ou "or".',
  'validation.conditionsNotArray': '{where} : conditions doit être un tableau.',
  'validation.unknownOperator': '{where} : opérateur « {operator} » inconnu.',
  'validation.operatorNeedsValue': '{where} : l’opérateur « {operator} » demande une valeur.',
  'validation.rule': 'Règle {n}',
  'validation.target': '{where} (cible)',
  'validation.notObject': '{where} : doit être un objet.',
  'validation.missingId': '{where} : id manquant.',
  'validation.duplicateId': '{where} : id « {id} » en double.',
  'validation.badEffect': '{where} : effect doit valoir "show" ou "hide".',
  'validation.noTargets': '{where} : targetFields doit contenir au moins un champ.',
  'validation.badEnabled': '{where} : enabled doit valoir true ou false.',

  'config.watchedField': 'Champ observé',
  'config.chooseField': 'Choisir un champ…',
  'config.operator': 'Opérateur',
  'config.value': 'Valeur',
  'config.remove': 'Retirer',

  'config.ruleEnabled': 'Active',
  'config.ruleDisabled': 'Désactivée',
  'config.deleteRule': 'Supprimer la règle',
  'config.deleteRuleTitle': 'Supprimer cette règle ?',
  'config.deleteRuleMessage': 'La règle « {id} » sera supprimée.',
  'config.cancel': 'Annuler',
  'config.targetFields': 'Champs concernés',
  'config.effect': 'Effet',
  'config.effect.show': 'Afficher seulement si',
  'config.effect.hide': 'Masquer si',
  'config.combinator': 'Combinaison',
  'config.combinator.and': 'toutes les conditions (ET)',
  'config.combinator.or': 'au moins une condition (OU)',
  'config.jsonLabel': 'Condition (JSON, groupes ET/OU imbriqués)',
  'config.invalidJson': 'JSON invalide',
  'config.addCondition': 'Ajouter une condition',
  'config.backToForm': 'Revenir au formulaire',
  'config.editJson': 'Éditer en JSON',
  'config.clearWhenHidden': 'Vider la valeur quand le champ est masqué',
  'config.ruleId': 'Identifiant de la règle',
  'config.ruleIdHelp': 'Utilisé par les migrations pour mettre à jour cette règle. Doit être unique dans le content type.',
  'config.ruleDescription': 'Description',
  'config.ruleDescriptionPlaceholder': 'Facultatif : pourquoi cette règle existe',
  'config.editorUpdateFailed': 'Règles enregistrées, mais l’éditeur d’entrée standard n’a pas pu être mis à jour sur : {list}.',

  'config.unknownContentType': 'Le content type « {id} » n’existe pas dans cet environnement.',
  'config.invalidRulesFor': 'Règles invalides pour : {list}. Corrigez-les avant d’enregistrer.',
  'config.ruleCount.one': '{count} règle',
  'config.ruleCount.other': '{count} règles',
  'config.noRules': 'Aucune règle pour l’instant sur ce content type.',
  'config.addRule': 'Ajouter une règle',
  'config.removeContentType': 'Retirer ce content type',
  'config.title': 'Rendu conditionnel des champs',
  'config.intro':
    'Définissez, pour chaque content type, quels champs s’affichent selon la valeur d’autres champs. L’éditeur d’entrée de l’app est activé automatiquement sur les content types qui ont au moins une règle. Cliquez sur « Save » en haut à droite pour enregistrer.',
  'config.addRulesTo': 'Ajouter des règles à un content type',
  'config.contentTypeToAdd': 'Content type à ajouter',
  'config.choose': 'Choisir…',
  'config.add': 'Ajouter',
  'config.contentTypesWithRules': 'Content types avec règles',
  'config.noneYet': 'Aucun pour l’instant.',
  'config.getStarted': 'Ajoutez un content type dans la colonne de gauche pour commencer à définir des règles.',

  'editor.hiddenBecause': 'Ce champ est masqué car {reason}',

  'page.openConfig': 'Modifier les règles',
};

const nl: Catalog = {
  'operator.isFilled': 'is ingevuld',
  'operator.isEmpty': 'is leeg',
  'operator.equals': 'is gelijk aan',
  'operator.notEquals': 'is niet gelijk aan',
  'operator.contains': 'bevat',
  'operator.notContains': 'bevat niet',

  'summary.and': ' EN ',
  'summary.or': ' OF ',
  'summary.always': 'altijd',

  'validation.notArray': 'De regels moeten een array zijn.',
  'validation.missingField': '{where}: veld-id ontbreekt.',
  'validation.unknownField': '{where}: het veld “{field}” bestaat niet.',
  'validation.invalidCondition': '{where}: ongeldige voorwaarde.',
  'validation.badCombinator': '{where}: combinator moet "and" of "or" zijn.',
  'validation.conditionsNotArray': '{where}: conditions moet een array zijn.',
  'validation.unknownOperator': '{where}: onbekende operator “{operator}”.',
  'validation.operatorNeedsValue': '{where}: de operator “{operator}” vereist een waarde.',
  'validation.rule': 'Regel {n}',
  'validation.target': '{where} (doel)',
  'validation.notObject': '{where}: moet een object zijn.',
  'validation.missingId': '{where}: id ontbreekt.',
  'validation.duplicateId': '{where}: dubbele id “{id}”.',
  'validation.badEffect': '{where}: effect moet "show" of "hide" zijn.',
  'validation.noTargets': '{where}: targetFields moet minstens één veld bevatten.',
  'validation.badEnabled': '{where}: enabled moet true of false zijn.',

  'config.watchedField': 'Gevolgd veld',
  'config.chooseField': 'Kies een veld…',
  'config.operator': 'Operator',
  'config.value': 'Waarde',
  'config.remove': 'Verwijderen',

  'config.ruleEnabled': 'Actief',
  'config.ruleDisabled': 'Uitgeschakeld',
  'config.deleteRule': 'Regel verwijderen',
  'config.deleteRuleTitle': 'Deze regel verwijderen?',
  'config.deleteRuleMessage': 'De regel “{id}” wordt verwijderd.',
  'config.cancel': 'Annuleren',
  'config.targetFields': 'Betrokken velden',
  'config.effect': 'Effect',
  'config.effect.show': 'Alleen tonen als',
  'config.effect.hide': 'Verbergen als',
  'config.combinator': 'Combinatie',
  'config.combinator.and': 'alle voorwaarden (EN)',
  'config.combinator.or': 'minstens één voorwaarde (OF)',
  'config.jsonLabel': 'Voorwaarde (JSON, geneste EN/OF-groepen)',
  'config.invalidJson': 'Ongeldige JSON',
  'config.addCondition': 'Voorwaarde toevoegen',
  'config.backToForm': 'Terug naar formulier',
  'config.editJson': 'Bewerken als JSON',
  'config.clearWhenHidden': 'Waarde wissen wanneer het veld verborgen is',
  'config.ruleId': 'Regel-ID',
  'config.ruleIdHelp': 'Wordt door migraties gebruikt om deze regel bij te werken. Moet uniek zijn binnen het content type.',
  'config.ruleDescription': 'Beschrijving',
  'config.ruleDescriptionPlaceholder': 'Optioneel: waarom deze regel bestaat',
  'config.editorUpdateFailed': 'Regels opgeslagen, maar de standaard entry-editor kon niet worden bijgewerkt voor: {list}.',

  'config.unknownContentType': 'Het content type “{id}” bestaat niet in deze omgeving.',
  'config.invalidRulesFor': 'Ongeldige regels voor: {list}. Corrigeer ze voordat je opslaat.',
  'config.ruleCount.one': '{count} regel',
  'config.ruleCount.other': '{count} regels',
  'config.noRules': 'Nog geen regels voor dit content type.',
  'config.addRule': 'Regel toevoegen',
  'config.removeContentType': 'Dit content type verwijderen',
  'config.title': 'Voorwaardelijke weergave van velden',
  'config.intro':
    'Bepaal per content type welke velden worden getoond afhankelijk van de waarde van andere velden. De entry-editor van de app wordt automatisch ingeschakeld voor content types met minstens één regel. Klik rechtsboven op “Save” om op te slaan.',
  'config.addRulesTo': 'Regels toevoegen aan een content type',
  'config.contentTypeToAdd': 'Toe te voegen content type',
  'config.choose': 'Kies…',
  'config.add': 'Toevoegen',
  'config.contentTypesWithRules': 'Content types met regels',
  'config.noneYet': 'Nog geen.',
  'config.getStarted': 'Voeg een content type toe in de linkerkolom om regels te definiëren.',

  'editor.hiddenBecause': 'Dit veld is verborgen, want {reason}',

  'page.openConfig': 'Regels bewerken',
};

const CATALOGS: Record<Language, Catalog> = { en, fr, nl };

let current: Language = DEFAULT_LANGUAGE;

/** Maps a locale code ("fr-FR", "nl", "en-US"…) to a supported language, English otherwise. */
export const resolveLanguage = (locale?: string | null): Language => {
  const base = (locale ?? '').toLowerCase().split(/[-_]/)[0];
  return (SUPPORTED_LANGUAGES as string[]).includes(base) ? (base as Language) : DEFAULT_LANGUAGE;
};

export const setLanguage = (locale?: string | null): Language => (current = resolveLanguage(locale));
export const getLanguage = (): Language => current;

type Params = Record<string, string | number>;

const interpolate = (template: string, params?: Params) =>
  params ? template.replace(/\{(\w+)\}/g, (m, k) => (k in params ? String(params[k]) : m)) : template;

/** Translates a key in the current language (falls back to English). */
export const t = (key: MessageKey, params?: Params): string =>
  interpolate(CATALOGS[current][key] ?? en[key] ?? key, params);

/** Picks the `.one` / `.other` variant of a key based on `count`. */
export const tPlural = (key: string, count: number, params?: Params): string =>
  t(`${key}.${count === 1 ? 'one' : 'other'}` as MessageKey, { count, ...params });
