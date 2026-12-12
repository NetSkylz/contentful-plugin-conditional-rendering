import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Faux SDK : le content type pageBlock de l'espace de test (background = liste de valeurs).
let when: Record<string, unknown>;
let configure: () => Promise<any>;
const contentType = {
  sys: { id: 'pageBlock' },
  name: 'Page block',
  fields: [
    { id: 'heading', name: 'Titre', type: 'Symbol' },
    {
      id: 'background',
      name: 'Background',
      type: 'Symbol',
      validations: [{ unique: true }, { in: ['White', 'Blue', 'Red', 'Green'] }],
    },
    { id: 'colors', name: 'Couleurs', type: 'Array', items: { type: 'Symbol', validations: [{ in: ['Cyan', 'Blue'] }] } },
    { id: 'columns', name: 'Colonnes', type: 'Integer', validations: [{ in: [1, 2] }] },
  ],
};
const sdk: any = {
  ids: { app: 'app' },
  app: {
    onConfigure: (cb: any) => (configure = cb),
    getParameters: async () => ({
      version: 1,
      rulesByContentType: { pageBlock: [{ id: 'r', targetFields: ['heading'], effect: 'show', when }] },
    }),
    setReady: vi.fn(),
  },
  cma: { contentType: { getMany: async () => ({ items: [contentType] }) } },
  notifier: { error: vi.fn() },
};
vi.mock('@contentful/react-apps-toolkit', () => ({ useSDK: () => sdk }));

import ConfigScreen from './ConfigScreen';

const open = async () => {
  render(<ConfigScreen />);
  return (await screen.findByLabelText('Value')) as HTMLSelectElement | HTMLInputElement;
};
const valueInput = () => screen.getByLabelText('Value') as HTMLSelectElement | HTMLInputElement;
const labels = (el: HTMLElement) => within(el).getAllByRole('option').map((o) => o.textContent);
const savedWhen = async () => (await configure()).parameters.rulesByContentType.pageBlock[0].when;
const watch = (field: string) => fireEvent.change(screen.getByLabelText('Watched field'), { target: { value: field } });

describe('ConfigScreen : valeur d’une condition', () => {
  beforeEach(() => {
    when = { field: 'background', operator: 'equals', value: '' };
  });

  it('propose les valeurs prédéfinies et enregistre le choix', async () => {
    const select = await open();
    expect(select.tagName).toBe('SELECT');
    expect(labels(select)).toEqual(['Choose…', 'White', 'Blue', 'Red', 'Green']);
    fireEvent.change(select, { target: { value: 'Red' } });
    expect(valueInput().value).toBe('Red');
    expect(await savedWhen()).toEqual({ field: 'background', operator: 'equals', value: 'Red' });
  });

  it('garde la saisie libre sur un champ sans valeurs prédéfinies', async () => {
    when = { field: 'heading', operator: 'equals', value: 'abc' };
    const input = await open();
    expect(input.tagName).toBe('INPUT');
    expect(input.value).toBe('abc');
  });

  it('lit les valeurs des éléments d’une liste', async () => {
    when = { field: 'colors', operator: 'contains', value: 'Cyan' };
    const select = await open();
    expect(labels(select)).toEqual(['Choose…', 'Cyan', 'Blue']);
    expect(select.value).toBe('Cyan');
  });

  it('garde le type des valeurs numériques', async () => {
    when = { field: 'columns', operator: 'equals', value: '' };
    fireEvent.change(await open(), { target: { value: '2' } });
    expect(await savedWhen()).toEqual({ field: 'columns', operator: 'equals', value: 2 });
  });

  it('conserve une valeur hors liste', async () => {
    when = { field: 'background', operator: 'equals', value: 'Purple' };
    const select = await open();
    expect(select.value).toBe('Purple');
    expect(labels(select)).toContain('Purple');
    expect((await savedWhen()).value).toBe('Purple');
  });

  it('sélectionne l’option malgré une casse différente', async () => {
    when = { field: 'background', operator: 'equals', value: 'white' };
    const select = await open();
    expect(select.value).toBe('White');
    expect(labels(select)).toHaveLength(5);
  });

  it('vide la valeur absente de la liste du nouveau champ, garde celle qui y figure', async () => {
    when = { field: 'background', operator: 'equals', value: 'Blue' };
    await open();
    watch('colors');
    expect(valueInput().value).toBe('Blue');
    watch('columns');
    expect(valueInput().value).toBe('');
    expect((await savedWhen()).value).toBe('');
  });
});
