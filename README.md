# Editor (CF) — conditional field rendering for Contentful

A Contentful app (React, TypeScript, Forma 36) that shows or hides fields in the entry editor depending on the values of other fields of the same entry.

Example: on the `product` content type, the `link` field is only shown once `linkLabel` is filled in.

Rules can be managed in two ways, which write to the same place:

- **In the Contentful web app**, on the app's configuration screen (menu **Apps → Conditional rendering**).
- **From code**, in a `contentful-migration` script run with `npm run migrate` (see [Rules in migrations](#rules-in-migrations)).

---

## Table of contents

1. [How it works](#how-it-works)
2. [Prerequisites](#prerequisites)
3. [Local setup and build](#local-setup-and-build)
4. [Credentials and the `.env` file](#credentials-and-the-env-file)
5. [Installing the app on Contentful](#installing-the-app-on-contentful)
6. [Using the app in the Contentful web app](#using-the-app-in-the-contentful-web-app)
7. [Rule format reference](#rule-format-reference)
8. [Operators and field types](#operators-and-field-types)
9. [Rules in migrations](#rules-in-migrations)
10. [Migration examples: one per case](#migration-examples-one-per-case)
11. [Commands reference](#commands-reference)
12. [Project structure](#project-structure)
13. [Troubleshooting](#troubleshooting)

---

## How it works

The app uses three Contentful app locations:

| Location | What it does |
| --- | --- |
| `entry-editor` | Replaces the standard entry editor on content types that have rules. It renders every field with Contentful's standard field editors (same widgets and widget settings as the content model) and hides, live, the fields whose rule says they should be hidden. |
| `app-config` | The configuration screen: list content types, add or edit rules with a form (or JSON for nested AND/OR groups), toggle rules on and off. |
| `page` | Adds a **Conditional rendering** entry to the **Apps** menu of the Contentful web app. It simply redirects to the configuration screen. |

**Where rules are stored.** Rules live in the app's **installation parameters**, per environment, indexed by content type ID (`rulesByContentType`). They are not stored in entries or in the content model. Each environment (`master`, `staging`, …) has its own installation and therefore its own rules.

**What a hidden field looks like.** A hidden field is not removed from the page: its label stays visible, greyed out, with a sentence explaining why it is hidden, for example *"This field is hidden because **Link label** is empty"*. Its value is kept unless the rule uses `clearWhenHidden` (see below). Hidden fields are a display feature only: the field still exists in the content model, the Content Delivery API still returns its value, and `required` validations still apply.

**Interface language.** The app follows the Contentful user interface language: English, French or Dutch (English for any other language).

---

## Prerequisites

| Requirement | Why |
| --- | --- |
| **Node.js 22 or later** and npm | `contentful-migration` 5 requires Node ≥ 22. The scripts use the built-in `fetch`. |
| **Contentful CLI** (optional): `npm install -g contentful-cli` | Only to get a token with `contentful login`. You can use a CMA token instead. |
| Contentful **organization** role: Owner, Admin or Developer | To create the app definition and upload the bundle. |
| Contentful **space** role: Admin | To install the app and change the content types' entry editors. |
| A **Content Management API (CMA) token** | Created in Contentful under **Settings → CMA tokens** (personal access token), or obtained with `contentful login`. |

---

## Local setup and build

```bash
git clone <this repository>
cd contentful-plugin-conditional-rendering
npm install

npm run test:ci   # run the test suite once (npm test = watch mode)
npm run build     # production build in ./build
```

To work on the app locally, run `npm start`: it serves the app at `http://localhost:3000`. The app only works **inside Contentful** (opening the URL directly shows nothing useful), so the app definition must point to `http://localhost:3000` while you develop (see [Developing locally](#developing-locally)).

---

## Credentials and the `.env` file

Copy `.env.example` to `.env` (git-ignored) at the root of the repository and fill it in:

```dotenv
# CMA token (Contentful → Settings → CMA tokens). Alternative: `contentful login`.
CONTENTFUL_ACCESS_TOKEN=<cma token>
# Default space and environment for setup / migrate (--space / --env override them).
CONTENTFUL_SPACE_ID=<space id>
CONTENTFUL_ENVIRONMENT_ID=master
# Optional: by default, read from .contentful-app.json (written by npm run setup).
CONTENTFUL_ORG_ID=
CONTENTFUL_APP_DEF_ID=
```

How the scripts use it:

- `npm run setup`, `npm run migrate` and `npm run upload-ci` **load `.env` automatically**. Variables already set in your shell take precedence over the file.
- **Token**, in this order: `CONTENTFUL_MANAGEMENT_TOKEN`, then `CONTENTFUL_ACCESS_TOKEN`, then the token saved by `contentful login` in `~/.contentfulrc.json`.
- **Space / environment**: `--space` / `--env` arguments, then `CONTENTFUL_SPACE_ID` / `CONTENTFUL_ENVIRONMENT_ID`, then `master` for the environment.
- **Organization / app definition** (upload and migrate): `CONTENTFUL_ORG_ID` / `CONTENTFUL_APP_DEF_ID`, then `.contentful-app.json`.
- `npm run upload` (interactive) asks for the values it does not find.

**`.contentful-app.json`** (local, ignored by git) holds the organization ID and the app definition ID. `npm run setup` writes it, and reuses that definition (or the one named by `CONTENTFUL_ORG_ID` / `CONTENTFUL_APP_DEF_ID` in `.env`) when the space belongs to the same organization; in a space of **another organization**, it creates a new definition there and rewrites the file. On a fresh clone, either run `npm run setup` or put both IDs in `.env`.

---

## Installing the app on Contentful

Installing takes four steps: create the app definition, upload the build, install the app on an environment, and make the app the entry editor of the content types that have rules. `npm run setup` does steps 1, 3 and 4; `npm run upload-ci` does step 2.

### Option A: with the scripts (recommended)

```bash
npm install
cp .env.example .env   # then fill it in

# 1, 3, 4. Create (or reuse) the app definition, install it on the environment
#          of .env, and set it as entry editor on the content types that have rules.
npm run setup
#          (or explicitly: npm run setup -- --space <space id> --env <environment>)

# 2. Build and upload the bundle to Contentful's hosting (and activate it).
npm run build
npm run upload-ci
```

What `npm run setup` does, in detail (`scripts/setup.mjs`):

1. **App definition.** If `.contentful-app.json` names a definition of the space's organization, it reuses it and adds any missing location. Otherwise it creates a definition named **Editor (CF)** with the `app-config`, `entry-editor` and `page` locations (the page appears in the **Apps** menu as *Conditional rendering*, path `/`; the entry editor tab keeps the definition name *Editor (CF)*) and a temporary frontend URL `http://localhost:3000`. The definition ID is written to `.contentful-app.json`.
2. **Installation.** It installs the app on `<space>/<env>`, keeping the rules already installed there. With `--rules`, it validates the rules of the file against the content types and merges them by `id` (same logic as `npm run migrate`).
3. **Entry editor.** For each content type that has rules, it puts the app first in the content type's entry editors and **disables the standard "Editor" tab** (otherwise the rules would not apply in that tab).

Options:

| Option | Default | Meaning |
| --- | --- | --- |
| `--space <id>` | `CONTENTFUL_SPACE_ID` | Space ID (required one way or the other) |
| `--env <id>` | `CONTENTFUL_ENVIRONMENT_ID`, else `master` | Environment ID |
| `--rules <file.json>` | none | Adds or replaces (by `id`) the rules of this file; other installed rules are kept. The rules are validated first: nothing is written if one is invalid. The file uses the installation format (`{ "version": 1, "rulesByContentType": { … } }`); deletion markers (`{ "id": "…", "delete": true }`) are accepted. Example file: `rules/kvo6s4nz2k2l.master.json`. |
| `--replace` | off | With `--rules`: first removes **all** rules of the environment, so that the environment ends up with exactly the rules of the file. |
| `--name <name>` | `Editor (CF)` | Name of the app definition, shown as the entry editor tab (only used when the definition is created). |
| `--menu-name <name>` | `Conditional rendering` | Name of the app's entry in the **Apps** menu (only used when the definition is created). |
| `--definition-only` | off | Only creates/updates the app definition, does not install anything. |

To install the app on another environment of the same space (for example `staging`), run `npm run setup` again with `--env staging`. Rules are per environment: copy them with `--rules`, a migration, or the configuration screen.

`npm run upload-ci` (`scripts/upload.mjs`) uploads `./build` as a new bundle of the app definition named in `.contentful-app.json` (or `CONTENTFUL_ORG_ID` / `CONTENTFUL_APP_DEF_ID`) and activates it. Add `-- --comment "text"` to label the bundle. From then on, Contentful serves the app from its own hosting and `http://localhost:3000` is no longer used. Run `npm run build && npm run upload-ci` again after every code change. If you prefer to be prompted for each value, use `npm run upload` instead.

### Option B: by hand in the Contentful web app

1. **Create the app definition.** Organization settings → **Apps** → **Create app**. Name: `Editor (CF)`.
   - **Frontend:** upload the `build` folder (after `npm run build`), or use `http://localhost:3000` while developing.
   - **Locations:** check **App configuration screen**, **Entry editor** and **Page**. For **Page**, enable the navigation item (shown in the main navigation) with the name `Conditional rendering` and path `/`.
   - Save, then copy the organization ID and the **App definition ID** into `.contentful-app.json` (or `CONTENTFUL_ORG_ID` / `CONTENTFUL_APP_DEF_ID` in `.env`): `npm run migrate` and `npm run upload-ci` need them.
2. **Install the app.** In the space, **Apps → Custom apps** (or **Apps → Manage apps**) → *Editor (CF)* → **Install**, choose the environment and authorize the access.
3. **Configure the rules** on the configuration screen (see the next section) and click **Save**. Saving makes *Editor (CF)* the entry editor of the content types that have rules and disables the standard "Editor" tab on them (in which no field would ever be hidden). When a content type no longer has rules, its standard editor is enabled again.

### Developing locally

1. `npm start` (serves the app on `http://localhost:3000`).
2. In Organization settings → Apps → *Editor (CF)*, set the frontend to **Hosted by you**, URL `http://localhost:3000`. A definition freshly created by `npm run setup` already points there until the first upload.
3. Open an entry in Contentful: the app is loaded from your machine, with hot reload.
4. When you are done, `npm run build && npm run upload-ci` to go back to the hosted bundle.

---

## Using the app in the Contentful web app

### Opening the configuration screen

Any of the following:

- Main navigation **Apps → Conditional rendering**,
- **Apps → Manage apps → Editor (CF) → Configure**.

### Adding rules

1. In the left column, under **Add rules to a content type**, choose a content type and click **Add**. Content types that already have rules are listed below, with their number of rules (a red **!** means a rule is invalid).
2. Click **Add a rule**. A rule card appears with:
   - **Affected fields**: check the field(s) the rule shows or hides.
   - **Effect**: *Show only if* (the fields are visible only when the condition is true) or *Hide if* (the fields are hidden when the condition is true).
   - **Condition**: a **watched field**, an **operator** and, for operators that need one, a **value**. If the watched field has predefined values ("Accept only specified values" in the content model, on a text, number or list field), the value is picked from a dropdown of those values. Click **Add a condition** to add more; a **Combination** selector then lets you choose *all conditions (AND)* or *at least one condition (OR)*.
   - **Clear the value when the field is hidden**: checked by default on new rules (see `clearWhenHidden`).
3. Optionally, change the **Rule ID** (generated as `rule-xxxxxx`; give it a readable name if a migration should update it later; the change is applied when you leave the field) and add a **Description**.
4. Click **Save** at the top right of the screen. **Nothing is applied until you save.** Saving also sets *Editor (CF)* as the entry editor of the content types that have rules and disables their standard "Editor" tab (it is re-enabled on content types whose rules are all removed). If a rule is invalid (empty target list, unknown field, missing value, duplicate ID…), the errors are listed above the rules and saving is refused.

### Nested AND/OR groups (JSON mode)

The form handles one level of conditions. For nested groups (for example `A AND (B OR C)`), click **Edit as JSON** on the rule card and type the condition (the `when` part only, see [Rule format reference](#rule-format-reference)). A rule with nested groups always opens in JSON mode; **Back to form** is only available when the condition is flat again. The JSON mode is also where you set the `locale` of a condition.

### Enabling and disabling a rule

Each card has a switch at the top right and a badge **Enabled** / **Disabled**. A disabled rule is kept (and greyed out) but ignored in the entry editor. Switching it off stores `"enabled": false`; switching it back on removes the property. Remember to **Save**.

### Deleting

- A rule: trash icon on the card, then confirm.
- A content type: delete all its rules, then **Remove this content type**.

### What editors see

In the entry editor of a content type with rules:

- Fields are rendered with their usual Contentful editors and appearance settings.
- A hidden field shows its name and the reason it is hidden (one line per rule that hides it). It cannot be edited while hidden.
- Visibility is recomputed instantly when a watched field changes.
- Localized fields follow the locale selector of the entry editor (single or multiple locales).
- The *Show hidden fields* setting of Contentful (fields disabled in the content model) is respected.

---

## Rule format reference

Installation parameters (what `npm run setup --rules` expects, and what the app stores):

```json
{
  "version": 1,
  "rulesByContentType": {
    "product": [
      {
        "id": "link-needs-label",
        "description": "The link is only available when its label is filled in.",
        "targetFields": ["link"],
        "effect": "show",
        "when": { "field": "linkLabel", "operator": "isFilled" }
      }
    ]
  }
}
```

### Rule

| Property | Type | Required | Meaning |
| --- | --- | --- | --- |
| `id` | string | yes | Unique within the content type. Migrations use it to add or replace a rule. |
| `targetFields` | string[] | yes, not empty | Field IDs shown or hidden by the rule. |
| `effect` | `"show"` \| `"hide"` | yes | `show`: targets are visible **only if** `when` is true. `hide`: targets are hidden **when** `when` is true. |
| `when` | condition or group | yes | See below. |
| `clearWhenHidden` | boolean | no (default `false`) | Removes the value of the target fields, in all locales, when they go from visible to hidden while the entry is open in the editor. It does not clear values of entries that are not opened, nor when the entry is opened with the field already hidden. |
| `enabled` | boolean | no (default: enabled) | `false` disables the rule without deleting it. Absent or `true` = enabled. Any other value is rejected. |
| `description` | string | no | Free text for humans, shown and editable on the rule card of the configuration screen. |

A field is hidden as soon as **at least one** enabled rule hides it. Several rules can target the same field.

### Condition

```json
{ "field": "linkLabel", "operator": "equals", "value": "Buy", "locale": "en-US" }
```

| Property | Required | Meaning |
| --- | --- | --- |
| `field` | yes | ID of the watched field, in the same content type. |
| `operator` | yes | `isFilled`, `isEmpty`, `equals`, `notEquals`, `contains`, `notContains`. |
| `value` | for `equals`, `notEquals`, `contains`, `notContains` | String, number or boolean. Ignored by `isFilled` / `isEmpty`. |
| `locale` | no | Locale of the watched field to read. **Default: the space's default locale**, whatever locale the editor is currently editing. |

### Group

```json
{ "combinator": "and", "conditions": [ <condition or group>, ... ] }
```

`combinator` is `"and"` (all conditions true) or `"or"` (at least one true). Groups can be nested at any depth. An empty group (`"conditions": []`) is always true.

### Validation

Rules are validated by the configuration screen (before saving) and by `npm run migrate` (before writing). Validation checks that: each rule has a non-empty, unique `id`; `effect` is `show` or `hide`; `targetFields` is a non-empty array of existing fields; every condition uses an existing field and a known operator; operators that need a `value` have one; `combinator` is `and` or `or` and `conditions` is an array; `enabled`, if present, is a boolean. `npm run setup --rules` uses the same validation as `npm run migrate`.

---

## Operators and field types

| Operator | Needs `value` | True when… |
| --- | --- | --- |
| `isFilled` | no | the field has a value (see "empty" below). |
| `isEmpty` | no | the field has no value. |
| `equals` | yes | the field's value equals `value`. |
| `notEquals` | yes | the field's value does not equal `value` (true when the field is empty). |
| `contains` | yes | the text contains `value`, or the list contains an item equal to `value`. |
| `notContains` | yes | the opposite of `contains` (true when the field is empty). |

**What counts as empty:** no value, a string with only spaces, an empty list, an empty object, a Rich Text document with no text and no embedded entry/asset/horizontal rule. `0` and `false` are **values** (a Boolean field set to "No" is filled).

**How values are compared:**

| Contentful field type | `isFilled` / `isEmpty` | `equals` / `notEquals` | `contains` / `notContains` |
| --- | --- | --- | --- |
| Short text (`Symbol`), Long text (`Text`) | ✅ | Case-insensitive, surrounding spaces ignored. `"Buy"` matches `" buy "`. | Case-insensitive substring. |
| Integer, Decimal number | ✅ | Number or numeric string: `3` and `"3"` both match `3`. | ❌ always false |
| Boolean | ✅ (`false` is filled) | `true` / `false`, or `"true"` / `"false"`. | ❌ always false |
| Date & time | ✅ | Exact match on the stored ISO string (e.g. `"2026-12-24"` for a date-only field, `"2026-12-24T10:00+01:00"` with time). | Substring of the ISO string, e.g. `"2026-12"` for "in December 2026". |
| List of short texts (`Array` of `Symbol`) | ✅ (empty list = empty) | ❌ always false: use `contains`. | One item equals `value` (case-insensitive). |
| Reference, single (entry or media) | ✅ | ID of the linked entry/asset (`"3x9Ab…"`, case-sensitive). | ❌ always false |
| References, many / media, many | ✅ | ❌ always false: use `contains`. | One linked entry/asset has the ID `value`. |
| Rich Text | ✅ (no text = empty) | ❌ always false | ❌ always false |
| Location, JSON object | ✅ | ❌ always false | ❌ always false |

"❌ always false" means the condition is always false (so `notEquals` / `notContains` are always true): don't use these combinations.

---

## Rules in migrations

Rules can be versioned with the content model, in the same file as a [`contentful-migration`](https://github.com/contentful/contentful-migration) migration. The helper `migrations/lib/conditional-rules.js` attaches rules to a migration function, and `npm run migrate` applies them **after** the migration has succeeded.

```js
// migrations/0002-my-change.js
const { withConditionalRules, showWhenFilled } = require('./lib/conditional-rules');

module.exports = withConditionalRules(
  // 1. A normal contentful-migration function.
  function (migration) {
    const product = migration.editContentType('product');
    product.createField('secondaryLinkLabel').name('Secondary link label').type('Symbol');
    product.createField('secondaryLink').name('Secondary link').type('Symbol');
  },
  // 2. Rules to write, by content type ID.
  {
    product: [showWhenFilled('secondary-link-needs-label', 'secondaryLink', 'secondaryLinkLabel')],
  }
);
```

Run it:

```bash
npm run migrate -- migrations/0002-my-change.js
# space / environment from .env, or explicitly:
npm run migrate -- --space <space id> --env <environment> migrations/0002-my-change.js
# add --yes to skip the confirmation prompt (CI)
```

A complete, working example is in `migrations/0001-product-secondary-link.js`.

### Helpers

| Helper | What it does |
| --- | --- |
| `withConditionalRules(migrationFn, rulesByContentType)` | Returns the migration function with the rules attached. `rulesByContentType` is `{ "<content type id>": [rule, …], … }`; rules use the [Rule format](#rule-format-reference). |
| `deleteRule(id)` | Marker that deletes the rule `id` from the installation: `{ id, delete: true }`. |
| `showWhenFilled(id, targetFields, field, extra?)` | Shortcut for `{ id, targetFields, effect: 'show', when: { field, operator: 'isFilled' }, ...extra }`. `targetFields` can be a string or an array; `extra` adds or overrides any property (`description`, `clearWhenHidden`, `enabled`…). |
| `applyConditionalRules({ accessToken, spaceId, environmentId, rulesByContentType, appDefinitionId?, replace? })` | What `npm run migrate` and `npm run setup --rules` call; usable from your own Node scripts. |
| `validateRules(rules, fieldIds)` | Returns the list of errors (empty = valid). |

### What `npm run migrate` does

1. Runs the migration with `contentful-migration`: shows the plan and asks for confirmation (unless `--yes`).
2. If the migration is refused or fails, **no rule is written**.
3. Otherwise, for each content type in the rules:
   1. **validates** the rules against the content type's current fields (after the migration). If a rule is invalid, the command stops with the list of errors and writes nothing;
   2. **merges by `id`** with the rules already installed: a rule with the same `id` is replaced as a whole, a new `id` is added, a `deleteRule(id)` removes it, **other rules are kept untouched** (including the ones created in the interface). Running the same migration twice changes nothing;
   3. makes the app the entry editor of the content type if it is not already (and disables the standard editor).

The app must be installed on the target environment first (`npm run setup`), and `.contentful-app.json` (or `CONTENTFUL_APP_DEF_ID`) must name its app definition.

### Why the rules are not written inside the migration function

`contentful-migration` executes the migration function to **build its plan, before** asking for confirmation and before creating the fields. An API call placed in the function body would therefore write the rules even if the migration is refused or fails. That is why rules are declared next to the function and written by `npm run migrate`.

Consequence: if you run the same file with `contentful space migration` (the Contentful CLI) or `npx contentful-migration`, **the fields are migrated but the rules are not written**. Always use `npm run migrate` for files that declare rules.

### Updating, disabling and deleting rules with migrations

- **Update** a rule: write a new migration that declares a rule with the **same `id`** and the full new definition (the old one is replaced, not patched).
- **Disable / re-enable** a rule: same `id` with `enabled: false` / `enabled: true` (see examples 13 and 14).
- **Delete** a rule: `deleteRule('<id>')` (see example 20). Deleting an ID that does not exist does nothing. If a content type has no rule left, it disappears from the configuration screen; the app stays its entry editor (showing every field) until you change it in the content model or save the configuration screen.
- **Rename or delete a watched/target field**: update or disable the rules that use it, otherwise the configuration screen will report them as invalid and refuse to save.
- A migration may contain **only rules**: leave the migration function empty (example 15).

---

## Migration examples: one per case

Each example is a complete migration file. The content types and fields are examples: replace them with yours. In every case the fields used by the rules must exist after the migration runs.

### 1. `isFilled`: show a field only when another one is filled

```js
const { withConditionalRules } = require('./lib/conditional-rules');

module.exports = withConditionalRules(function () {}, {
  product: [
    {
      id: 'link-needs-label',
      targetFields: ['link'],
      effect: 'show',
      when: { field: 'linkLabel', operator: 'isFilled' },
    },
  ],
});
```

Same rule with the shortcut: `showWhenFilled('link-needs-label', 'link', 'linkLabel')`.

### 2. `isEmpty`: hide a field when another one is empty

```js
module.exports = withConditionalRules(function () {}, {
  article: [
    {
      id: 'hide-image-alt-without-image',
      targetFields: ['imageAlt'],
      effect: 'hide',
      when: { field: 'image', operator: 'isEmpty' }, // single media reference
    },
  ],
});
```

### 3. `equals` on a short text (dropdown)

```js
module.exports = withConditionalRules(
  function (migration) {
    const page = migration.editContentType('page');
    page.createField('layout').name('Layout').type('Symbol')
      .validations([{ in: ['default', 'hero', 'video'] }]);
    page.createField('videoUrl').name('Video URL').type('Symbol');
  },
  {
    page: [
      {
        id: 'video-url-for-video-layout',
        targetFields: ['videoUrl'],
        effect: 'show',
        when: { field: 'layout', operator: 'equals', value: 'video' }, // case-insensitive
      },
    ],
  }
);
```

### 4. `notEquals`

```js
module.exports = withConditionalRules(function () {}, {
  page: [
    {
      id: 'subtitle-except-default-layout',
      targetFields: ['subtitle'],
      effect: 'show',
      when: { field: 'layout', operator: 'notEquals', value: 'default' },
    },
  ],
});
```

Note: `notEquals` is also true when `layout` is empty. Combine with `isFilled` in an `and` group to exclude that case (see example 10).

### 5. `equals` on a Boolean field

```js
module.exports = withConditionalRules(function () {}, {
  event: [
    {
      id: 'registration-url-if-registration',
      targetFields: ['registrationUrl', 'registrationDeadline'], // several targets
      effect: 'show',
      when: { field: 'requiresRegistration', operator: 'equals', value: true }, // or "true"
    },
  ],
});
```

### 6. `equals` on a number

```js
module.exports = withConditionalRules(function () {}, {
  product: [
    {
      id: 'hide-discount-reason-at-zero',
      targetFields: ['discountReason'],
      effect: 'hide',
      when: { field: 'discountPercent', operator: 'equals', value: 0 }, // 0 or "0"
    },
  ],
});
```

### 7. `equals` on a single reference (entry or asset ID)

```js
module.exports = withConditionalRules(function () {}, {
  article: [
    {
      id: 'sponsor-fields-for-partner-category',
      targetFields: ['sponsorName', 'sponsorLogo'],
      effect: 'show',
      // ID of the linked entry (visible in its URL in Contentful), case-sensitive.
      when: { field: 'category', operator: 'equals', value: '5KsDBWseXY6QegucYAoacS' },
    },
  ],
});
```

### 8. `contains` / `notContains` on a text

```js
module.exports = withConditionalRules(function () {}, {
  article: [
    {
      id: 'legal-note-when-title-mentions-promo',
      targetFields: ['legalNote'],
      effect: 'show',
      when: { field: 'title', operator: 'contains', value: 'promo' }, // case-insensitive substring
    },
    {
      id: 'hide-external-label-for-internal-links',
      targetFields: ['externalLinkLabel'],
      effect: 'hide',
      when: { field: 'url', operator: 'notContains', value: 'http' },
    },
  ],
});
```

### 9. `contains` on a list (tags / list of short texts, many references)

```js
module.exports = withConditionalRules(function () {}, {
  product: [
    {
      // `tags` is a list of short texts (Array of Symbol): one item equals "new".
      id: 'badge-color-for-new-products',
      targetFields: ['badgeColor'],
      effect: 'show',
      when: { field: 'tags', operator: 'contains', value: 'new' },
    },
    {
      // `relatedProducts` is a list of references: one linked entry has this ID.
      id: 'bundle-price-when-linked-to-starter-kit',
      targetFields: ['bundlePrice'],
      effect: 'show',
      when: { field: 'relatedProducts', operator: 'contains', value: '2rT8xWq1MbL0pK7vYc3HdE' },
    },
  ],
});
```

### 10. `and` group: all conditions must be true

```js
module.exports = withConditionalRules(function () {}, {
  page: [
    {
      id: 'cta-only-for-hero-with-title',
      targetFields: ['ctaLabel', 'ctaUrl'],
      effect: 'show',
      when: {
        combinator: 'and',
        conditions: [
          { field: 'layout', operator: 'equals', value: 'hero' },
          { field: 'heroTitle', operator: 'isFilled' },
        ],
      },
    },
  ],
});
```

### 11. `or` group: at least one condition must be true

```js
module.exports = withConditionalRules(function () {}, {
  page: [
    {
      id: 'hide-sidebar-on-full-width-layouts',
      targetFields: ['sidebar'],
      effect: 'hide',
      when: {
        combinator: 'or',
        conditions: [
          { field: 'layout', operator: 'equals', value: 'hero' },
          { field: 'layout', operator: 'equals', value: 'video' },
        ],
      },
    },
  ],
});
```

### 12. Nested groups: `A AND (B OR C)`

```js
module.exports = withConditionalRules(function () {}, {
  event: [
    {
      id: 'online-access-details',
      targetFields: ['accessCode'],
      effect: 'show',
      when: {
        combinator: 'and',
        conditions: [
          { field: 'requiresRegistration', operator: 'equals', value: true },
          {
            combinator: 'or',
            conditions: [
              { field: 'format', operator: 'equals', value: 'online' },
              { field: 'format', operator: 'equals', value: 'hybrid' },
            ],
          },
        ],
      },
    },
  ],
});
```

In the configuration screen, such a rule opens in JSON mode.

### 13. `enabled: false`: disable a rule without deleting it

```js
// Same id as the existing rule: it is replaced by this disabled version.
module.exports = withConditionalRules(function () {}, {
  product: [
    {
      id: 'link-needs-label',
      targetFields: ['link'],
      effect: 'show',
      when: { field: 'linkLabel', operator: 'isFilled' },
      enabled: false,
    },
  ],
});
```

With the shortcut: `showWhenFilled('link-needs-label', 'link', 'linkLabel', { enabled: false })`. Because the rule is replaced as a whole, repeat its full definition, not only `enabled`.

### 14. Re-enable a disabled rule

Same as example 13 with `enabled: true`, or without the `enabled` property.

### 15. Rules only, no content model change

```js
module.exports = withConditionalRules(
  function () {}, // nothing to migrate: confirm the (empty) plan and the rules are written
  { product: [showWhenFilled('link-needs-label', 'link', 'linkLabel')] }
);
```

### 16. `clearWhenHidden`: empty the field when it becomes hidden

```js
module.exports = withConditionalRules(function () {}, {
  page: [
    {
      id: 'video-url-for-video-layout',
      targetFields: ['videoUrl'],
      effect: 'show',
      when: { field: 'layout', operator: 'equals', value: 'video' },
      clearWhenHidden: true, // switching the layout away from "video" erases the video URL
    },
  ],
});
```

### 17. `locale`: read a specific locale of the watched field

```js
module.exports = withConditionalRules(function () {}, {
  article: [
    {
      id: 'french-summary-needs-french-title',
      targetFields: ['summary'],
      effect: 'show',
      // Without `locale`, the space's default locale is read.
      when: { field: 'title', operator: 'isFilled', locale: 'fr-FR' },
    },
  ],
});
```

### 18. Several rules, several content types, with descriptions

```js
const { withConditionalRules, showWhenFilled } = require('./lib/conditional-rules');

module.exports = withConditionalRules(function () {}, {
  product: [
    showWhenFilled('link-needs-label', 'link', 'linkLabel', {
      description: 'The link is only available when its label is filled in.',
    }),
    showWhenFilled('secondary-link-needs-label', 'secondaryLink', 'secondaryLinkLabel'),
  ],
  article: [
    {
      id: 'hide-image-alt-without-image',
      description: 'No alt text without an image.',
      targetFields: ['imageAlt'],
      effect: 'hide',
      when: { field: 'image', operator: 'isEmpty' },
    },
  ],
});
```

### 19. Create fields and their rule in the same migration

See `migrations/0001-product-secondary-link.js`: it creates `secondaryLinkLabel` and `secondaryLink` on `product`, orders them after `link`, and declares the rule that shows `secondaryLink` only when `secondaryLinkLabel` is filled.

### 20. `deleteRule`: delete a rule

```js
const { withConditionalRules, deleteRule } = require('./lib/conditional-rules');

module.exports = withConditionalRules(
  function (migration) {
    // Typical case: the target field is removed, so its rule goes too.
    const product = migration.editContentType('product');
    product.deleteField('secondaryLink');
  },
  {
    product: [deleteRule('secondary-link-needs-label')],
  }
);
```

The same marker works in a `--rules` file for `npm run setup`: `{ "id": "secondary-link-needs-label", "delete": true }`.

---

## Commands reference

| Command | What it does |
| --- | --- |
| `npm install` | Installs dependencies. |
| `npm start` (or `npm run dev`) | Dev server on `http://localhost:3000`. |
| `npm test` | Tests in watch mode (Vitest). |
| `npm run test:ci` | Tests, single run. |
| `npm run build` | Production build in `./build`. |
| `npm run preview` | Serves the production build locally. |
| `npm run setup -- [--space <id>] [--env master] [--rules <file> [--replace]] [--name <name>] [--definition-only]` | Creates/updates the app definition, installs the app, sets it as entry editor. See [Option A](#option-a-with-the-scripts-recommended). |
| `npm run upload-ci [-- --comment "text"]` | Uploads and activates `./build` for the app definition of `.contentful-app.json` (token from `.env`). |
| `npm run upload` | Same, interactive. |
| `npm run migrate -- [--space <id>] [--env master] <migration file> [--yes]` | Runs a migration, then writes the rules it declares. |
| `npm run create-app-definition`, `npm run add-locations` | Interactive tools from `@contentful/app-scripts` (alternative to `npm run setup`). |

---

## Project structure

```
src/
  App.tsx                     # picks the component for the current location
  locations/
    ConfigScreen.tsx          # configuration screen (app-config)
    EntryEditor.tsx           # entry editor that hides fields (entry-editor)
    Page.tsx                  # Apps menu entry, redirects to the configuration (page)
  rules/
    types.ts                  # rule format (source of truth for the JSON)
    engine.ts                 # evaluation: operators, empty values, groups, enabled
    validate.ts               # validation used by the configuration screen
  i18n.ts                     # English, French, Dutch texts
migrations/
  lib/conditional-rules.js    # withConditionalRules, showWhenFilled, applyConditionalRules
  lib/conditional-rules.spec.ts
  0001-product-secondary-link.js
scripts/
  lib/env.mjs                 # .env loading, token, arguments (shared by the scripts)
  setup.mjs                   # npm run setup
  migrate.mjs                 # npm run migrate
  upload.mjs                  # npm run upload-ci
rules/
  kvo6s4nz2k2l.master.json    # rules of the test space, for npm run setup --rules
.contentful-app.json          # organization ID and app definition ID (local, written by npm run setup, not committed)
.env.example                  # template for .env
```

If you change the rule format or an operator, update `src/rules/types.ts`, `src/rules/engine.ts`, `src/rules/validate.ts` **and** `migrations/lib/conditional-rules.js` (which repeats the validation in plain JavaScript for Node), then this README.

---

## Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| `No CMA token: set CONTENTFUL_ACCESS_TOKEN in .env …` | No token found. Fill in `CONTENTFUL_ACCESS_TOKEN` in `.env`, or run `contentful login`. |
| `--space is required (or set CONTENTFUL_SPACE_ID in .env)` | Set `CONTENTFUL_SPACE_ID` in `.env` or pass `--space`. |
| `.contentful-app.json not found: run npm run setup first …` | `npm run migrate` does not know the app definition. Run `npm run setup` first, or set `CONTENTFUL_APP_DEF_ID`. |
| `Unknown app definition: run npm run setup first …` / `No build found: run npm run build first.` | `npm run upload-ci` needs `.contentful-app.json` (or the variables) and a build. |
| `GET …/app_installations/… → 404` during `npm run migrate` | The app is not installed on this environment. Run `npm run setup -- --env <env>`. |
| `Invalid rules for <content type>: …` | A rule references a field that does not exist (after the migration) or is malformed. Fix the rule; nothing was written. |
| Warning "Rules saved, but the standard entry editor could not be updated on: …" | The rules are saved, but your role cannot edit the content type's entry editors. Ask a space admin, or run `npm run setup`. |
| Fields are not hidden | Check that the entry is open in the **Editor (CF)** tab, that the rule is **Enabled**, that you clicked **Save** in the configuration screen, and that you are on the right environment. |
| The configuration screen refuses to save | Read the red box above the rules: an unknown field (renamed or deleted), an empty list of affected fields or a missing value. |
| Blank app or "App running outside of Contentful" | The app is loaded outside Contentful, or the definition points to `localhost:3000` while `npm start` is not running. Start the dev server or upload a bundle. |
| Migration ran with `contentful space migration` and no rule appeared | Expected: only `npm run migrate` writes the rules. Running the same file again would fail if it creates fields that now exist, so write the rules with a rules-only migration instead (example 15). |
