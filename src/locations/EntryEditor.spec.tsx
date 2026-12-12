import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

// Faux SDK : un content type product avec linkLabel / link, valeurs modifiables.
const values: Record<string, unknown> = { name: 'Compte courant', linkLabel: '', link: '/produits/x' };
const listeners: Record<string, Array<(v: unknown) => void>> = {};
const makeField = (id: string) => ({
  id,
  locales: ['en-US'],
  getValue: () => values[id],
  onValueChanged: (_locale: string, cb: (v: unknown) => void) => {
    (listeners[id] ??= []).push(cb);
    return () => {};
  },
  removeValue: vi.fn(),
  getForLocale: () => ({ id, locale: 'en-US' }),
});
const setValue = (id: string, v: unknown) => {
  values[id] = v;
  listeners[id]?.forEach((cb) => cb(v));
};

const sdk: any = {
  contentType: {
    sys: { id: 'product' },
    fields: ['name', 'linkLabel', 'link'].map((id) => ({ id, name: id, localized: false })),
  },
  entry: { fields: Object.fromEntries(['name', 'linkLabel', 'link'].map((id) => [id, makeField(id)])) },
  locales: { default: 'en-US', available: ['en-US'], names: { 'en-US': 'English' } },
  editor: {
    editorInterface: { controls: [] },
    getLocaleSettings: () => ({ mode: 'single', focused: 'en-US' }),
    onLocaleSettingsChanged: () => () => {},
    getShowHiddenFields: () => false,
    onShowHiddenFieldsChanged: () => () => {},
  },
  parameters: {
    installation: {
      version: 1,
      rulesByContentType: {
        product: [
          { id: 'r', targetFields: ['link'], effect: 'show', when: { field: 'linkLabel', operator: 'isFilled' } },
        ],
      },
    },
  },
};

vi.mock('@contentful/react-apps-toolkit', () => ({ useSDK: () => sdk }));
vi.mock('@contentful/default-field-editors', () => ({
  FieldWrapper: ({ name, children }: any) => (
    <div data-test-id={`field-${name}`}>
      {name}
      {children}
    </div>
  ),
  Field: () => null,
}));

import EntryEditor from './EntryEditor';

describe('EntryEditor', () => {
  it('masque link tant que linkLabel est vide, puis l’affiche en direct', () => {
    render(<EntryEditor />);
    expect(screen.queryByTestId('field-link')).toBeNull();
    expect(screen.getByTestId('field-linkLabel')).toBeInTheDocument();
    // L'intitulé reste visible, avec la raison du masquage.
    expect(screen.getByTestId('hidden-link')).toHaveTextContent('link');
    expect(screen.getByTestId('hidden-link')).toHaveTextContent('This field is hidden because linkLabel is empty');

    act(() => setValue('linkLabel', 'Ouvrir un compte'));
    expect(screen.getByTestId('field-link')).toBeInTheDocument();
    expect(screen.queryByTestId('hidden-link')).toBeNull();

    act(() => setValue('linkLabel', ''));
    expect(screen.queryByTestId('field-link')).toBeNull();
  });
});
