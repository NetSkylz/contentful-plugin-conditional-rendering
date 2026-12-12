import { Fragment, ReactNode, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { EditorAppSDK, EditorLocaleSettings, FieldAppSDK } from '@contentful/app-sdk';
import { Box, Flex, Text } from '@contentful/f36-components';
import { QuestionIcon } from '@contentful/f36-icons';
import tokens from '@contentful/f36-tokens';
import { Field, FieldWrapper } from '@contentful/default-field-editors';
import { useSDK } from '@contentful/react-apps-toolkit';
import { css } from '@emotion/css';
import { collectWatchedFields, computeHidingRules, fieldsToClearWhenHidden, hidingReason } from '../rules/engine';
import { ConditionNode, isGroup, OPERATORS } from '../rules/types';
import { readParameters } from '../rules/validate';
import { MessageKey, t } from '../i18n';

const styles = {
  container: css({ maxWidth: '900px', margin: '0 auto', padding: '24px 24px 80px' }),
  field: css({ marginBottom: '8px' }),
  // Même mise en page que le FieldWrapper des champs visibles.
  hiddenField: css({
    margin: `19px ${tokens.spacingL} 29px`,
    paddingLeft: tokens.spacingM,
    borderLeft: `3px solid ${tokens.gray300}`,
  }),
  hiddenLabel: css({
    color: tokens.gray500,
    fontSize: tokens.fontSizeM,
    lineHeight: tokens.lineHeightDefault,
    fontWeight: tokens.fontWeightNormal,
    marginBottom: tokens.spacingXs,
  }),
};

/** Rend une condition en texte lisible, avec les noms de champs en gras. */
const renderCondition = (node: ConditionNode, fieldName: (id: string) => string): ReactNode => {
  if (isGroup(node)) {
    if (node.conditions.length === 0) return t('summary.always');
    if (node.conditions.length === 1) return renderCondition(node.conditions[0], fieldName);
    const sep = node.combinator === 'and' ? t('summary.and') : t('summary.or');
    return (
      <>
        (
        {node.conditions.map((child, i) => (
          <Fragment key={i}>
            {i > 0 && sep.toLowerCase()}
            {renderCondition(child, fieldName)}
          </Fragment>
        ))}
        )
      </>
    );
  }
  const op = OPERATORS.includes(node.operator) ? t(`operator.${node.operator}` as MessageKey) : node.operator;
  return (
    <>
      <b>{fieldName(node.field)}</b> {op}
      {node.value === undefined ? '' : ` “${node.value}”`}
    </>
  );
};

/** Insère un nœud React à la place de `{reason}` dans un message traduit. */
const withReason = (template: string, reason: ReactNode): ReactNode => {
  const [before, after = ''] = template.split('{reason}');
  return (
    <>
      {before}
      {reason}
      {after}
    </>
  );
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

  const hidingRules = useMemo(() => {
    void tick;
    return computeHidingRules(rules, (fieldId, locale) => sdk.entry.fields[fieldId]?.getValue(locale ?? defaultLocale));
  }, [rules, sdk, defaultLocale, tick]);
  const hidden = useMemo(() => new Set(hidingRules.keys()), [hidingRules]);
  const fieldName = (id: string) => sdk.contentType.fields.find((f) => f.id === id)?.name ?? id;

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
      {fields.map((ctField) => {
        const entryField = sdk.entry.fields[ctField.id];
        if (!entryField) return null;
        const control = controls.find((c) => c.fieldId === ctField.id);
        const hiddenBy = hidingRules.get(ctField.id);
        return localesFor(!!ctField.localized).map((locale) => {
          const label =
            ctField.localized && sdk.locales.available.length > 1
              ? `${ctField.name} (${sdk.locales.names[locale] ?? locale})`
              : ctField.name;
          if (hiddenBy) {
            // Champ masqué : on garde l'intitulé et on explique quelle règle le masque.
            return (
              <div key={`${ctField.id}-${locale}`} className={styles.hiddenField} data-test-id={`hidden-${ctField.id}`}>
                <div className={styles.hiddenLabel}>{label}</div>
                {hiddenBy.map((rule) => (
                  <Flex key={rule.id} alignItems="center" gap="spacingXs" marginTop="spacingXs">
                    <QuestionIcon size="tiny" />
                    <Text fontColor="gray600">
                      {withReason(t('editor.hiddenBecause'), renderCondition(hidingReason(rule), fieldName))}
                    </Text>
                  </Flex>
                ))}
              </div>
            );
          }
          const fieldSdk = {
            ...sdk,
            field: entryField.getForLocale(locale),
            parameters: {
              installation: sdk.parameters.installation,
              instance: (control?.settings ?? {}) as Record<string, any>,
              invocation: undefined,
            },
          } as unknown as FieldAppSDK;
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
