import { afterEach, describe, expect, it } from 'vitest';
import { resolveLanguage, setLanguage, t, tPlural } from './i18n';
import { describeCondition, validateRules } from './rules/validate';

afterEach(() => setLanguage('en-US'));

describe('i18n', () => {
  it('résout la langue de l’interface Contentful, anglais par défaut', () => {
    expect(resolveLanguage('fr')).toBe('fr');
    expect(resolveLanguage('fr-FR')).toBe('fr');
    expect(resolveLanguage('nl-BE')).toBe('nl');
    expect(resolveLanguage('en-US')).toBe('en');
    expect(resolveLanguage('de-DE')).toBe('en');
    expect(resolveLanguage(undefined)).toBe('en');
  });

  it('traduit en anglais, français et néerlandais', () => {
    expect(t('config.addRule')).toBe('Add a rule');
    setLanguage('fr-FR');
    expect(t('config.addRule')).toBe('Ajouter une règle');
    setLanguage('nl-NL');
    expect(t('config.addRule')).toBe('Regel toevoegen');
  });

  it('gère le pluriel et les variables', () => {
    expect(tPlural('config.ruleCount', 1)).toBe('1 rule');
    expect(tPlural('config.ruleCount', 3)).toBe('3 rules');
    setLanguage('fr');
    expect(tPlural('config.ruleCount', 2)).toBe('2 règles');
  });

  it('traduit le message de champ masqué', () => {
    expect(t('editor.hiddenBecause', { reason: 'X' })).toBe('This field is hidden because X');
    setLanguage('fr');
    expect(t('editor.hiddenBecause', { reason: 'X' })).toBe('Ce champ est masqué car X');
    setLanguage('nl');
    expect(t('editor.hiddenBecause', { reason: 'X' })).toBe('Dit veld is verborgen, want X');
  });

  it('traduit les erreurs de validation et le résumé des conditions', () => {
    setLanguage('nl');
    expect(validateRules('x')).toEqual(['De regels moeten een array zijn.']);
    expect(
      describeCondition({
        combinator: 'and',
        conditions: [
          { field: 'a', operator: 'isFilled' },
          { field: 'b', operator: 'equals', value: 'x' },
        ],
      })
    ).toBe('(a is ingevuld EN b is gelijk aan “x”)');
  });
});
