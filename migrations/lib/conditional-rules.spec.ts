import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { deleteRule, showWhenFilled, upsertRules, validateRules } = require('./conditional-rules.js');

describe('conditional-rules (migrations)', () => {
  it('ajoute, remplace et supprime des règles par id', () => {
    const existing = [showWhenFilled('a', 'x', 'y'), showWhenFilled('b', 'x', 'y')];
    const next = upsertRules(existing, [deleteRule('a'), showWhenFilled('b', 'x', 'z'), showWhenFilled('c', 'x', 'y')]);
    expect(next.map((r: any) => r.id)).toEqual(['b', 'c']);
    expect(next[0].when.field).toBe('z');
  });

  it('valide une suppression sur son seul id', () => {
    expect(validateRules([deleteRule('a')], ['x'])).toEqual([]);
    expect(validateRules([{ delete: true }], ['x'])).toEqual(['Rule 1: missing id.']);
  });

  it('signale les champs inconnus et les valeurs manquantes', () => {
    const errors = validateRules(
      [{ id: 'r', targetFields: ['x'], effect: 'show', when: { field: 'nope', operator: 'equals' } }],
      ['x']
    );
    expect(errors).toEqual(['Rule r (when): field "nope" does not exist.', 'Rule r (when): operator "equals" needs a value.']);
  });
});
