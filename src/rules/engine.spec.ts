import { describe, expect, it } from 'vitest';
import { collectWatchedFields, computeHiddenFields, evaluate, fieldsToClearWhenHidden, isEmptyValue, computeHidingRules, hidingReason, negateCondition } from './engine';
import { Rule } from './types';
import { validateRules } from './validate';

const getter = (values: Record<string, unknown>) => (field: string) => values[field];

const linkRule: Rule = {
  id: 'link-needs-label',
  targetFields: ['link'],
  effect: 'show',
  when: { field: 'linkLabel', operator: 'isFilled' },
};

describe('isEmptyValue', () => {
  it.each([
    [undefined, true],
    [null, true],
    ['', true],
    ['   ', true],
    [[], true],
    [{}, true],
    ['x', false],
    [0, false],
    [false, false],
    [{ sys: { type: 'Link', id: 'a' } }, false],
  ])('%j → %s', (value, expected) => expect(isEmptyValue(value)).toBe(expected));

  it('traite un Rich Text sans texte comme vide', () => {
    const doc = { nodeType: 'document', content: [{ nodeType: 'paragraph', content: [{ nodeType: 'text', value: '' }] }] };
    expect(isEmptyValue(doc)).toBe(true);
    doc.content[0].content[0].value = 'Bonjour';
    expect(isEmptyValue(doc)).toBe(false);
  });
});

describe('règle link / linkLabel', () => {
  it('masque link quand linkLabel est vide', () => {
    expect(computeHiddenFields([linkRule], getter({ linkLabel: '' })).has('link')).toBe(true);
    expect(computeHiddenFields([linkRule], getter({})).has('link')).toBe(true);
  });
  it('affiche link quand linkLabel est rempli', () => {
    expect(computeHiddenFields([linkRule], getter({ linkLabel: 'En savoir plus' })).has('link')).toBe(false);
  });
});

describe('groupes ET / OU', () => {
  const when = {
    combinator: 'and' as const,
    conditions: [
      { field: 'a', operator: 'isFilled' as const },
      {
        combinator: 'or' as const,
        conditions: [
          { field: 'b', operator: 'equals' as const, value: 'oui' },
          { field: 'c', operator: 'contains' as const, value: 'promo' },
        ],
      },
    ],
  };
  it('évalue les groupes imbriqués', () => {
    expect(evaluate(when, getter({ a: 'x', b: 'oui' }))).toBe(true);
    expect(evaluate(when, getter({ a: 'x', c: ['promo', 'new'] }))).toBe(true);
    expect(evaluate(when, getter({ a: 'x', b: 'non' }))).toBe(false);
    expect(evaluate(when, getter({ b: 'oui' }))).toBe(false);
  });
  it('liste les champs observés', () => {
    expect(collectWatchedFields([{ ...linkRule, when }]).sort()).toEqual(['a', 'b', 'c']);
  });
  it('effect hide masque quand la condition est vraie', () => {
    const rule: Rule = { id: 'r', targetFields: ['x'], effect: 'hide', when: { field: 'a', operator: 'isEmpty' } };
    expect(computeHiddenFields([rule], getter({})).has('x')).toBe(true);
    expect(computeHiddenFields([rule], getter({ a: 1 })).has('x')).toBe(false);
  });
});

describe('validateRules', () => {
  it('accepte une règle valide', () => {
    expect(validateRules([linkRule], ['link', 'linkLabel'])).toEqual([]);
  });
  it('signale les champs inconnus, opérateurs et ids en double', () => {
    const errors = validateRules(
      [linkRule, { ...linkRule, when: { field: 'nope', operator: 'equals' } }],
      ['link', 'linkLabel']
    );
    expect(errors.join('\n')).toMatch(/duplicate id/);
    expect(errors.join('\n')).toMatch(/nope/);
    expect(errors.join('\n')).toMatch(/requires a value/);
  });
});

describe('règle désactivée', () => {
  const disabled: Rule = { ...linkRule, enabled: false, clearWhenHidden: true };

  it("n'est pas appliquée par le moteur", () => {
    expect(computeHiddenFields([disabled], getter({})).has('link')).toBe(false);
    expect(fieldsToClearWhenHidden([disabled]).size).toBe(0);
    expect(collectWatchedFields([disabled])).toEqual([]);
  });

  it('est réappliquée avec enabled: true ou sans le champ', () => {
    expect(computeHiddenFields([{ ...disabled, enabled: true }], getter({})).has('link')).toBe(true);
    expect(computeHiddenFields([linkRule], getter({})).has('link')).toBe(true);
  });

  it('valide enabled comme booléen', () => {
    expect(validateRules([disabled], ['link', 'linkLabel'])).toEqual([]);
    expect(validateRules([{ ...linkRule, enabled: 'non' }], ['link', 'linkLabel'])).toHaveLength(1);
  });
});

describe('raison du masquage', () => {
  it('associe chaque champ masqué aux règles qui le masquent', () => {
    const hideRule: Rule = { id: 'h', targetFields: ['link', 'x'], effect: 'hide', when: { field: 'a', operator: 'isFilled' } };
    const byField = computeHidingRules([linkRule, hideRule], getter({ a: 'oui' }));
    expect(byField.get('link')?.map((r) => r.id)).toEqual(['link-needs-label', 'h']);
    expect(byField.get('x')?.map((r) => r.id)).toEqual(['h']);
    expect(byField.has('linkLabel')).toBe(false);
  });

  it('explique une règle « show » par la négation de sa condition', () => {
    expect(hidingReason(linkRule)).toEqual({ field: 'linkLabel', operator: 'isEmpty' });
    const hideRule: Rule = { id: 'h', targetFields: ['x'], effect: 'hide', when: { field: 'a', operator: 'isFilled' } };
    expect(hidingReason(hideRule)).toEqual(hideRule.when);
  });

  it('applique De Morgan aux groupes', () => {
    expect(
      negateCondition({
        combinator: 'and',
        conditions: [
          { field: 'a', operator: 'equals', value: 'x' },
          { combinator: 'or', conditions: [{ field: 'b', operator: 'contains', value: 'y' }] },
        ],
      })
    ).toEqual({
      combinator: 'or',
      conditions: [
        { field: 'a', operator: 'notEquals', value: 'x' },
        { combinator: 'and', conditions: [{ field: 'b', operator: 'notContains', value: 'y' }] },
      ],
    });
  });
});
