import { describe, expect, it } from 'vitest';
import { collectWatchedFields, computeHiddenFields, evaluate, isEmptyValue } from './engine';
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
    expect(errors.join('\n')).toMatch(/en double/);
    expect(errors.join('\n')).toMatch(/nope/);
    expect(errors.join('\n')).toMatch(/demande une valeur/);
  });
});
