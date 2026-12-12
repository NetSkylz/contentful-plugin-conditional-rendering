import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ConfigAppSDK } from '@contentful/app-sdk';
import {
  Badge,
  Box,
  Button,
  Card,
  Checkbox,
  Flex,
  FormControl,
  Heading,
  IconButton,
  NavList,
  Note,
  Paragraph,
  Select,
  Spinner,
  Stack,
  Switch,
  Text,
  TextInput,
  Textarea,
} from '@contentful/f36-components';
import { css } from '@emotion/css';
import { TrashSimpleIcon } from '@contentful/f36-icons';
import tokens from '@contentful/f36-tokens';
import { useSDK } from '@contentful/react-apps-toolkit';
import {
  AppInstallationParameters,
  ComparableValue,
  Condition,
  ConditionGroup,
  isGroup,
  isRuleEnabled,
  Operator,
  OPERATORS,
  Rule,
  RULES_FORMAT_VERSION,
  RulesByContentType,
  VALUELESS_OPERATORS,
} from '../rules/types';
import { readParameters, validateRules } from '../rules/validate';
import { MessageKey, t, tPlural } from '../i18n';

interface CtField {
  id: string;
  name: string;
  /** Valeurs prédéfinies (validation `in`), absent si la saisie est libre. */
  options?: ComparableValue[];
}
interface CtInfo {
  id: string;
  name: string;
  fields: CtField[];
}

const operatorLabel = (op: Operator) => t(`operator.${op}` as MessageKey);

const styles = {
  page: css({ margin: '48px auto', maxWidth: '1200px', padding: '0 24px' }),
  sidebar: css({ width: '280px', flexShrink: 0, position: 'sticky', top: '24px' }),
  content: css({ flex: 1, minWidth: 0 }),
  mono: css({ fontFamily: 'monospace', fontSize: '13px' }),
  disabledBody: css({ opacity: 0.55 }),
};

const isBuiltinEditor = (e: { widgetNamespace: string; widgetId: string }) =>
  e.widgetNamespace === 'editor-builtin' && e.widgetId === 'default-editor';

/**
 * Désactive (ou réactive) l'éditeur d'entrée standard d'un content type.
 * Avec des règles, l'éditeur de l'app passe en premier et l'onglet « Editor » est désactivé.
 */
const syncDefaultEditor = async (sdk: ConfigAppSDK, contentTypeId: string, hasRules: boolean) => {
  const ei = await sdk.cma.editorInterface.get({ contentTypeId });
  const editors = ei.editors ?? [];
  const isApp = (e: { widgetNamespace: string; widgetId: string }) =>
    e.widgetNamespace === 'app' && e.widgetId === sdk.ids.app;
  const builtin = editors.find(isBuiltinEditor);
  let next;
  if (hasRules) {
    if (editors[0] && isApp(editors[0]) && (!builtin || builtin.disabled)) return;
    next = [
      { widgetNamespace: 'app', widgetId: sdk.ids.app },
      ...editors.filter((e) => !isApp(e) && !isBuiltinEditor(e)),
      { widgetNamespace: 'editor-builtin', widgetId: 'default-editor', disabled: true },
    ];
  } else {
    if (!builtin?.disabled) return;
    next = editors.map((e) => (isBuiltinEditor(e) ? { widgetNamespace: e.widgetNamespace, widgetId: e.widgetId } : e));
  }
  await sdk.cma.editorInterface.update({ contentTypeId }, { ...ei, editors: next } as typeof ei);
};

interface FieldWithValidations {
  validations?: { in?: (string | number)[] }[];
  items?: { validations?: { in?: (string | number)[] }[] };
}

/** Valeurs prédéfinies d'un champ : validation `in` du champ, ou de ses éléments pour une liste. */
const predefinedValues = (field: FieldWithValidations): ComparableValue[] | undefined => {
  const validations = [...(field.validations ?? []), ...(field.items?.validations ?? [])];
  return validations.find((v) => v.in?.length)?.in;
};

/** Option correspondant à une valeur, sans tenir compte de la casse (comme le moteur). */
const findOption = (options: ComparableValue[], value: unknown) => {
  const normalize = (v: unknown) => String(v ?? '').trim().toLowerCase();
  return options.find((o) => normalize(o) === normalize(value));
};

const newRuleId = () => `rule-${Math.random().toString(36).slice(2, 8)}`;

/** Une règle est « simple » si sa condition est une condition seule ou un groupe plat. */
const isSimpleRule = (rule: Rule) =>
  !isGroup(rule.when) || rule.when.conditions.every((c) => !isGroup(c));

const toFlatGroup = (rule: Rule): ConditionGroup =>
  isGroup(rule.when) ? rule.when : { combinator: 'and', conditions: [rule.when] };

/** Stocke une condition seule sous sa forme courte, sinon le groupe. */
const fromFlatGroup = (group: ConditionGroup) =>
  group.conditions.length === 1 ? group.conditions[0] : group;

// ---------------------------------------------------------------------------

const ConditionRow = ({
  condition,
  fields,
  onChange,
  onRemove,
}: {
  condition: Condition;
  fields: CtField[];
  onChange: (c: Condition) => void;
  onRemove?: () => void;
}) => {
  const needsValue = !VALUELESS_OPERATORS.includes(condition.operator);
  const options = fields.find((f) => f.id === condition.field)?.options;
  const value = String(condition.value ?? '');
  const selectedOption = options && findOption(options, value);
  return (
    <Flex gap="spacingS" alignItems="center">
      <Select
        value={condition.field}
        onChange={(e) => {
          const next: Condition = { ...condition, field: e.target.value };
          // Une valeur absente de la liste du nouveau champ n'a plus de sens.
          const nextOptions = fields.find((f) => f.id === next.field)?.options;
          if (nextOptions && next.value !== undefined) next.value = findOption(nextOptions, next.value) ?? '';
          onChange(next);
        }}
        aria-label={t('config.watchedField')}
      >
        <Select.Option value="">{t('config.chooseField')}</Select.Option>
        {fields.map((f) => (
          <Select.Option key={f.id} value={f.id}>
            {f.name}
          </Select.Option>
        ))}
      </Select>
      <Select
        value={condition.operator}
        onChange={(e) => {
          const operator = e.target.value as Operator;
          const next: Condition = { ...condition, operator };
          if (VALUELESS_OPERATORS.includes(operator)) delete next.value;
          else if (next.value === undefined) next.value = '';
          onChange(next);
        }}
        aria-label={t('config.operator')}
      >
        {OPERATORS.map((op) => (
          <Select.Option key={op} value={op}>
            {operatorLabel(op)}
          </Select.Option>
        ))}
      </Select>
      {needsValue && options && (
        <Select
          value={String(selectedOption ?? value)}
          onChange={(e) =>
            onChange({ ...condition, value: options.find((o) => String(o) === e.target.value) ?? e.target.value })
          }
          aria-label={t('config.value')}
        >
          <Select.Option value="">{t('config.choose')}</Select.Option>
          {/* Valeur existante hors liste (règle en JSON ou migration, liste modifiée) : conservée. */}
          {value && selectedOption === undefined && <Select.Option value={value}>{value}</Select.Option>}
          {options.map((o) => (
            <Select.Option key={String(o)} value={String(o)}>
              {String(o)}
            </Select.Option>
          ))}
        </Select>
      )}
      {needsValue && !options && (
        <TextInput
          value={value}
          onChange={(e) => onChange({ ...condition, value: e.target.value })}
          placeholder={t('config.value')}
          aria-label={t('config.value')}
        />
      )}
      {onRemove && (
        <Button variant="transparent" size="small" onClick={onRemove}>
          {t('config.remove')}
        </Button>
      )}
    </Flex>
  );
};

const RuleEditor = ({
  rule,
  fields,
  onChange,
  onRemove,
}: {
  rule: Rule;
  fields: CtField[];
  onChange: (r: Rule) => void;
  onRemove: () => void;
}) => {
  const [jsonMode, setJsonMode] = useState(!isSimpleRule(rule));
  const [jsonDraft, setJsonDraft] = useState(JSON.stringify(rule.when, null, 2));
  const [jsonError, setJsonError] = useState<string | null>(null);
  const group = toFlatGroup(rule);

  const updateGroup = (next: ConditionGroup) => onChange({ ...rule, when: fromFlatGroup(next) });
  const enabled = isRuleEnabled(rule);
  // L'id fait partie de la clé React de la carte : il n'est appliqué qu'à la sortie du champ.
  const [idDraft, setIdDraft] = useState(rule.id);
  const commitId = () => {
    const id = idDraft.trim();
    if (id && id !== rule.id) onChange({ ...rule, id });
    else setIdDraft(rule.id);
  };

  return (
    <Card padding="default">
      <Stack flexDirection="column" alignItems="stretch" spacing="spacingM">
        <Flex justifyContent="space-between" alignItems="center" gap="spacingS">
          <Flex alignItems="center" gap="spacingS">
            <Text fontWeight="fontWeightDemiBold" className={styles.mono}>
              {rule.id}
            </Text>
            <Badge variant={enabled ? 'positive' : 'secondary'}>
              {enabled ? t('config.ruleEnabled') : t('config.ruleDisabled')}
            </Badge>
          </Flex>
          <Flex alignItems="center" gap="spacingS">
            <Button
              size="small"
              variant="transparent"
              isDisabled={jsonMode && !isSimpleRule(rule)}
              onClick={() => {
                if (!jsonMode) setJsonDraft(JSON.stringify(rule.when, null, 2));
                setJsonMode(!jsonMode);
              }}
            >
              {jsonMode ? t('config.backToForm') : t('config.editJson')}
            </Button>
            <IconButton
              variant="secondary"
              size="small"
              icon={<TrashSimpleIcon color={tokens.red600} />}
              aria-label={t('config.deleteRule')}
              withTooltip
              tooltipProps={{ content: t('config.deleteRule'), placement: 'top' }}
              onClick={onRemove}
            />
            <Switch
              aria-label={t('config.ruleEnabled')}
              isChecked={enabled}
              onChange={(e) => {
                // Active = champ absent, pour garder le JSON des règles existantes inchangé.
                const next = { ...rule };
                if (e.target.checked) delete next.enabled;
                else next.enabled = false;
                onChange(next);
              }}
            />
          </Flex>
        </Flex>

        <Stack
          flexDirection="column"
          alignItems="stretch"
          spacing="spacingM"
          className={enabled ? undefined : styles.disabledBody}
        >
          <Flex gap="spacingM" alignItems="flex-start">
            <FormControl marginBottom="none" style={{ flex: '0 0 260px' }}>
              <FormControl.Label>{t('config.ruleId')}</FormControl.Label>
              <TextInput
                className={styles.mono}
                value={idDraft}
                onChange={(e) => setIdDraft(e.target.value)}
                onBlur={commitId}
                onKeyDown={(e) => e.key === 'Enter' && commitId()}
              />
              <FormControl.HelpText>{t('config.ruleIdHelp')}</FormControl.HelpText>
            </FormControl>
            <FormControl marginBottom="none" style={{ flex: 1 }}>
              <FormControl.Label>{t('config.ruleDescription')}</FormControl.Label>
              <TextInput
                value={rule.description ?? ''}
                placeholder={t('config.ruleDescriptionPlaceholder')}
                onChange={(e) => {
                  const next: Rule = { ...rule, description: e.target.value };
                  if (!e.target.value) delete next.description;
                  onChange(next);
                }}
              />
            </FormControl>
          </Flex>

          <FormControl marginBottom="none">
            <FormControl.Label>{t('config.targetFields')}</FormControl.Label>
            <Flex gap="spacingM" flexWrap="wrap">
              {fields.map((f) => (
                <Checkbox
                  key={f.id}
                  isChecked={rule.targetFields.includes(f.id)}
                  onChange={(e) =>
                    onChange({
                      ...rule,
                      targetFields: e.target.checked
                        ? [...rule.targetFields, f.id]
                        : rule.targetFields.filter((id) => id !== f.id),
                    })
                  }
                >
                  {f.name}
                </Checkbox>
              ))}
            </Flex>
          </FormControl>

          <Flex gap="spacingS" alignItems="center">
            <Select
              value={rule.effect}
              onChange={(e) => onChange({ ...rule, effect: e.target.value as Rule['effect'] })}
              aria-label={t('config.effect')}
            >
              <Select.Option value="show">{t('config.effect.show')}</Select.Option>
              <Select.Option value="hide">{t('config.effect.hide')}</Select.Option>
            </Select>
            {!jsonMode && group.conditions.length > 1 && (
              <Select
                value={group.combinator}
                onChange={(e) => updateGroup({ ...group, combinator: e.target.value as 'and' | 'or' })}
                aria-label={t('config.combinator')}
              >
                <Select.Option value="and">{t('config.combinator.and')}</Select.Option>
                <Select.Option value="or">{t('config.combinator.or')}</Select.Option>
              </Select>
            )}
          </Flex>

          {jsonMode ? (
            <FormControl isInvalid={!!jsonError} marginBottom="none">
              <FormControl.Label>{t('config.jsonLabel')}</FormControl.Label>
              <Textarea
                className={styles.mono}
                rows={10}
                value={jsonDraft}
                onChange={(e) => {
                  setJsonDraft(e.target.value);
                  try {
                    const when = JSON.parse(e.target.value);
                    setJsonError(null);
                    onChange({ ...rule, when });
                  } catch {
                    setJsonError(t('config.invalidJson'));
                  }
                }}
              />
              {jsonError && <FormControl.ValidationMessage>{jsonError}</FormControl.ValidationMessage>}
            </FormControl>
          ) : (
            <Stack flexDirection="column" alignItems="flex-start" spacing="spacingXs">
              {group.conditions.map((c, i) => (
                <ConditionRow
                  key={i}
                  condition={c as Condition}
                  fields={fields}
                  onChange={(next) =>
                    updateGroup({ ...group, conditions: group.conditions.map((x, j) => (j === i ? next : x)) })
                  }
                  onRemove={
                    group.conditions.length > 1
                      ? () => updateGroup({ ...group, conditions: group.conditions.filter((_, j) => j !== i) })
                      : undefined
                  }
                />
              ))}
            </Stack>
          )}

          <Flex gap="spacingS" alignItems="center" flexWrap="wrap">
            {!jsonMode && (
              <Button
                size="small"
                onClick={() =>
                  updateGroup({ ...group, conditions: [...group.conditions, { field: '', operator: 'isFilled' }] })
                }
              >
                {t('config.addCondition')}
              </Button>
            )}
            <Checkbox
              isChecked={!!rule.clearWhenHidden}
              onChange={(e) => onChange({ ...rule, clearWhenHidden: e.target.checked || undefined })}
            >
              {t('config.clearWhenHidden')}
            </Checkbox>
          </Flex>
        </Stack>
      </Stack>
    </Card>
  );
};

// ---------------------------------------------------------------------------

const ConfigScreen = () => {
  const sdk = useSDK<ConfigAppSDK>();
  const [rulesByContentType, setRules] = useState<RulesByContentType>({});
  const [contentTypes, setContentTypes] = useState<CtInfo[] | null>(null);
  const [toAdd, setToAdd] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  // Content types avec règles au chargement et au dernier enregistrement (pour l'onglet « Editor » standard).
  const initialCts = useRef<string[]>([]);
  const savedCts = useRef<string[]>([]);

  const ctById = useMemo(
    () => Object.fromEntries((contentTypes ?? []).map((ct) => [ct.id, ct])),
    [contentTypes]
  );

  const errorsByCt = useMemo(() => {
    const out: Record<string, string[]> = {};
    for (const [ctId, rules] of Object.entries(rulesByContentType)) {
      const ct = ctById[ctId];
      const errors = validateRules(rules, ct?.fields.map((f) => f.id));
      if (!ct) errors.unshift(t('config.unknownContentType', { id: ctId }));
      if (errors.length) out[ctId] = errors;
    }
    return out;
  }, [rulesByContentType, ctById]);

  const onConfigure = useCallback(async () => {
    const invalid = Object.keys(errorsByCt);
    if (invalid.length) {
      sdk.notifier.error(t('config.invalidRulesFor', { list: invalid.join(', ') }));
      return false;
    }
    const cleaned: RulesByContentType = {};
    for (const [ctId, rules] of Object.entries(rulesByContentType)) if (rules.length) cleaned[ctId] = rules;

    // L'éditeur de l'app devient l'éditeur par défaut des content types qui ont des règles.
    const EditorInterface: Record<string, { editors: { position: number } }> = {};
    Object.keys(cleaned).forEach((ctId) => (EditorInterface[ctId] = { editors: { position: 0 } }));

    const parameters: AppInstallationParameters = { version: RULES_FORMAT_VERSION, rulesByContentType: cleaned };
    savedCts.current = Object.keys(cleaned);
    return { parameters, targetState: { EditorInterface } };
  }, [errorsByCt, rulesByContentType, sdk]);

  useEffect(() => {
    sdk.app.onConfigure(() => onConfigure());
  }, [sdk, onConfigure]);

  // Après l'enregistrement : l'éditeur standard est désactivé sur les content types avec règles
  // (sinon l'onglet « Editor » les ignore) et réactivé sur ceux qui n'en ont plus.
  useEffect(() => {
    sdk.app.onConfigurationCompleted?.(async (err) => {
      if (err) return;
      const withRules = savedCts.current;
      const withoutRules = initialCts.current.filter((id) => !withRules.includes(id));
      const failed: string[] = [];
      for (const contentTypeId of [...withRules, ...withoutRules]) {
        try {
          await syncDefaultEditor(sdk, contentTypeId, withRules.includes(contentTypeId));
        } catch {
          failed.push(contentTypeId);
        }
      }
      initialCts.current = withRules;
      if (failed.length) sdk.notifier.warning(t('config.editorUpdateFailed', { list: failed.join(', ') }));
    });
  }, [sdk]);

  useEffect(() => {
    (async () => {
      const current = await sdk.app.getParameters();
      const initial = readParameters(current).rulesByContentType;
      initialCts.current = Object.keys(initial);
      setRules(initial);
      const { items } = await sdk.cma.contentType.getMany({ query: { limit: 1000 } });
      setContentTypes(
        items
          .map((ct) => ({
            id: ct.sys.id,
            name: ct.name,
            fields: ct.fields.filter((f) => !f.omitted).map((f) => ({ id: f.id, name: f.name, options: predefinedValues(f) })),
          }))
          .sort((a, b) => a.name.localeCompare(b.name))
      );
      sdk.app.setReady();
    })();
  }, [sdk]);

  const updateCt = (ctId: string, rules: Rule[]) => setRules((prev) => ({ ...prev, [ctId]: rules }));

  if (!contentTypes) {
    return (
      <Flex justifyContent="center" marginTop="spacing2Xl">
        <Spinner />
      </Flex>
    );
  }

  const configured = Object.keys(rulesByContentType).sort((a, b) =>
    (ctById[a]?.name ?? a).localeCompare(ctById[b]?.name ?? b)
  );
  const available = contentTypes.filter((ct) => !configured.includes(ct.id));
  const currentId = selected && configured.includes(selected) ? selected : configured[0] ?? null;

  const removeCt = (ctId: string) =>
    setRules((prev) => {
      const next = { ...prev };
      delete next[ctId];
      return next;
    });

  const confirmRemoveRule = async (ctId: string, rule: Rule, index: number) => {
    const confirmed = await sdk.dialogs.openConfirm({
      title: t('config.deleteRuleTitle'),
      message: t('config.deleteRuleMessage', { id: rule.id }),
      intent: 'negative',
      confirmLabel: t('config.deleteRule'),
      cancelLabel: t('config.cancel'),
    });
    if (confirmed) updateCt(ctId, rulesByContentType[ctId].filter((_, j) => j !== index));
  };

  const renderDetail = (ctId: string) => {
    const ct = ctById[ctId];
    const rules = rulesByContentType[ctId];
    const fields = ct?.fields ?? [];
    return (
      <Box>
        <Flex alignItems="center" gap="spacingS" marginBottom="spacingM">
          <Heading as="h2" marginBottom="none">
            {ct?.name ?? ctId}
          </Heading>
          <Badge variant="secondary">{ctId}</Badge>
          <Badge variant={rules.length ? 'primary' : 'warning'}>
            {tPlural('config.ruleCount', rules.length)}
          </Badge>
          <Box style={{ marginLeft: 'auto' }}>
            <Button
              variant="primary"
              size="small"
              onClick={() =>
                updateCt(ctId, [
                  ...rules,
                  {
                    id: newRuleId(),
                    targetFields: [],
                    effect: 'show',
                    when: { field: '', operator: 'isFilled' },
                    clearWhenHidden: true,
                  },
                ])
              }
            >
              {t('config.addRule')}
            </Button>
          </Box>
        </Flex>
        {errorsByCt[ctId] && (
          <Note variant="negative" style={{ marginBottom: '12px' }}>
            {errorsByCt[ctId].map((e) => (
              <div key={e}>{e}</div>
            ))}
          </Note>
        )}
        {rules.length === 0 && (
          <Paragraph fontColor="gray600">{t('config.noRules')}</Paragraph>
        )}
        <Stack flexDirection="column" alignItems="stretch" spacing="spacingS">
          {rules.map((rule, i) => (
            <RuleEditor
              key={ctId + rule.id + i}
              rule={rule}
              fields={fields}
              onChange={(next) => updateCt(ctId, rules.map((r, j) => (j === i ? next : r)))}
              onRemove={() => confirmRemoveRule(ctId, rule, i)}
            />
          ))}
        </Stack>
        {rules.length === 0 && (
          <Flex marginTop="spacingS">
            <Button size="small" variant="transparent" onClick={() => removeCt(ctId)}>
              {t('config.removeContentType')}
            </Button>
          </Flex>
        )}
      </Box>
    );
  };

  return (
    <Box className={styles.page}>
      <Heading as="h1">{t('config.title')}</Heading>
      <Paragraph>{t('config.intro')}</Paragraph>

      <Flex gap="spacingXl" alignItems="flex-start" marginTop="spacingL">
        <Box as="aside" className={styles.sidebar}>
          <FormControl marginBottom="spacingL">
            <FormControl.Label>{t('config.addRulesTo')}</FormControl.Label>
            <Stack flexDirection="column" alignItems="stretch" spacing="spacingXs">
              <Select value={toAdd} onChange={(e) => setToAdd(e.target.value)} aria-label={t('config.contentTypeToAdd')}>
                <Select.Option value="">{t('config.choose')}</Select.Option>
                {available.map((ct) => (
                  <Select.Option key={ct.id} value={ct.id}>
                    {ct.name} ({ct.id})
                  </Select.Option>
                ))}
              </Select>
              <Button
                variant="primary"
                size="small"
                isFullWidth
                isDisabled={!toAdd}
                onClick={() => {
                  updateCt(toAdd, []);
                  setSelected(toAdd);
                  setToAdd('');
                }}
              >
                {t('config.add')}
              </Button>
            </Stack>
          </FormControl>

          <Text as="p" fontWeight="fontWeightDemiBold" fontColor="gray700" marginBottom="spacingXs">
            {t('config.contentTypesWithRules')}
          </Text>
          {configured.length === 0 ? (
            <Text fontColor="gray600">{t('config.noneYet')}</Text>
          ) : (
            <NavList aria-label={t('config.contentTypesWithRules')}>
              {configured.map((ctId) => {
                const count = rulesByContentType[ctId].length;
                return (
                  <NavList.Item
                    key={ctId}
                    as="button"
                    isActive={ctId === currentId}
                    onClick={() => setSelected(ctId)}
                  >
                    <Flex justifyContent="space-between" alignItems="center" gap="spacingXs" fullWidth>
                      <span>{ctById[ctId]?.name ?? ctId}</span>
                      <Badge variant={errorsByCt[ctId] ? 'negative' : count ? 'secondary' : 'warning'}>
                        {errorsByCt[ctId] ? '!' : count}
                      </Badge>
                    </Flex>
                  </NavList.Item>
                );
              })}
            </NavList>
          )}
        </Box>

        <Box className={styles.content}>
          {currentId ? (
            renderDetail(currentId)
          ) : (
            <Note>{t('config.getStarted')}</Note>
          )}
        </Box>
      </Flex>
    </Box>
  );
};

export default ConfigScreen;
