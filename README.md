# Conditional Fields — rendu conditionnel des champs Contentful

App Contentful (React, TypeScript, Forma 36) qui affiche ou masque des champs de l'éditeur d'entrée selon la valeur d'autres champs.

## Fonctionnement

- **Éditeur d'entrée** (`entry-editor`) : affiche les champs avec les éditeurs Contentful standard et masque en direct ceux dont la règle n'est pas satisfaite.
- **Écran de configuration** (`app-config`) : liste les content types et leurs règles, en formulaire ou en JSON pour les groupes imbriqués.
- **Stockage** : paramètres d'installation de l'app, indexés par content type (`rulesByContentType`). Voir `src/rules/types.ts` pour le format.

### Exemple de règle

```json
{
  "id": "link-needs-label",
  "targetFields": ["link"],
  "effect": "show",
  "when": { "field": "linkLabel", "operator": "isFilled" }
}
```

`when` accepte une condition ou un groupe `{ "combinator": "and" | "or", "conditions": [...] }`, imbriquable.
Opérateurs : `isFilled`, `isEmpty`, `equals`, `notEquals`, `contains`, `notContains`.
Option `clearWhenHidden: true` pour vider la valeur quand le champ est masqué.

## Scripts

- `npm test` — tests du moteur de règles
- `npm run build` — build de production dans `build/`
- `npm run setup -- --space <id> --env master --rules rules/<fichier>.json` — crée la définition d'app, l'installe et active l'éditeur sur les content types concernés (token : `contentful login`)
- `npm run upload-ci` — envoie le build sur l'hébergement Contentful (variables `CONTENTFUL_ORG_ID`, `CONTENTFUL_APP_DEF_ID`, `CONTENTFUL_ACCESS_TOKEN`)
