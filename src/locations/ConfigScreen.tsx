import { useCallback, useEffect, useMemo, useState } from 'react';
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
  Note,
  Paragraph,
  Select,
  Spinner,
  Stack,
  Text,
  TextInput,
  Textarea,
} from '@contentful/f36-components';
import { css } from '@emotion/css';
import { useSDK } from '@contentful/react-apps-toolkit';
import {
  AppInstallationParameters,
  Condition,
  ConditionGroup,
  isGroup,
  Operator,
  OPERATORS,
  Rule,
  RULES_FORMAT_VERSION,
  RulesByContentType,
  VALUELESS_OPERATORS,
} from '../rules/types';
import { describeCondition, readParameters, validateRules } from '../rules/validate';

interface CtField {
  id: string;
  name: string;
}
interface CtInfo {
  id: string;
  name: string;
  fields: CtField[];
}

const OPERATOR_LABELS: Record<Operator, string> = {
  isFilled: 'est rempli',
  isEmpty: 'est vide',
  equals: 'vaut',
  notEquals: 'ne vaut pas',
  contains: 'contient',
  notContains: 'ne contient pas',
};

const styles = {
  page: css({ margin: '48px auto', maxWidth: '960px', padding: '0 24px' }),
  mono: css({ fontFamily: 'monospace', fontSize: '13px' }),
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
  return (
    <Flex gap="spacingS" alignItems="center">
      <Select
        value={condition.field}
        onChange={(e) => onChange({ ...condition, field: e.target.value })}
        aria-label="Champ observé"
      >
        <Select.Option value="">Choisir un champ…</Select.Option>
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
        aria-label="Opérateur"
      >
        {OPERATORS.map((op) => (
          <Select.Option key={op} value={op}>
            {OPERATOR_LABELS[op]}
          </Select.Option>
        ))}
      </Select>
      {needsValue && (
        <TextInput
          value={String(condition.value ?? '')}
          onChange={(e) => onChange({ ...condition, value: e.target.value })}
          placeholder="Valeur"
          aria-label="Valeur"
        />
      )}
      {onRemove && (
        <Button variant="transparent" size="small" onClick={onRemove}>
          Retirer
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

  return (
    <Card padding="default">
      <Stack flexDirection="column" alignItems="stretch" spacing="spacingM">
        <Flex justifyContent="space-between" alignItems="center">
          <Text fontWeight="fontWeightDemiBold" className={styles.mono}>
            {rule.id}
          </Text>
          <Button variant="negative" size="small" onClick={onRemove}>
            Supprimer la règle
          </Button>
        </Flex>

        <FormControl marginBottom="none">
          <FormControl.Label>Champs concernés</FormControl.Label>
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
            aria-label="Effet"
          >
            <Select.Option value="show">Afficher seulement si</Select.Option>
            <Select.Option value="hide">Masquer si</Select.Option>
          </Select>
          {!jsonMode && group.conditions.length > 1 && (
            <Select
              value={group.combinator}
              onChange={(e) => updateGroup({ ...group, combinator: e.target.value as 'and' | 'or' })}
              aria-label="Combinaison"
            >
              <Select.Option value="and">toutes les conditions (ET)</Select.Option>
              <Select.Option value="or">au moins une condition (OU)</Select.Option>
            </Select>
          )}
        </Flex>

        {jsonMode ? (
          <FormControl isInvalid={!!jsonError} marginBottom="none">
            <FormControl.Label>Condition (JSON, groupes ET/OU imbriqués)</FormControl.Label>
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
                  setJsonError('JSON invalide');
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
              Ajouter une condition
            </Button>
          )}
          <Button
            size="small"
            variant="transparent"
            isDisabled={jsonMode && !isSimpleRule(rule)}
            onClick={() => {
              if (!jsonMode) setJsonDraft(JSON.stringify(rule.when, null, 2));
              setJsonMode(!jsonMode);
            }}
          >
            {jsonMode ? 'Revenir au formulaire' : 'Éditer en JSON'}
          </Button>
          <Checkbox
            isChecked={!!rule.clearWhenHidden}
            onChange={(e) => onChange({ ...rule, clearWhenHidden: e.target.checked || undefined })}
          >
            Vider la valeur quand le champ est masqué
          </Checkbox>
        </Flex>
        <Text fontColor="gray600">Résumé : {describeCondition(rule.when)}</Text>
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

  const ctById = useMemo(
    () => Object.fromEntries((contentTypes ?? []).map((ct) => [ct.id, ct])),
    [contentTypes]
  );

  const errorsByCt = useMemo(() => {
    const out: Record<string, string[]> = {};
    for (const [ctId, rules] of Object.entries(rulesByContentType)) {
      const ct = ctById[ctId];
      const errors = validateRules(rules, ct?.fields.map((f) => f.id));
      if (!ct) errors.unshift(`Le content type « ${ctId} » n'existe pas dans cet environnement.`);
      if (errors.length) out[ctId] = errors;
    }
    return out;
  }, [rulesByContentType, ctById]);

  const onConfigure = useCallback(async () => {
    const invalid = Object.keys(errorsByCt);
    if (invalid.length) {
      sdk.notifier.error(`Règles invalides pour : ${invalid.join(', ')}. Corrige-les avant d'enregistrer.`);
      return false;
    }
    const cleaned: RulesByContentType = {};
    for (const [ctId, rules] of Object.entries(rulesByContentType)) if (rules.length) cleaned[ctId] = rules;

    // L'éditeur de l'app devient l'éditeur par défaut des content types qui ont des règles.
    const EditorInterface: Record<string, { editors: { position: number } }> = {};
    Object.keys(cleaned).forEach((ctId) => (EditorInterface[ctId] = { editors: { position: 0 } }));

    const parameters: AppInstallationParameters = { version: RULES_FORMAT_VERSION, rulesByContentType: cleaned };
    return { parameters, targetState: { EditorInterface } };
  }, [errorsByCt, rulesByContentType, sdk]);

  useEffect(() => {
    sdk.app.onConfigure(() => onConfigure());
  }, [sdk, onConfigure]);

  useEffect(() => {
    (async () => {
      const current = await sdk.app.getParameters();
      setRules(readParameters(current).rulesByContentType);
      const { items } = await sdk.cma.contentType.getMany({ query: { limit: 1000 } });
      setContentTypes(
        items
          .map((ct) => ({
            id: ct.sys.id,
            name: ct.name,
            fields: ct.fields.filter((f) => !f.omitted).map((f) => ({ id: f.id, name: f.name })),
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

  const configured = Object.keys(rulesByContentType);
  const available = contentTypes.filter((ct) => !configured.includes(ct.id));

  return (
    <Box className={styles.page}>
      <Heading as="h1">Rendu conditionnel des champs</Heading>
      <Paragraph>
        Définis, pour chaque content type, quels champs s'affichent selon la valeur d'autres champs. L'éditeur
        d'entrée de l'app est activé automatiquement sur les content types qui ont au moins une règle. Clique sur
        « Save » en haut à droite pour enregistrer.
      </Paragraph>

      <Stack flexDirection="column" alignItems="stretch" spacing="spacingXl" marginTop="spacingL">
        {configured.map((ctId) => {
          const ct = ctById[ctId];
          const rules = rulesByContentType[ctId];
          const fields = ct?.fields ?? [];
          return (
            <Box key={ctId}>
              <Flex alignItems="center" gap="spacingS" marginBottom="spacingS">
                <Heading as="h2" marginBottom="none">
                  {ct?.name ?? ctId}
                </Heading>
                <Badge variant="secondary">{ctId}</Badge>
                <Badge variant={rules.length ? 'primary' : 'warning'}>
                  {rules.length} règle{rules.length > 1 ? 's' : ''}
                </Badge>
              </Flex>
              {errorsByCt[ctId] && (
                <Note variant="negative" style={{ marginBottom: '12px' }}>
                  {errorsByCt[ctId].map((e) => (
                    <div key={e}>{e}</div>
                  ))}
                </Note>
              )}
              <Stack flexDirection="column" alignItems="stretch" spacing="spacingS">
                {rules.map((rule, i) => (
                  <RuleEditor
                    key={rule.id + i}
                    rule={rule}
                    fields={fields}
                    onChange={(next) => updateCt(ctId, rules.map((r, j) => (j === i ? next : r)))}
                    onRemove={() => updateCt(ctId, rules.filter((_, j) => j !== i))}
                  />
                ))}
              </Stack>
              <Flex gap="spacingS" marginTop="spacingS">
                <Button
                  size="small"
                  onClick={() =>
                    updateCt(ctId, [
                      ...rules,
                      {
                        id: newRuleId(),
                        targetFields: [],
                        effect: 'show',
                        when: { field: '', operator: 'isFilled' },
                      },
                    ])
                  }
                >
                  Ajouter une règle
                </Button>
                {rules.length === 0 && (
                  <Button
                    size="small"
                    variant="transparent"
                    onClick={() =>
                      setRules((prev) => {
                        const next = { ...prev };
                        delete next[ctId];
                        return next;
                      })
                    }
                  >
                    Retirer ce content type
                  </Button>
                )}
              </Flex>
            </Box>
          );
        })}

        <Card>
          <FormControl marginBottom="none">
            <FormControl.Label>Ajouter des règles à un content type</FormControl.Label>
            <Flex gap="spacingS">
              <Select value={toAdd} onChange={(e) => setToAdd(e.target.value)}>
                <Select.Option value="">Choisir…</Select.Option>
                {available.map((ct) => (
                  <Select.Option key={ct.id} value={ct.id}>
                    {ct.name} ({ct.id})
                  </Select.Option>
                ))}
              </Select>
              <Button
                variant="primary"
                isDisabled={!toAdd}
                onClick={() => {
                  updateCt(toAdd, []);
                  setToAdd('');
                }}
              >
                Ajouter
              </Button>
            </Flex>
          </FormControl>
        </Card>
      </Stack>
    </Box>
  );
};

export default ConfigScreen;
