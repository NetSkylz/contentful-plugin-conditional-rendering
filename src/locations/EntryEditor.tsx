import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { EditorAppSDK, EditorLocaleSettings, FieldAppSDK } from '@contentful/app-sdk';
import { Box, Note, Text } from '@contentful/f36-components';
import { Field, FieldWrapper } from '@contentful/default-field-editors';
import { useSDK } from '@contentful/react-apps-toolkit';
import { css } from '@emotion/css';
import { collectWatchedFields, computeHiddenFields, fieldsToClearWhenHidden } from '../rules/engine';
import { readParameters } from '../rules/validate';

const styles = {
  container: css({ maxWidth: '900px', margin: '0 auto', padding: '24px 24px 80px' }),
  field: css({ marginBottom: '8px' }),
};

const EntryEditor = () => {
  const sdk = useSDK<EditorAppSDK>();
  const contentTypeId = sdk.contentType.sys.id;
  const defaultLocale = sdk.locales.default;

  const rules = useMemo(
    () => readParameters(sdk.parameters.installation).rulesByContentType[contentTypeId] ?? [],
    [sdk.parameters.installation, contentTypeId]
  );

  const [localeSettings, setLocaleSettings] = useState<EditorLocaleSettings>(() =>
    sdk.editor.getLocaleSettings ? sdk.editor.getLocaleSettings() : { mode: 'single', focused: defaultLocale }
  );
  const [showHidden, setShowHidden] = useState<boolean>(() =>
    sdk.editor.getShowHiddenFields ? sdk.editor.getShowHiddenFields() : false
  );
  useEffect(() => sdk.editor.onLocaleSettingsChanged?.(setLocaleSettings), [sdk]);
  useEffect(() => sdk.editor.onShowHiddenFieldsChanged?.(setShowHidden), [sdk]);

  // Ré-évalue les règles à chaque modification d'un champ observé, dans n'importe quelle locale.
  const [tick, rerender] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const unsubscribers: Array<() => void> = [];
    for (const fieldId of collectWatchedFields(rules)) {
      const field = sdk.entry.fields[fieldId];
      if (!field) continue;
      for (const locale of field.locales) {
        unsubscribers.push(field.onValueChanged(locale, () => rerender()));
      }
    }
    return () => unsubscribers.forEach((u) => u());
  }, [sdk, rules]);

  const hidden = useMemo(() => {
    void tick;
    return computeHiddenFields(rules, (fieldId, locale) => sdk.entry.fields[fieldId]?.getValue(locale ?? defaultLocale));
  }, [rules, sdk, defaultLocale, tick]);

  // Option clearWhenHidden : vide la valeur au moment où le champ passe de visible à masqué.
  const previouslyHidden = useRef<Set<string> | null>(null);
  useEffect(() => {
    const toClear = fieldsToClearWhenHidden(rules);
    const before = previouslyHidden.current;
    if (before) {
      hidden.forEach((fieldId) => {
        if (before.has(fieldId) || !toClear.has(fieldId)) return;
        const field = sdk.entry.fields[fieldId];
        field?.locales.forEach((locale) => {
          if (field.getValue(locale) !== undefined) field.removeValue(locale);
        });
      });
    }
    previouslyHidden.current = hidden;
  }, [hidden, rules, sdk]);

  const localesFor = (localized: boolean): string[] => {
    if (!localized) return [defaultLocale];
    if (localeSettings.mode === 'multi' && localeSettings.active?.length) return localeSettings.active;
    return [localeSettings.focused ?? defaultLocale];
  };

  const controls = sdk.editor.editorInterface.controls ?? [];
  const fields = sdk.contentType.fields.filter((f) => !f.omitted && (showHidden || !f.disabled));

  return (
    <Box className={styles.container}>
      {hidden.size > 0 && (
        <Note variant="neutral" style={{ marginBottom: '24px' }}>
          <Text fontColor="gray600">
            {hidden.size} champ{hidden.size > 1 ? 's' : ''} masqué{hidden.size > 1 ? 's' : ''} par les règles
            d'affichage : {[...hidden].map((id) => sdk.contentType.fields.find((f) => f.id === id)?.name ?? id).join(', ')}
          </Text>
        </Note>
      )}
      {fields.map((ctField) => {
        if (hidden.has(ctField.id)) return null;
        const entryField = sdk.entry.fields[ctField.id];
        if (!entryField) return null;
        const control = controls.find((c) => c.fieldId === ctField.id);
        return localesFor(!!ctField.localized).map((locale) => {
          const fieldSdk = {
            ...sdk,
            field: entryField.getForLocale(locale),
            parameters: {
              installation: sdk.parameters.installation,
              instance: (control?.settings ?? {}) as Record<string, any>,
              invocation: undefined,
            },
          } as unknown as FieldAppSDK;
          const label =
            ctField.localized && sdk.locales.available.length > 1
              ? `${ctField.name} (${sdk.locales.names[locale] ?? locale})`
              : ctField.name;
          return (
            <div key={`${ctField.id}-${locale}`} className={styles.field}>
              <FieldWrapper sdk={fieldSdk as any} name={label} showFocusBar>
                <Field
                  sdk={fieldSdk as any}
                  widgetId={control?.widgetNamespace === 'builtin' ? (control.widgetId as any) : undefined}
                />
              </FieldWrapper>
            </div>
          );
        });
      })}
    </Box>
  );
};

export default EntryEditor;
