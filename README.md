# Portfolio de Rayan Madi

Site personnel : projets, parcours et contact. Développeur full-stack à Paris,
en alternance chez Maestro Media.

En ligne : https://madirayanportfolio.netlify.app/

![Aperçu du portfolio](assets/img/og-banner.png)

## Stack

- HTML, CSS et JavaScript, sans framework ni étape de build : les fichiers
  sont servis tels quels.
- Three.js (r169) pour la galaxie de projets en WebGL.
- Formspree pour le formulaire de contact.
- Hébergement Netlify, déployé à chaque push sur `main` ; miroir GitHub Pages.

## Lancer en local

Node 22 ou plus récent, aucune dépendance à installer.

```bash
node tools/serve.mjs
```

Puis ouvrir http://127.0.0.1:4173/. Le serveur applique les règles de
`_redirects` comme Netlify ; ajouter `?nojs` à une adresse sert la page sans
aucun script.

## Tests

```bash
node --test "tests/**/*.test.mjs"
```

`npm test` lance la même commande, sans rien installer.

## Organisation

- `index.html`, `mesprojets.html`, `contact.html`, `404.html` : les pages.
- `assets/` : styles, scripts, images, vidéos et CV.
- `tools/` : serveur de développement, captures d'écran, vignettes des projets et bannière de partage.
- `tests/` : tests automatiques, Node seul.
- `package.json` : dit à Node que les `.js` importés par les tests sont des
  modules ES ; aucune dépendance, non publié.
- `docs/` et `proto/` : conception et prototypes, non publiés.
