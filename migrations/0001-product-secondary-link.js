/**
 * Exemple : ajoute un lien secondaire au content type `product`,
 * visible seulement quand son libellé est rempli (comme `link` / `linkLabel`).
 *
 * Lancer : npm run migrate -- --space kvo6s4nz2k2l --env master migrations/0001-product-secondary-link.js
 */
const { withConditionalRules, showWhenFilled } = require('./lib/conditional-rules');

module.exports = withConditionalRules(
  function (migration) {
    const product = migration.editContentType('product');

    // Le libellé d'abord…
    product.createField('secondaryLinkLabel').name('Secondary link label').type('Symbol').required(false);

    // …puis le lien, avec la même validation que `link`.
    product
      .createField('secondaryLink')
      .name('Secondary link')
      .type('Symbol')
      .required(false)
      .validations([
        {
          regexp: { pattern: '^(https?://|/)\\S*$', flags: '' },
          message: 'Doit être une URL (http/https) ou un chemin relatif commençant par /',
        },
      ]);

    // Ordre dans l'éditeur : … link, secondaryLinkLabel, secondaryLink.
    product.moveField('secondaryLinkLabel').afterField('link');
    product.moveField('secondaryLink').afterField('secondaryLinkLabel');
  },
  {
    // Règle de rendu conditionnel enregistrée dans l'app après la migration.
    product: [
      showWhenFilled('secondary-link-needs-label', 'secondaryLink', 'secondaryLinkLabel', {
        description: "Le lien secondaire n'est disponible que si son libellé est rempli.",
      }),
    ],
  }
);
