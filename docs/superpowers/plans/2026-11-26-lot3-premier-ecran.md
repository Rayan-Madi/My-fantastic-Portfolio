# Lot 3 : premier écran et lisibilité, plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** livrer le lot 3 de la spec `docs/superpowers/specs/2026-10-07-refonte-portfolio-design.md` (section 5, points 5.1 à 5.9, décisions du 26/11 en section 2) : le portfolio devient une vitrine (alternance chez Maestro Media, plus aucun appel à l'embauche), le jeu Sniper s'appelle Line, le premier écran de l'accueil gagne un sur-titre, une accroche à jour et une ligne d'état, les projets remontent, plus aucun texte sous 11 px ni sous 4,5:1, favicon et bannière de partage passent à l'identité rose sur fond sombre, plus aucun tiret cadratin. Le lot crée aussi ce dont le lot 4 (Dédale, construit en parallèle) a besoin : `id="parcours"` et `data-page` sur chaque `<body>`.

**Architecture :** site statique sans build. Les textes restent dans les trois pages ; les règles (textes mot pour mot, contraste, tailles, couleurs, tirets) sont gardées par des tests qui lisent les pages et les feuilles (`parseHTML`, cascade de `tests/helpers/cascade.mjs`, harnais Three.js réel de `tests/helpers/scene.mjs`), pas par du JavaScript au chargement. Un seul outil nouveau, `tools/banniere.mjs`, qui rend la bannière de partage dans Edge sans interface avec le `launch()` de `tools/capture.mjs`. Deux helpers de test nouveaux : `tests/helpers/textes.mjs` (ce que le visiteur lit sur une page) et `tests/helpers/png.mjs` (pixels d'un PNG, Node seul).

**Tech Stack :** HTML, CSS, JavaScript (modules ES), Three.js r169 ; Node 22.16 (`node:test`, `node:vm`, `node:zlib`) ; Edge sans interface piloté par le protocole DevTools (`tools/capture.mjs`) pour toute vérification visuelle et toute mesure.

## Global Constraints

- 100 % gratuit ; site statique sans étape de build ; aucune dépendance d'exécution nouvelle ; outils et tests en Node seul, sans paquet npm. Ne rien télécharger (charger Google Fonts dans Edge, comme le site le fait, n'est pas un téléchargement).
- Rien ne bloque la lecture : aucun `.reveal` dans `.hero` (accueil), `.page-head` et la première `.project-section` (Projets), `.contact-inner` (Contact). La ligne d'état du héros est visible à toutes les largeurs, avec ou sans JavaScript.
- Accessibilité : contraste AA d'au moins 4,5:1 sans arrondi pour le texte ; 3:1 pour le point orange de la barre (non-texte) ; aucun texte sous 11 px (icônes `.icon` exceptées) ; sur-titre du héros à 13 px au moins ; `prefers-reduced-motion` respecté.
- Valeurs de la spec 5.4 : `--dim` passe de `#5f6b7a` à `#7d8897` (5,00:1 sur `--bg`, 4,54:1 sur `--surface`) ; `--accent` passe de `#f43f6e` à `#f5436f` (4,60:1 sur `--surface`, 5,06:1 sur `--bg`, 5,06:1 pour le texte `#14171c` des boutons pleins). Les couleurs codées en dur suivent ; les halos en `rgba(244, 63, 110, …)` ne changent pas.
- Valeurs de la spec 5.3 : padding du héros de 72/44 px à 48/32 px ; bande de galaxie de `clamp(300px, 36vw, 460px)` à `clamp(240px, 26vw, 360px)` (construit : `clamp(240px, 26vw, 330px)`, le maximum de 360 px laissant le titre à 1027,1 px à la tâche 11). Acceptation : à 1440 × 900, le haut du titre « Projets » à 1000 px au plus du haut de la page, lot 3 entier appliqué ; sinon on réduit encore la bande, **jamais la taille du `h1`**.
- Textes validés mot pour mot (à recopier tels quels, tâches 3 à 6) :
  - pastille de la barre : « En alternance · Maestro Media », vers `index.html#parcours` ;
  - Parcours : date « Sept. 2026 – 2027 », titre « Développeur full-stack · Maestro Media », étiquette « ALTERNANCE · EN COURS », texte « Développement de MaestroCall, l'outil d'appels interne de l'équipe commerciale (Next.js, React, Twilio, PostgreSQL via Supabase). Rythme 3 semaines entreprise / 1 semaine école. » ;
  - Contact : accroche et `og:description` « Un projet, une question technique, ou juste envie d'échanger. » ; bloc « En alternance » / « Maestro Media, 2026-2027 » / « 3 semaines entreprise / 1 semaine école » ; `description` « Contacter Rayan Madi, développeur full-stack à Paris, en alternance chez Maestro Media. » ;
  - héros : sur-titre « Rayan Madi · Développeur full-stack » ; accroche « Je développe des applications web complètes, du front au back : interfaces, API, bases de données, mise en production. Parmi mes derniers projets : un jeu 3D multijoueur écrit sans moteur, le site d'une ONG présente dans 13 pays, un assistant vocal à IA locale et un jeu de cartes en ligne avec sa base de données. » ; ligne « En alternance chez Maestro Media · Paris » vers `index.html#parcours` ; carte profil « PARIS · EN ALTERNANCE » ;
  - Line : « LINE » dans le `h2` de la fiche, le `h3` de la vignette et l'étiquette du nœud ; `data-title` « Line, plans tournés dans le jeu » ; `aria-label` « Voir la démo vidéo de Line » ; `alt` « Line, jeu de tir 3D en Three.js ». Ne changent pas : `#sniper`, `data-project="sniper"`, `sniper.webp`, `sniper.mp4`, `sniper-poster.webp`, le dépôt `Sniper-Game`.
- Textes : français, vouvoiement envers le visiteur. **Aucun tiret cadratin** dans un texte du site (texte visible, `title`, `meta`, `alt`, `aria-label`, `data-title`) ni dans les textes nouveaux de ce plan : « – » dans les intervalles de dates, « · » entre un poste et son entreprise et dans les `title`, deux-points ou virgule ailleurs. Plus aucun « recherche d'alternance », « En recherche », « Disponible » ni « disponible immédiatement ».
- Hors périmètre : Dédale et motion design (sections 6 et 7, lot 4, sauf `id="parcours"` et `data-page`), le CV en PDF (Rayan le régénère, son nom ne change pas), la description du dépôt GitHub.
- Tests : `node --test "tests/**/*.test.mjs"` (ou `npm test`), sortie sans aucun avertissement ; 775 tests verts au départ (HEAD `f8f3d1b`). Chaque test nouveau est vu rouge pour la bonne raison avant le correctif ; chaque règle clé a un témoin (défaut posé exprès, signalé). Les helpers existants s'imposent ; `cascade.mjs` refuse `:has`, `:is`, `:where` et tout bloc `@` autre que `@media` (largeur, mouvement réduit) et `@container` (largeur) : n'en écrire aucun dans les feuilles.
- Git : commits sur `refonte-2026-10`, messages en français commençant par « Lot 3 : », **aucun trailer** (`Co-Authored-By` ou autre), jamais de push sans l'accord explicite de Rayan (tâche 12), **jamais de réécriture d'historique** (ni `rebase`, ni `commit --amend` d'un commit existant, ni `filter-branch`), jamais de `git stash` nu. Suite complète verte et sans avertissement avant chaque commit.
- Ne jamais toucher `C:\Users\shark\My-fantastic-Portfolio` (autre copie, dont la `main` locale est périmée : `origin/main` est en `1b6a8e7`).
- Processus : tout Edge lancé est fermé (les outils le font) ; vérifier qu'il n'en reste aucun après chaque tâche qui en lance (préalable 6).

## Préalables d'exécution

1. Travailler dans `C:\Users\shark\My-fantastic-Portfolio-refonte`, branche `refonte-2026-10`, HEAD de départ `f8f3d1b`.
2. Serveur de développement : `curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:4173/` doit répondre `200` (il tourne déjà). Sinon, `node tools/serve.mjs` en arrière-plan, et l'arrêter avant de rendre la main.
3. Dossier de travail ignoré par git : `mkdir -p .superpowers/sdd/lot3`. Y copier le script des planches (le dossier temporaire de session peut être vidé) et changer son libellé « après » :

```bash
cp "C:/Users/shark/AppData/Local/Temp/claude/091022518c43709e/eee4ad4f-1a7c-45b4-9007-fa51591cffa0/scratchpad/planches.py" .superpowers/sdd/lot3/planches.py
node -e "const f='.superpowers/sdd/lot3/planches.py',fs=require('fs');fs.writeFileSync(f,fs.readFileSync(f,'utf8').replace(\"'APRÈS : lots 1 et 2 (refonte-2026-10)'\",\"'APRÈS : lot 3 (refonte-2026-10)'\"))"
grep -n "APRÈS" .superpowers/sdd/lot3/planches.py
```

Expected : une ligne `d.text((x2, 78), 'APRÈS : lot 3 (refonte-2026-10)', …)`. Si le script source a disparu, le signaler au contrôleur avant la tâche 12 (il sert seulement aux planches).
4. Fins de ligne de ce checkout (`git ls-files --eol`) : `index.html`, les quatre feuilles `assets/css/*.css`, `assets/img/favicon.svg`, `tests/publish.test.mjs` et `tests/helpers/cascade.mjs` sont en CRLF ; `mesprojets.html`, `contact.html`, `404.html`, `README.md` et les autres tests en LF. Ne convertir aucun fichier. Les témoins de ce plan n'utilisent que des motifs d'une ligne (ou `\r?\n`), valables dans les deux cas.
5. Échappements : le code de `tests/helpers/textes.mjs`, `tests/tirets.test.mjs` et `tests/partage.test.mjs` écrit `'\u00a0'` et `'\u2014'` en échappement. L'outil d'édition peut les écrire comme caractères (leçon connue) : sans effet, la valeur est la même et la règle des tirets vise les textes du site, pas les tests.
6. Edge : `C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe`. Après toute tâche qui le lance, aucun processus à profil `capture-` ne doit rester : `powershell -NoProfile -Command "@(Get-CimInstance Win32_Process -Filter \"Name='msedge.exe'\" | Where-Object { $_.CommandLine -like '*capture-*' }).Count"` → `0`.
7. Vérifications visuelles : dans Edge sans interface (`node tools/capture.mjs <url> <fichier.png> <largeur>`, images ouvertes avec `Read`), **jamais** dans le panneau navigateur intégré (masqué, il gèle `requestAnimationFrame` et fausse WebGL et transitions). Captures de travail dans `.captures/lot3/` (ignoré par git).
8. Règles visuelles de Rayan (`C:\Users\shark\Motion-Design\BASE-MOTION-DESIGN.md`, sections 0, 6, 7, 8) : une seule couleur d'accent, fond sombre éclairé d'une seule source, pas de décor ni de halo posé sur un composant, mono seulement comme identité (les sur-titres du site), rien d'animé qui n'informe pas. Garder la machine éveillée pendant l'exécution.

## Ce que ce plan a déjà établi

Le code de ce plan (tests, pages, feuilles, outil) a été joué le 26/11 dans une copie du dépôt, tâche par tâche, avec les fichiers de test qui ne lancent ni Edge ni serveur : 597 tests verts au départ, 650 à la fin, seul le test de `og-banner.png` restant rouge (la bannière se rend dans Edge, tâche 9). Les messages « Expected » ci-dessous sont ceux observés. Trois mesures faites avec le harnais Three.js réel de `tests/helpers/scene.mjs` ont fixé des choix :

- **LINE à 375 px (spec 5.8)** : l'étiquette ne rentre pas dans le cadre. Sur un tour, son texte sort jusqu'à 39,5 px du bord gauche (46,4 avec SNIPER), pendant 36 % du tour : c'est le nœud lui-même (x -235) qui sort. L'exception nommée du test de cadre reste (sa clé est l'identifiant, `375 px : sniper`) ; seuls son commentaire et le titre du test changent (tâche 2). **Corrigé à l'exécution (tâche 2, step 5 bis, 27/11)** : le nœud a été rapproché du centre, de x -235 à x -195 ; LINE tient dans le cadre à 375 px (1,6 px de marge de chaque côté) et l'exception est retirée (`HORS_CADRE_CONNU = []`).
- **Étiquettes à 11 px (spec 5.4)** : aucun recouvrement nouveau, aucun nœud nouveau hors cadre, de 375 à 1440 px, avant comme après la nouvelle bande.
- **Bouton de démo à 11 px** : il touche « Battle of Roles » écrit dans la vignette, en « DÉMO » pour un cadre de 274 à 279 px et en « DÉMO VIDÉO » de 431 à 450 px. Correctif : seuil `@container` de 430 à 450 px et padding court de `6px 10px` à `6px 9px` (tâche 8).

## Structure des fichiers

| Fichier | Rôle | Tâche |
|---|---|---|
| `index.html`, `mesprojets.html`, `contact.html` | `data-page`, `id="parcours"` | 1 |
| `tests/head.test.mjs`, `tests/parcours.test.mjs` (nouveau) | ancres pour le lot 4 | 1 |
| `tests/helpers/textes.mjs` (nouveau) | textes lus par le visiteur (texte visible, title, meta, attributs lus) | 2 |
| `tests/line.test.mjs` (nouveau) ; `index.html`, `mesprojets.html` ; `tests/projects-page.test.mjs`, `projects-videos.test.mjs`, `lightbox.test.mjs`, `projects-home.test.mjs` | Line | 2 |
| `assets/css/base.css` (`--orange`, `.status-dot`), les trois pages ; `tests/alternance.test.mjs` (nouveau), `tests/helpers/couleurs.mjs` (`rgba`, `composer`), `tests/projects-page.test.mjs` | pastille de la barre | 3 |
| `index.html`, `assets/css/accueil.css` ; `tests/parcours.test.mjs` | Parcours : Maestro Media | 4 |
| `contact.html`, `index.html` (meta), `README.md` ; `tests/alternance.test.mjs` | Contact, métadonnées, plus d'appel à l'embauche | 5 |
| `index.html`, `assets/css/accueil.css` ; `tests/hero.test.mjs` (nouveau) | héros et carte profil | 6 |
| `assets/css/base.css`, `mesprojets.html`, `contact.html`, `404.html` ; `tests/lisibilite.test.mjs` (nouveau), `tests/helpers/css.mjs` (`jetons`), `tests/publish.test.mjs`, `tests/projects-page.test.mjs` | couleurs | 7 |
| les quatre feuilles ; `tests/lisibilite.test.mjs`, `lightbox.test.mjs`, `projects-page.test.mjs`, `projects-home.test.mjs` | tailles | 8 |
| `assets/img/favicon.svg`, `assets/img/og-banner.png`, `tools/banniere.mjs` (nouveau), `README.md` ; `tests/helpers/png.mjs` (nouveau), `tests/partage.test.mjs` (nouveau) | partage | 9 |
| `index.html`, `contact.html` ; `tests/tirets.test.mjs` (nouveau), `tests/parcours.test.mjs` | tirets cadratins | 10 |
| `assets/css/accueil.css` ; `tests/hero.test.mjs`, `tests/projects-home.test.mjs` ; `.superpowers/sdd/lot3/mesure-premier-ecran.mjs` (non suivi) | remonter les projets, mesure | 11 |
| `.superpowers/sdd/lot3/verif-pages.mjs` (non suivi), spec et plan | vérification, validation | 12 |

L'ordre compte : `id="parcours"` (tâche 1) existe avant les liens qui y mènent (tâches 3 et 6), sinon `tests/links.test.mjs` tombe ; `textesLus` (tâche 2) sert aux tâches 4, 5, 6, 10 ; `--orange` et `.status-dot` (tâche 3) servent aux tâches 6 et 9 ; `jetons()` (tâche 7) sert à la tâche 9 ; la mesure de la tâche 11 se fait lot entier appliqué. Nombre de tests attendu après chaque tâche : 779, 784, 789, 792, 797, 802, 807, 811, 819, 826, 828.

Numéros de ligne : ceux de HEAD `f8f3d1b`. Une tâche précédente peut les avoir décalés : chercher alors le texte cité, qui est unique sauf mention contraire.

---

### Task 1 : ancres pour le lot 4, `id="parcours"` et `data-page`

Spec 5.6 et 6.2 : Dédale (lot 4, construit en parallèle) vise `#parcours` et lit la page dans `data-page`, jamais dans l'adresse.

**Files :**
- Modify : `index.html:25` (`<body>`), `index.html:172` (`<section>` du Parcours), `mesprojets.html:25`, `contact.html:25`
- Modify : `tests/head.test.mjs` (ajout en fin de fichier)
- Create : `tests/parcours.test.mjs`

**Interfaces :**
- Produces : `<section id="parcours">` (cible des liens des tâches 3 et 6) ; `<body data-page="accueil|projets|contact">` ; `tests/parcours.test.mjs`, que les tâches 4 et 10 complètent.

- [x] **Step 1 : écrire les tests**

Ajouter à la fin de `tests/head.test.mjs` (les imports `PAGES`, `loadPage`, `byTag` y sont déjà) :

```js

// Spec 6.2 : chaque <body> dit sa page à Dédale (lot 4), qui ne la déduit
// jamais de l'adresse (Netlify réécrit les URL).
const DATA_PAGE = { 'index.html': 'accueil', 'mesprojets.html': 'projets', 'contact.html': 'contact' };
for (const page of PAGES) {
    test(`${page} : <body data-page="${DATA_PAGE[page]}">`, () => {
        assert.deepEqual(byTag(loadPage(page), 'body').map(b => b.attrs['data-page']), [DATA_PAGE[page]]);
    });
}
```

Créer `tests/parcours.test.mjs` :

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, byId, byTag, text, norm } from './helpers/html.mjs';

// Spec 5.6 : la section Parcours de l'accueil porte id="parcours", cible de
// la pastille de la barre, de la ligne d'état du héros et de Dédale (lot 4).
test('Parcours : la section porte id="parcours", titre « Parcours »', () => {
    const section = byId(loadPage('index.html'), 'parcours');
    assert.equal(section?.tag, 'section', 'aucune <section id="parcours">');
    assert.equal(norm(text(byTag(section, 'h2')[0])), 'Parcours');
});
```

- [x] **Step 2 : lancer, constater l'échec**

Run : `node --test tests/head.test.mjs tests/parcours.test.mjs`
Expected : 4 échecs. Les trois `<body data-page=…>` : `actual [ undefined ]`, `expected [ 'accueil' ]` (puis `projets`, `contact`) ; Parcours : `aucune <section id="parcours">`, `+ undefined - 'section'`.

- [x] **Step 3 : poser les attributs**

- `index.html:25` : `<body>` devient `<body data-page="accueil">`.
- `mesprojets.html:25` : `<body>` devient `<body data-page="projets">`.
- `contact.html:25` : `<body>` devient `<body data-page="contact">`.
- `index.html:172` : le `<section>` qui suit `<!-- ═══ Parcours ══════════════════════════════ -->` devient `<section id="parcours">` (le `<section>` des Projets, ligne 107, ne change pas).

- [x] **Step 4 : lancer, constater le vert, casser exprès**

Run : `node --test tests/head.test.mjs tests/parcours.test.mjs` → PASS. Puis `node --test "tests/**/*.test.mjs"` → `tests 779`, `pass 779`, `fail 0`, sans avertissement.
Casser exprès : retirer `data-page="contact"` de `contact.html` : « contact.html : <body data-page="contact"> » tombe. Rétablir.

- [x] **Step 5 : commit**

```bash
git add index.html mesprojets.html contact.html tests/head.test.mjs tests/parcours.test.mjs
git commit -m "Lot 3 : ancres pour Dédale, id parcours et data-page sur chaque page"
```

---

### Task 2 : Line, le jeu Sniper renommé

Spec 5.8 : « LINE » dans les titres (`h2` de la fiche, `h3` de la vignette, étiquette du nœud), « Line » dans le texte courant. Identifiants, fichiers et dépôt inchangés (déjà figés par `projects-page`, `projects-home` et `projects-videos`).

**Files :**
- Create : `tests/helpers/textes.mjs`, `tests/line.test.mjs`
- Modify : `index.html:122, 124, 238` ; `mesprojets.html:55, 61, 62, 66, 70`
- Modify (tests qui figent l'ancien nom) : `tests/projects-page.test.mjs:63, 167-169, 281` ; `tests/projects-videos.test.mjs:28, 35` ; `tests/lightbox.test.mjs:523` ; `tests/projects-home.test.mjs:352-357, 394`

**Interfaces :**
- Produces : `textesLus(doc) → [{ ou, texte }]` dans `tests/helpers/textes.mjs` : texte visible (hors `script`, `style`, `template`, commentaires), `<title>`, `<meta>` `description`, `og:title`, `og:description`, `twitter:*`, et attributs `alt`, `aria-label`, `title`, `placeholder`, `data-title` ; entités décodées, espaces réduits ; `ou` vaut `<balise.premièreClasse>`, `<balise.classe> attribut` ou `meta nom`. Utilisé par les tâches 4, 5, 6 et 10.

- [x] **Step 1 : écrire le helper et le test**

`tests/helpers/textes.mjs` :

```js
// Ce que le visiteur lit ou entend sur une page (spec 5.7, 5.8, 5.9) : le
// texte visible, hors <script>, <style>, <template> et commentaires (que
// parseHTML ne garde pas), le <title>, les <meta> de description et de
// partage, et les attributs lus : alt, aria-label, title, placeholder et
// data-title (titre de la lightbox). Entités décodées, espaces réduits.
import { norm } from './html.mjs';

const MUETS = new Set(['script', 'style', 'template']);
const ATTRIBUTS = ['alt', 'aria-label', 'title', 'placeholder', 'data-title'];
const META = /^(description|og:title|og:description|twitter:title|twitter:description)$/;
const decoder = s => s.replace(/&nbsp;/g, '\u00a0').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const nom = n => `<${n.tag}${n.attrs.class ? '.' + n.attrs.class.trim().split(/\s+/)[0] : ''}>`;

/** [{ ou, texte }] : où le texte est lu (élément, attribut ou meta) et le texte. */
export function textesLus(doc) {
    const out = [];
    const lire = (ou, texte) => { const t = norm(decoder(texte ?? '')); if (t) out.push({ ou, texte: t }); };
    const visiter = n => {
        for (const c of n.children) {
            if (c.tag === '#text') { lire(nom(n), c.text); continue; }
            if (MUETS.has(c.tag)) continue;
            for (const a of ATTRIBUTS) lire(`${nom(c)} ${a}`, c.attrs[a]);
            const cle = c.attrs.name ?? c.attrs.property;
            if (c.tag === 'meta' && META.test(cle ?? '')) lire(`meta ${cle}`, c.attrs.content);
            visiter(c);
        }
    };
    visiter(doc);
    return out;
}
```

`tests/line.test.mjs` :

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, parseHTML, all, byClass, byId, byTag, text, norm, readText } from './helpers/html.mjs';
import { textesLus } from './helpers/textes.mjs';
import { pageModule, runPageModule } from './helpers/scene.mjs';

/* Spec 5.8 (26/11) : le jeu Sniper s'appelle Line. « LINE » en capitales
   dans les titres (h2 de la fiche, h3 de la vignette, étiquette du nœud),
   « Line » dans le texte courant. Ne changent pas : #sniper,
   data-project="sniper", les fichiers sniper.* et le dépôt Sniper-Game
   (figés par projects-page, projects-home et projects-videos). */
const SITE = ['index.html', 'mesprojets.html', 'contact.html', '404.html'];
const ATTENDU = {
    'titre de la fiche': 'LINE',
    'titre de la vignette': 'LINE',
    'étiquette du nœud': 'LINE',
    'titre de la démo': 'Line, plans tournés dans le jeu',
    'nom du bouton de démo': 'Voir la démo vidéo de Line',
    'image de la fiche': 'Line, jeu de tir 3D en Three.js',
    'image de la vignette': 'Line, jeu de tir 3D en Three.js'
};
const titre = n => n ? norm(text(n)) : null;

export function ecartsLine({ accueil = loadPage('index.html'), projets = loadPage('mesprojets.html'), module = pageModule('index.html') } = {}) {
    const fiche = byId(projets, 'sniper');
    const carte = all(accueil, n => n.attrs['data-project'] === 'sniper')[0];
    const demo = fiche ? byClass(fiche, 'play-demo')[0] : null;
    const noeud = Array.from(runPageModule(module)[0].nodes).find(n => n.id === 'sniper');
    const vu = {
        'titre de la fiche': titre(fiche && byTag(fiche, 'h2')[0]),
        'titre de la vignette': titre(carte && byTag(carte, 'h3')[0]),
        'étiquette du nœud': noeud?.name ?? null,
        'titre de la démo': demo?.attrs['data-title'] ?? null,
        'nom du bouton de démo': demo?.attrs['aria-label'] ?? null,
        'image de la fiche': fiche ? byTag(fiche, 'img')[0]?.attrs.alt ?? null : null,
        'image de la vignette': carte ? byTag(carte, 'img')[0]?.attrs.alt ?? null : null
    };
    return Object.entries(ATTENDU).filter(([k, v]) => vu[k] !== v).map(([k, v]) => `${k} : ${JSON.stringify(vu[k])}, attendu « ${v} »`);
}

// « Sniper » lu par le visiteur sur les quatre pages. Identifiants, chemins
// et adresses (#sniper, sniper.webp, Sniper-Game) ne sont pas lus.
export const sniperLu = (pages = SITE.map(p => [p, loadPage(p)])) => pages.flatMap(([page, doc]) =>
    textesLus(doc).filter(t => /sniper/i.test(t.texte)).map(t => `${page}, ${t.ou} : « ${t.texte} »`));

test('Line : « LINE » dans les titres et l\'étiquette du nœud, « Line » dans le texte courant', () => {
    assert.deepEqual(ecartsLine(), []);
});

test('Line : plus aucun « Sniper » lu sur les quatre pages', () => {
    assert.deepEqual(sniperLu(), []);
});

test('témoin : titre de la fiche en « Line », étiquette du nœud en « SNIPER », signalés', () => {
    const projets = parseHTML(readText('mesprojets.html').replace('<h2>LINE</h2>', '<h2>Line</h2>'));
    assert.deepEqual(ecartsLine({ projets }), ['titre de la fiche : "Line", attendu « LINE »']);
    const module = pageModule('index.html').replace("name: 'LINE',", "name: 'SNIPER',");
    assert.deepEqual(ecartsLine({ module }), ['étiquette du nœud : "SNIPER", attendu « LINE »']);
});

test('témoin : « Sniper » revenu dans un texte de remplacement, signalé ; identifiants et chemins jamais lus', () => {
    const src = readText('index.html');
    assert.match(src, /mesprojets\.html#sniper/, 'la page doit garder ses identifiants sniper');
    const casse = src.replace('alt="Line, jeu de tir 3D en Three.js"', 'alt="Sniper, jeu de tir 3D en Three.js"');
    assert.notEqual(casse, src, 'le défaut doit modifier la page');
    assert.deepEqual(sniperLu([['index.html', parseHTML(casse)]]), ['index.html, <img> alt : « Sniper, jeu de tir 3D en Three.js »']);
    assert.deepEqual(sniperLu([['index.html', parseHTML(src)]]), []);
});
```

- [x] **Step 2 : lancer, constater l'échec**

Run : `node --test tests/line.test.mjs`
Expected : 4 échecs. Le premier liste les sept écarts, de `'titre de la fiche : "Sniper", attendu « LINE »'` à `'image de la vignette : "Sniper, jeu de tir 3D en Three.js", attendu « Line, jeu de tir 3D en Three.js »'` ; le deuxième liste les « Sniper » lus (`index.html, <img> alt`, `<h3>`, `mesprojets.html, <button.play-demo> data-title`…). Les deux témoins échouent aussi tant que la page dit Sniper (leurs remplacements ne trouvent rien) : attendu, ils passent après le step 3.

- [x] **Step 3 : renommer dans les pages**

`index.html` :
- l. 122 : `alt="Sniper, jeu de tir 3D en Three.js"` devient `alt="Line, jeu de tir 3D en Three.js"` ;
- l. 124 : `<h3>Sniper</h3>` devient `<h3>LINE</h3>` ;
- l. 238 : `{ id: 'sniper', name: 'SNIPER',          stack:` devient `{ id: 'sniper', name: 'LINE',            stack:` (alignement des colonnes gardé ; `id`, `url`, couleur et position ne changent pas).

`mesprojets.html` :
- l. 55 : `<!-- ═══ Sniper ════════════════════════════════ -->` devient `<!-- ═══ Line (identifiant sniper) ═════════════ -->` ;
- l. 61 : `data-title="Sniper, plans tournés dans le jeu"` devient `data-title="Line, plans tournés dans le jeu"` ;
- l. 62 : `aria-label="Voir la démo vidéo de Sniper">` devient `aria-label="Voir la démo vidéo de Line">` ;
- l. 66 : `alt="Sniper, jeu de tir 3D en Three.js"` devient `alt="Line, jeu de tir 3D en Three.js"` ;
- l. 70 : `<h2>Sniper</h2>` devient `<h2>LINE</h2>`.

- [x] **Step 4 : tests qui figent l'ancien nom**

`tests/projects-page.test.mjs` :
- l. 63 : `test('cinq fiches dans l\'ordre, Sniper en tête sans reveal', () => {` devient `test('cinq fiches dans l\'ordre, Line (#sniper) en tête sans reveal', () => {` ;
- l. 167 : `titre: 'Sniper',` devient `titre: 'LINE',` ;
- l. 168 : `alt: 'Sniper, jeu de tir 3D en Three.js' }` devient `alt: 'Line, jeu de tir 3D en Three.js' }` ;
- l. 169 : `titre: 'Sniper, plans tournés dans le jeu', label: 'Voir la démo vidéo de Sniper' }` devient `titre: 'Line, plans tournés dans le jeu', label: 'Voir la démo vidéo de Line' }` ;
- l. 281, la ligne du témoin `['ancien titre de la démo de Sniper', …]` est remplacée par ces deux lignes :

```js
    ['ancien titre de la démo (Sniper, « moteur »)', remplace('data-title="Line, plans tournés dans le jeu"', 'data-title="Sniper, plans filmés dans le moteur du jeu"'), 'sniper : demo'],
    ['ancien nom du jeu dans le titre de la fiche (Sniper, avant le 26/11)', remplace('<h2>LINE</h2>', '<h2>Sniper</h2>'), 'sniper : titre'],
```

`tests/projects-videos.test.mjs` :
- l. 28 : `test('fiches Sniper et AITHAN : bouton de démo …` devient `test('fiches Line et AITHAN : bouton de démo …` (reste de la ligne inchangé) ;
- l. 35 : `'Sniper, plans tournés dans le jeu'` devient `'Line, plans tournés dans le jeu'`.

`tests/lightbox.test.mjs:523` : `['Sniper, plans tournés dans le jeu, fond : sous-titres : kind=captions']],` devient `['Line, plans tournés dans le jeu, fond : sous-titres : kind=captions']],`.

`tests/projects-home.test.mjs` : le commentaire l. 352-357 (`/* SNIPER (x -235, …` jusqu'à `l'exception part. */`) devient :

```js
/* Le nœud de Line (identifiant sniper, x -235, en ligne depuis juillet)
   sort du cadre de 329 px à 375 px, nœud compris : écart antérieur au
   lot 2. Spec 5.8 : l'étiquette LINE, plus courte que SNIPER, pouvait
   l'y faire rentrer ; mesuré le 26/11 avec ce harnais, elle n'y rentre
   pas (texte à 39,5 px hors du bord gauche au pire, contre 46,4 pour
   SNIPER, sur 36 % du tour) : c'est le nœud lui-même qui sort. Il est
   attendu ici pour que tout autre nœud, à toute autre largeur, soit
   signalé ; le jour où il rentre dans le cadre, ce test tombe et
   l'exception part. */
```

et, l. 394, la fin du titre du test `(SNIPER à 375 px excepté)', () => {` devient `(Line à 375 px excepté)', () => {`. `HORS_CADRE_CONNU` reste `['375 px : sniper']` : la clé est l'identifiant du nœud. **C'est la mesure demandée par la spec 5.8** : si ce test passe avec LINE, l'étiquette ne rentre toujours pas ; s'il tombe avec `horsCadre` vide, elle rentre, et l'exception est alors retirée (`HORS_CADRE_CONNU = []`, titre sans parenthèse, commentaire réécrit en conséquence).

- [x] **Step 5 : lancer, constater le vert, casser exprès**

Run : `node --test tests/line.test.mjs tests/projects-home.test.mjs tests/projects-page.test.mjs tests/projects-videos.test.mjs tests/lightbox.test.mjs` → PASS (le test de cadre aussi : LINE sort encore à 375 px, mesuré le 26/11). Puis la suite complète : `tests 784`, `pass 784`, `fail 0`.
Casser exprès : remettre `name: 'SNIPER',` dans `index.html` : « Line : « LINE » dans les titres… » et « nœuds de galaxie : … nom et technologies » (`sniper : nom SNIPER, fiche LINE`) tombent. Rétablir.

- [x] **Step 5 bis : rapprocher le nœud de Line du centre (décision du 27/11)**

Garder l'exception laisserait un défaut visible : sur téléphone, le nœud de Line sort du cadre pendant 36 % du tour. Dans `index.html` l. 238 (`{ id: 'sniper', name: 'LINE', … x: -235, z: -25, … }`), essayer `x: -225`, puis `x: -215`, `x: -205`, `x: -195`, dans cet ordre, en lançant chaque fois `node --test tests/projects-home.test.mjs`. Garder la première valeur pour laquelle le test de cadre ne tombe que parce que `horsCadre` est vide (le nœud rentre), alors que le test des halos (`chevauchements`) et celui des recouvrements d'étiquettes passent à toutes les largeurs. Retirer alors l'exception : `HORS_CADRE_CONNU = []`, titre du test sans la parenthèse « (Line à 375 px excepté) », et commentaire remplacé par :

```js
/* Le nœud de Line (identifiant sniper) était à x -235 et sortait du
   cadre de 329 px à 375 px (écart antérieur au lot 2, l'étiquette plus
   courte n'y suffisait pas). Rapproché du centre le 27/11 (spec 5.8), il
   y rentre : plus aucune exception, tout nœud hors cadre est signalé. */
```

et, dans la spec 5.8, la dernière puce devient : « Mesuré le 27/11 : LINE ne rentrait pas à 375 px (texte à 39,5 px hors du bord, nœud compris) ; le nœud est rapproché du centre, de x -235 à x <valeur retenue>, et l'exception du test de cadre est retirée. » (ajouter la spec au `git add` du step 6). Si aucune des quatre valeurs ne convient, garder x -235 et l'exception, et le noter pour Rayan (tâche 12). La tâche 11 réduit la bande : si le nœud ressort alors du cadre, refaire ce step avec la bande finale.

- [x] **Step 6 : commit**

```bash
git add index.html mesprojets.html tests/helpers/textes.mjs tests/line.test.mjs tests/projects-page.test.mjs tests/projects-videos.test.mjs tests/lightbox.test.mjs tests/projects-home.test.mjs
git commit -m "Lot 3 : le jeu Sniper s'appelle Line (titres en LINE, identifiants et fichiers inchangés)"
```

---

### Task 3 : pastille de la barre, « En alternance · Maestro Media »

Spec 5.7 : sur les trois pages, la pastille dit « En alternance · Maestro Media », précédée d'un point orange décoratif (`aria-hidden`) au lieu du point vert « disponible », et mène au Parcours. Texte à 4,5:1, point à 3:1 sur le fond de la barre.

**Files :**
- Modify : `index.html:34`, `mesprojets.html:34`, `contact.html:34`
- Modify : `assets/css/base.css:16` (jeton `--orange`), `:186` (commentaire), `:206-218` (`.nav-status::before` et `@keyframes pulse` remplacés par `.status-dot`)
- Modify : `tests/helpers/couleurs.mjs` (exports `rgba`, `composer`), `tests/projects-page.test.mjs:7, 559-566` (les importe au lieu de les définir)
- Create : `tests/alternance.test.mjs`

**Interfaces :**
- Consumes : `<section id="parcours">` (tâche 1).
- Produces : jeton `--orange: #f5a524` (8,80:1 sur `--bg`) et classe `.status-dot` (point de 6 px, fixe), réutilisés par la tâche 6 (ligne d'état du héros) et la tâche 9 (bannière) ; `rgba(c)` et `composer([r, g, b, a], [r, g, b])` dans `tests/helpers/couleurs.mjs` ; `tests/alternance.test.mjs`, que la tâche 5 complète.

- [x] **Step 1 : helpers de couleur**

Ajouter à la fin de `tests/helpers/couleurs.mjs` :

```js

/** Couleur en [r, g, b, a] : les formes de rgb(), ou rgba(r, g, b, a) ; null sinon. */
export function rgba(c) {
    const opaque = rgb(c);
    if (opaque) return [...opaque, 1];
    const m = /^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d*\.?\d+)\s*\)$/i.exec(c);
    return m ? [...m.slice(1, 4).map(Number), Number(m[4])] : null;
}

/** Couleur [r, g, b, a] posée sur une couleur opaque [r, g, b]. */
export const composer = ([r, g, b, a], dessous) => [r, g, b].map((c, i) => c * a + dessous[i] * (1 - a));
```

Dans `tests/projects-page.test.mjs`, l. 7, `import { rgb, contraste } from './helpers/couleurs.mjs';` devient `import { rgb, rgba, composer, contraste } from './helpers/couleurs.mjs';`, et les l. 559-566 (le commentaire `// Couleur en [r, g, b, a] : formes de rgb(), ou rgba() ; null sinon.`, la fonction `rgba` et la constante `composer`) sont remplacées par la seule ligne :

```js
// rgba() et composer() : helpers/couleurs.mjs (partagés avec la pastille de la barre).
```

Run : `node --test tests/projects-page.test.mjs` → PASS, rien de changé (même code, déplacé).

- [x] **Step 2 : écrire le test**

`tests/alternance.test.mjs` :

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAGES, loadPage, parseHTML, all, byClass, byTag, hasClass, text, norm, readText } from './helpers/html.mjs';
import { pageRules } from './helpers/css.mjs';
import { cascaded } from './helpers/cascade.mjs';
import { rgb, rgba, composer, contraste } from './helpers/couleurs.mjs';

/* Spec 5.7 (26/11) : Rayan est en alternance chez Maestro Media depuis
   septembre 2026. Le portfolio devient une vitrine, sans appel à
   l'embauche. */

/* ─── Pastille de la barre, sur les trois pages ────────────
   « En alternance · Maestro Media », vers le Parcours, précédée d'un point
   orange décoratif (span aria-hidden, sans texte) à 3:1 au moins sur le
   fond de la barre (fond du header composé sur --bg) ; texte à 4,5:1. Plus
   de point vert dessiné par .nav-status::before. La pastille est masquée
   sous 980 px : elle est lue à 1024 et 1440 px. */
const PASTILLE = 'En alternance · Maestro Media';
const PARCOURS = 'index.html#parcours';
const LARGES = [1024, 1440];

const racine = doc => byTag(doc, 'html')[0];
// var(--x) remplacées par leur valeur sur :root (jetons de base.css).
const resoudre = (rules, doc, v, width) => v.replace(/var\((--[\w-]+)\)/g, (_, nom) => {
    const r = cascaded(rules, racine(doc), nom, { width });
    if (r === undefined) throw new Error(`${nom} jamais définie`);
    return resoudre(rules, doc, r, width);
});
const fondDe = (rules, el, width) => cascaded(rules, el, 'background-color', { width }) ?? cascaded(rules, el, 'background', { width });
// Teinte en degrés d'une couleur [r, g, b] ; orange : de 20 à 45°.
function teinte([r, g, b]) {
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    if (max === min) return 0;
    const h = max === r ? (g - b) / (max - min) : max === g ? 2 + (b - r) / (max - min) : 4 + (r - g) / (max - min);
    return (h * 60 + 360) % 360;
}

export function ecartsPastille(page, doc = loadPage(page), rules = pageRules(doc)) {
    const liens = byClass(doc, 'nav-status');
    if (liens.length !== 1) return [`${page} : ${liens.length} pastilles dans la barre`];
    const [a] = liens, out = [];
    if (norm(text(a)) !== PASTILLE) out.push(`${page} : « ${norm(text(a))} »`);
    if (a.attrs.href !== PARCOURS) out.push(`${page} : mène à ${a.attrs.href}`);
    const enfants = all(a, n => !n.tag.startsWith('#'));
    const point = enfants.length === 1 && enfants[0].tag === 'span' && hasClass(enfants[0], 'status-dot') ? enfants[0] : null;
    if (!point) out.push(`${page} : un seul élément attendu dans la pastille, le point (span.status-dot)`);
    else {
        if (point.attrs['aria-hidden'] !== 'true') out.push(`${page} : point sans aria-hidden="true"`);
        if (norm(text(point))) out.push(`${page} : point avec du texte`);
    }
    if (rules.some(r => r.selectors.some(s => /\.nav-status::?before/.test(s)))) out.push(`${page} : .nav-status::before encore là (ancien point vert)`);
    const [header] = byTag(doc, 'header');
    for (const width of LARGES) {
        const barre = composer(rgba(resoudre(rules, doc, fondDe(rules, header, width), width)), rgb(resoudre(rules, doc, 'var(--bg)', width)));
        const texte = rgb(resoudre(rules, doc, cascaded(rules, a, 'color', { width }), width));
        if (contraste(texte, barre) < 4.5) out.push(`${page}, ${width} px : texte à ${contraste(texte, barre).toFixed(2)}:1`);
        if (!point) continue;
        const c = rgb(resoudre(rules, doc, fondDe(rules, point, width) ?? 'transparent', width));
        if (!c) { out.push(`${page}, ${width} px : point sans couleur de fond opaque`); continue; }
        if (contraste(c, barre) < 3) out.push(`${page}, ${width} px : point à ${contraste(c, barre).toFixed(2)}:1 sur la barre`);
        const h = teinte(c);
        if (h < 20 || h > 45) out.push(`${page}, ${width} px : point en teinte ${Math.round(h)}°, pas orange`);
    }
    return out;
}

for (const page of PAGES) {
    test(`${page} : pastille « ${PASTILLE} » vers le Parcours, point orange décoratif à 3:1`, () => {
        assert.deepEqual(ecartsPastille(page), []);
    });
}

const avecCss = (css, page = 'index.html') => {
    const doc = loadPage(page);
    return ecartsPastille(page, doc, pageRules(doc, { 'assets/css/base.css': css(readText('assets/css/base.css')) }));
};
const avecPage = (edit, page = 'index.html') => {
    const src = readText(page), casse = edit(src);
    assert.notEqual(casse, src, 'le défaut doit modifier la page');
    return ecartsPastille(page, parseHTML(casse));
};

test('témoin : point vert (ancien « disponible »), signalé ; point en --line, trop pâle, signalé', () => {
    assert.deepEqual(avecCss(s => `${s}\n.status-dot { background: var(--green); }\n`),
        ['index.html, 1024 px : point en teinte 133°, pas orange', 'index.html, 1440 px : point en teinte 133°, pas orange']);
    assert.deepEqual(avecCss(s => `${s}\n.status-dot { background: var(--line); }\n`).filter(e => e.includes(':1')),
        ['index.html, 1024 px : point à 1.35:1 sur la barre', 'index.html, 1440 px : point à 1.35:1 sur la barre']);
});

test('témoin : point montré aux lecteurs d\'écran, pastille vers Contact, signalés', () => {
    assert.deepEqual(avecPage(s => s.replace('<span class="status-dot" aria-hidden="true"></span>En alternance · Maestro Media',
        '<span class="status-dot"></span>En alternance · Maestro Media')), ['index.html : point sans aria-hidden="true"']);
    assert.deepEqual(avecPage(s => s.replace('class="nav-status" href="index.html#parcours"', 'class="nav-status" href="contact.html"')),
        ['index.html : mène à contact.html']);
});
```

- [x] **Step 3 : lancer, constater l'échec**

Run : `node --test tests/alternance.test.mjs`
Expected : 5 échecs. Pour chaque page : `'index.html : « Disponible — alternance 2026 »'`, `'index.html : mène à contact.html'`, `'index.html : un seul élément attendu dans la pastille, le point (span.status-dot)'`, `'index.html : .nav-status::before encore là (ancien point vert)'`. Les témoins échouent aussi tant que la pastille n'existe pas sous sa nouvelle forme.

- [x] **Step 4 : pages et feuille**

Dans `index.html:34`, `mesprojets.html:34` et `contact.html:34`, la ligne

```html
            <a class="nav-status" href="contact.html">Disponible — alternance 2026</a>
```

devient

```html
            <a class="nav-status" href="index.html#parcours"><span class="status-dot" aria-hidden="true"></span>En alternance · Maestro Media</a>
```

Dans `assets/css/base.css` :
- l. 16, après `    --green:   #7ddb92;`, ajouter la ligne `    --orange:  #f5a524;   /* état « en poste » : pastille de la barre, ligne du héros */` ;
- l. 186, `/* Indicateur de disponibilité, à droite */` devient `/* État, à droite : en alternance chez Maestro Media (spec 5.7) */` ;
- l. 206-218, la règle `.nav-status::before { … }` et le bloc `@keyframes pulse { … }` (seul usage de `pulse` dans le site) sont remplacés par :

```css
/* Point d'état orange : en poste, et non plus « disponible ». Décoratif
   (aria-hidden dans la page) : le texte porte seul le sens. Fixe : un
   point qui pulse dirait « joignable tout de suite ». */
.status-dot {
    flex: none;
    width: 6px; height: 6px;
    border-radius: 50%;
    background: var(--orange);
}
```

La règle `.nav-status` (gap de 8 px entre le point et le texte, `@media (max-width: 980px)` qui la masque) ne change pas.

- [x] **Step 5 : lancer, constater le vert, casser exprès**

Run : `node --test tests/alternance.test.mjs tests/anchors.test.mjs tests/links.test.mjs` → PASS (`index.html#parcours` devient une cible d'ancre : la section n'est pas `.reveal`, rien à signaler). Puis la suite complète : `tests 789`, `pass 789`, `fail 0`.
Casser exprès : `--orange` à `#7ddb92` dans `base.css` : les trois tests de pastille tombent (`point en teinte 133°, pas orange`). Rétablir.

- [x] **Step 6 : vérification dans Edge**

```bash
node tools/capture.mjs http://127.0.0.1:4173/ .captures/lot3/t3-accueil.png 1440
```

Ouvrir `.captures/lot3/t3-accueil-1.png` (`Read`) : à droite de la barre, point orange plein, puis « En alternance · Maestro Media » en gris ; le point ne pulse pas ; la ligne de sortie de l'outil dit `ok` (pas de débordement). Aucun Edge restant (préalable 6).

- [x] **Step 7 : commit**

```bash
git add index.html mesprojets.html contact.html assets/css/base.css tests/helpers/couleurs.mjs tests/projects-page.test.mjs tests/alternance.test.mjs
git commit -m "Lot 3 : pastille de la barre « En alternance · Maestro Media », point orange vers le Parcours"
```

---

### Task 4 : Parcours, Maestro Media en tête

Spec 5.7 : la frise commence par l'alternance chez Maestro Media, avant le Bachelor ; la pastille « EN RECHERCHE D'ALTERNANCE… » est retirée.

**Files :**
- Modify : `index.html:173-180` (pastille retirée, ligne Maestro ajoutée en tête de `.timeline`)
- Modify : `assets/css/accueil.css:214-228` (règle `.alternance-pill` retirée)
- Modify : `tests/parcours.test.mjs`

**Interfaces :**
- Consumes : `textesLus` (tâche 2).
- Produces : `ligne(item)` et `lignes(doc)` exportés par `tests/parcours.test.mjs` (`{ date, titre, etiquette, texte }` par ligne de frise, textes décodés), réutilisés par la tâche 10 dans ce même fichier.

- [x] **Step 1 : écrire le test**

Dans `tests/parcours.test.mjs`, la ligne d'import `import { loadPage, byId, byTag, text, norm } from './helpers/html.mjs';` devient :

```js
import { loadPage, parseHTML, byClass, byId, byTag, text, norm, readText } from './helpers/html.mjs';
import { loadCSS } from './helpers/css.mjs';
import { textesLus } from './helpers/textes.mjs';
```

et ajouter à la fin du fichier :

```js

/* Spec 5.7 (26/11) : la frise commence par l'alternance chez Maestro
   Media, avant le Bachelor ; textes validés par Rayan, mot pour mot. La
   pastille « EN RECHERCHE D'ALTERNANCE… » est retirée, et sa règle CSS. */
const MAESTRO = {
    date: 'Sept. 2026 – 2027',
    titre: 'Développeur full-stack · Maestro Media',
    etiquette: 'ALTERNANCE · EN COURS',
    texte: "Développement de MaestroCall, l'outil d'appels interne de l'équipe commerciale (Next.js, React, Twilio, PostgreSQL via Supabase). Rythme 3 semaines entreprise / 1 semaine école."
};

// Ligne de la frise : date, titre (sans son étiquette), étiquette, texte ; textes décodés.
export function ligne(item) {
    const lu = n => n ? textesLus(n).map(t => t.texte).join(' ') : null;
    const h3 = byTag(item, 'h3')[0], tag = byClass(item, 'timeline-tag')[0];
    return {
        date: lu(byClass(item, 'timeline-date')[0]),
        titre: h3 ? norm(textesLus({ ...h3, children: h3.children.filter(c => c !== tag) }).map(t => t.texte).join(' ')) : null,
        etiquette: lu(tag),
        texte: lu(byTag(item, 'p')[0])
    };
}
export const lignes = (doc = loadPage('index.html')) => byClass(byId(doc, 'parcours') ?? doc, 'timeline-item').map(ligne);

test('Parcours : la frise commence par la ligne Maestro Media, puis le Bachelor (spec 5.7, mot pour mot)', () => {
    const l = lignes();
    assert.deepEqual(l[0], MAESTRO);
    assert.equal(l[1]?.titre, 'Bachelor Développeur Full-Stack');
    assert.equal(l.length, 6);
});

test('Parcours : plus de pastille « en recherche d\'alternance », ni de règle .alternance-pill', () => {
    assert.equal(byClass(loadPage('index.html'), 'alternance-pill').length, 0);
    assert.deepEqual(loadCSS('assets/css/accueil.css').flatMap(r => r.selectors).filter(s => s.includes('alternance-pill')), []);
});

test('témoin : ligne Maestro Media placée après le Bachelor, signalée', () => {
    const src = readText('index.html');
    const debut = src.indexOf('<div class="timeline-item reveal">'), second = src.indexOf('<div class="timeline-item reveal">', debut + 1);
    const troisieme = src.indexOf('<div class="timeline-item reveal">', second + 1);
    const casse = src.slice(0, debut) + src.slice(second, troisieme) + src.slice(debut, second) + src.slice(troisieme);
    assert.notEqual(casse, src, 'le défaut doit modifier la page');
    assert.equal(lignes(parseHTML(casse))[0].titre, 'Bachelor Développeur Full-Stack');
});
```

- [x] **Step 2 : lancer, constater l'échec**

Run : `node --test tests/parcours.test.mjs`
Expected : 3 échecs. La frise : `+ date: '2026 — 2027'`, `+ etiquette: '3ᵉ ANNÉE · EN COURS'`, `+ titre: 'Bachelor Développeur Full-Stack'` contre `- date: 'Sept. 2026 – 2027'`… ; la pastille : `1 !== 0` ; le témoin : `+ 'Développeur web — FEMED'` contre `- 'Bachelor Développeur Full-Stack'` (il passe une fois la ligne Maestro en place).

- [x] **Step 3 : page et feuille**

Dans `index.html`, les l. 173-179

```html
                <div class="sec-head reveal"><h2>Parcours</h2></div>

                <p class="alternance-pill reveal">
                    EN RECHERCHE D'ALTERNANCE 2026-2027 · 3 SEMAINES ENTREPRISE / 1 SEMAINE ÉCOLE
                </p>

                <div class="timeline">
```

deviennent

```html
                <div class="sec-head reveal"><h2>Parcours</h2></div>

                <div class="timeline">
                    <div class="timeline-item reveal">
                        <span class="timeline-date">Sept. 2026 – 2027</span>
                        <h3>Développeur full-stack · Maestro Media <span class="timeline-tag">ALTERNANCE · EN COURS</span></h3>
                        <p>Développement de MaestroCall, l'outil d'appels interne de l'équipe commerciale
                            (Next.js, React, Twilio, PostgreSQL via Supabase). Rythme 3 semaines entreprise / 1 semaine école.</p>
                    </div>
```

(les cinq lignes suivantes de la frise ne changent pas ici ; leurs tirets passent à la tâche 10).

Dans `assets/css/accueil.css`, retirer la règle `.alternance-pill { … }` (l. 215-227) et la ligne vide qui la suit : le commentaire `/* ─── Parcours ─── */` (l. 214) est alors suivi directement de `.timeline { border-left: … }`.

- [x] **Step 4 : lancer, constater le vert**

Run : `node --test tests/parcours.test.mjs tests/first-screen.test.mjs tests/anchors.test.mjs` → PASS. Puis la suite complète : `tests 792`, `pass 792`, `fail 0`.
Casser exprès : c'est ce que fait le témoin (ligne Maestro après le Bachelor). Vérifier en plus : remettre « Rythme 3 semaines entreprise, 1 semaine école. » dans le texte de la ligne : le test de la frise tombe (texte validé mot pour mot, avec « / »). Rétablir.

- [x] **Step 5 : commit**

```bash
git add index.html assets/css/accueil.css tests/parcours.test.mjs
git commit -m "Lot 3 : Parcours, l'alternance chez Maestro Media en tête, pastille de recherche retirée"
```

---

### Task 5 : Contact, métadonnées et README, plus aucun appel à l'embauche

Spec 5.7 (Contact, test global) et 5.5 (`description` et `og:description` de l'accueil disent « en alternance chez Maestro Media »).

**Files :**
- Modify : `contact.html:14, 18, 49, 76-79` ; `index.html:14, 18` ; `README.md:3-4`
- Modify : `tests/alternance.test.mjs`

**Interfaces :**
- Consumes : `textesLus` (tâche 2), `tests/alternance.test.mjs` (tâche 3).
- Produces : `appelsALEmbauche(pages)` (texte, `title`, `meta` et attributs lus des quatre pages), `ecartsMeta(page)`, `blocAlternance(doc)`.

Les `description` et `og:description` de l'accueil n'ont pas de texte imposé par la spec (seulement « en alternance chez Maestro Media ») : les textes ci-dessous reprennent l'accroche validée et sont à faire valider par Rayan à la tâche 12.

- [x] **Step 1 : écrire le test**

Dans `tests/alternance.test.mjs`, après la ligne `import { rgb, rgba, composer, contraste } from './helpers/couleurs.mjs';`, ajouter :

```js
import { textesLus } from './helpers/textes.mjs';
```

et ajouter à la fin du fichier :

```js

/* ─── Contact et métadonnées ───────────────────────────────
   Textes de la spec 5.7, mot pour mot ; description et og:description de
   l'accueil (5.5) : nouvelles, à faire valider par Rayan (tâche 12). */
const META = {
    'index.html': {
        description: 'Rayan Madi, développeur full-stack à Paris, en alternance chez Maestro Media. Applications web complètes, du front au back : interfaces, API, bases de données, mise en production.',
        'og:description': 'Je construis des applications qui tiennent, du front au back. En alternance chez Maestro Media.'
    },
    'contact.html': {
        description: 'Contacter Rayan Madi, développeur full-stack à Paris, en alternance chez Maestro Media.',
        'og:description': "Un projet, une question technique, ou juste envie d'échanger."
    }
};
const ACCROCHE = "Un projet, une question technique, ou juste envie d'échanger.";
const BLOC = ['En alternance', 'Maestro Media, 2026-2027', '3 semaines entreprise / 1 semaine école'];

export function ecartsMeta(page, doc = loadPage(page)) {
    return Object.entries(META[page]).flatMap(([nom, attendu]) => {
        const vus = byTag(doc, 'meta').filter(m => (m.attrs.name ?? m.attrs.property) === nom).map(m => m.attrs.content);
        return vus.length === 1 && vus[0] === attendu ? [] : [`${page}, ${nom} : ${JSON.stringify(vus)}`];
    });
}

// Premier bloc de la colonne de Contact : son libellé, puis ses lignes (coupées aux <br>).
export function blocAlternance(doc = loadPage('contact.html')) {
    const [carte] = byClass(doc, 'side-card');
    if (!carte) return null;
    const [lab, p] = all(carte, n => n.tag === 'p');
    const lignes = [''];
    for (const n of p?.children ?? []) {
        if (n.tag === 'br') lignes.push('');
        else lignes[lignes.length - 1] += textesLus({ tag: '#root', attrs: {}, children: [n] }).map(t => t.texte).join(' ') || (n.tag === '#text' ? ' ' : '');
    }
    return [lab ? norm(text(lab)) : null, ...lignes.map(norm).filter(Boolean)];
}

for (const page of Object.keys(META)) {
    test(`${page} : description et og:description disent l'alternance chez Maestro Media`, () => {
        assert.deepEqual(ecartsMeta(page), []);
    });
}

test('Contact : accroche et bloc « En alternance » (spec 5.7, mot pour mot)', () => {
    const doc = loadPage('contact.html');
    assert.equal(norm(text(byClass(byClass(doc, 'contact-form-card')[0], 'lead')[0])), ACCROCHE);
    assert.deepEqual(blocAlternance(doc), BLOC);
});

/* ─── Plus d'appel à l'embauche, nulle part ────────────────
   Spec 5.7 : aucune page ne dit plus « recherche d'alternance »,
   « En recherche », « Disponible » ni « disponible immédiatement », ni dans
   le texte visible, ni dans un <title>, une <meta> ou un attribut lu.
   Casse et apostrophe indifférentes. */
const SITE = [...PAGES, '404.html'];
const INTERDITS = [/recherche d['’]alternance/i, /\ben recherche\b/i, /\bdisponible/i];
export const appelsALEmbauche = (pages = SITE.map(p => [p, loadPage(p)])) => pages.flatMap(([page, doc]) =>
    textesLus(doc).filter(t => INTERDITS.some(m => m.test(t.texte))).map(t => `${page}, ${t.ou} : « ${t.texte} »`));

test('plus aucun appel à l\'embauche sur les quatre pages (texte, title, meta, attributs lus)', () => {
    assert.deepEqual(appelsALEmbauche(), []);
});

test('témoin : « Disponible immédiatement » dans une accroche, « EN RECHERCHE D\'ALTERNANCE » en capitales, signalés', () => {
    const src = readText('contact.html');
    const casse = src.replace(`<p class="lead">${ACCROCHE}</p>`, '<p class="lead">Disponible immédiatement.</p>')
        .replace('<title>Contact | Rayan Madi</title>', "<title>EN RECHERCHE D'ALTERNANCE</title>");
    assert.notEqual(casse, src, 'le défaut doit modifier la page');
    assert.deepEqual(appelsALEmbauche([['contact.html', parseHTML(casse)]]),
        ["contact.html, <title> : « EN RECHERCHE D'ALTERNANCE »", 'contact.html, <p.lead> : « Disponible immédiatement. »']);
});
```

- [x] **Step 2 : lancer, constater l'échec**

Run : `node --test tests/alternance.test.mjs`
Expected : 5 échecs. `index.html, description : ["Rayan Madi, développeur fullstack à Paris : … En recherche d'alternance 2026-2027."]`, `index.html, og:description : ["Je construis des applications qui tiennent. Du front au back."]` ; mêmes écarts pour Contact ; accroche `'Alternance, mission, ou juste une question technique.'` ; le test global liste les deux `meta description` et `contact.html, <p.lab> : « En recherche »` ; le témoin échoue tant que l'ancienne accroche est là.

- [x] **Step 3 : Contact, accueil et README**

`contact.html` :
- l. 14 : le `content` de `<meta name="description">` devient `Contacter Rayan Madi, développeur full-stack à Paris, en alternance chez Maestro Media.` ;
- l. 18 : le `content` de `<meta property="og:description">` devient `Un projet, une question technique, ou juste envie d'échanger.` ;
- l. 49 : `<p class="lead">Alternance, mission, ou juste une question technique.</p>` devient `<p class="lead">Un projet, une question technique, ou juste envie d'échanger.</p>` ;
- l. 76-79, les lignes

```html
                            <p class="lab">En recherche</p>
                            <p>Alternance <strong>2026 — 2027</strong><br>
                               3 semaines entreprise / 1 semaine école<br>
                               Paris et Île-de-France</p>
```

deviennent

```html
                            <p class="lab">En alternance</p>
                            <p><strong>Maestro Media</strong>, 2026-2027<br>
                               3 semaines entreprise / 1 semaine école</p>
```

(« Paris et Île-de-France » disait où Rayan cherchait : sans recherche, la ligne n'a plus d'objet ; Paris reste dit dans la `description` et dans la ligne d'état du héros. Point listé pour validation à la tâche 12.)

`index.html` :
- l. 14 : le `content` de `<meta name="description">` devient `Rayan Madi, développeur full-stack à Paris, en alternance chez Maestro Media. Applications web complètes, du front au back : interfaces, API, bases de données, mise en production.` ;
- l. 18 : le `content` de `<meta property="og:description">` devient `Je construis des applications qui tiennent, du front au back. En alternance chez Maestro Media.`

`README.md:3-4` :

```markdown
Site personnel : projets, parcours et contact. Développeur full-stack à Paris,
en recherche d'alternance 2026-2027.
```

devient

```markdown
Site personnel : projets, parcours et contact. Développeur full-stack à Paris,
en alternance chez Maestro Media.
```

(le début « Site personnel : projets » reste : un témoin de `tests/readme.test.mjs` s'y ancre.)

- [x] **Step 4 : lancer, constater le vert, casser exprès**

Run : `node --test tests/alternance.test.mjs tests/readme.test.mjs` → PASS (le test du README lance le serveur de dev sur un port à lui et l'arrête). Puis la suite complète : `tests 797`, `pass 797`, `fail 0`.
Casser exprès : remettre la ligne `Paris et Île-de-France</p>` dans le bloc : « Contact : accroche et bloc » tombe. Rétablir.

- [x] **Step 5 : commit**

```bash
git add contact.html index.html README.md tests/alternance.test.mjs
git commit -m "Lot 3 : Contact et métadonnées en vitrine, plus aucun appel à l'embauche"
```

---

### Task 6 : héros et carte profil

Spec 5.1 et 5.2 : sur-titre de 13 px au moins au-dessus du `h1`, accroche à jour qui cite les quatre projets de l'accueil, ligne d'état visible à toutes les largeurs vers le Parcours, boutons inchangés ; carte profil « PARIS · EN ALTERNANCE » à 11 px au moins, Unreal sort, Django et Docker entrent.

**Files :**
- Modify : `index.html:47-51` (sur-titre, accroche, ligne d'état), `:77` (ligne de la carte), `:86`, `:90` (pastilles)
- Modify : `assets/css/accueil.css:39` (`.hero-kicker` ajouté avant `.hero h1`), `:47-53` (`.lead`, puis `.hero-status`), `:78` (`.profile-card .rl`)
- Create : `tests/hero.test.mjs`

**Interfaces :**
- Consumes : `textesLus` (tâche 2), `.status-dot` et `--orange` (tâche 3), `#parcours` (tâche 1).
- Produces : `p.hero-kicker`, `p.hero-status > a[href="index.html#parcours"]` ; `tests/hero.test.mjs` (constantes `LARGEURS`, `ACCUEIL_CSS`, helpers `taille`, `masque`, `avecCss`), que la tâche 11 complète.

- [x] **Step 1 : écrire le test**

`tests/hero.test.mjs` :

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, parseHTML, byClass, byTag, hasClass, readText } from './helpers/html.mjs';
import { pageRules } from './helpers/css.mjs';
import { cascaded } from './helpers/cascade.mjs';
import { textesLus } from './helpers/textes.mjs';

/* Spec 5.1 et 5.2 : premier écran de l'accueil. Textes mot pour mot ;
   tailles et visibilité lues dans la cascade de la page, à chaque largeur
   où elle change (seuils des @media des feuilles de l'accueil). */
const LARGEURS = [320, 375, 720, 721, 768, 820, 821, 980, 981, 1024, 1440];
const SUR_TITRE = 'Rayan Madi · Développeur full-stack';
const ACCROCHE = "Je développe des applications web complètes, du front au back : interfaces, API, bases de données, mise en production. Parmi mes derniers projets : un jeu 3D multijoueur écrit sans moteur, le site d'une ONG présente dans 13 pays, un assistant vocal à IA locale et un jeu de cartes en ligne avec sa base de données.";
const ETAT = 'En alternance chez Maestro Media · Paris';
const BOUTONS = [['Voir les projets', 'mesprojets.html'], ['Télécharger mon CV', 'assets/cv/Rayan-Madi-CV-alternance.pdf']];
const CARTE = {
    ligne: 'PARIS · EN ALTERNANCE',
    pastilles: [['Three.js', 'React', 'JavaScript', 'HTML / CSS'], ['Node.js', 'Python', 'Django', 'MySQL', 'PHP'], ['Git', 'Docker', 'Netlify', 'Figma']]
};

const elements = n => n.children.filter(c => !c.tag.startsWith('#'));
const lu = n => n ? textesLus(n).map(t => t.texte).join(' ') : null;
const nom = n => `<${n.tag}${n.attrs.class ? '.' + n.attrs.class : ''}>`;

// Taille de police reçue par l'élément (déclarée sur lui ou héritée), en px.
function taille(rules, el, width) {
    for (let n = el; n && n.tag !== '#root'; n = n.parent) {
        const v = cascaded(rules, n, 'font-size', { width });
        if (v === undefined || v === 'inherit') continue;
        const m = /^(\d*\.?\d+)px$/.exec(v);
        if (!m) throw new Error(`taille non gérée : ${v}`);
        return Number(m[1]);
    }
    return 16;
}
// Raison pour laquelle l'élément ne se voit pas (lui ou un ancêtre), ou null.
function masque(rules, el, width) {
    for (let n = el; n && n.tag !== '#root'; n = n.parent) {
        if (cascaded(rules, n, 'display', { width }) === 'none') return `display: none sur ${nom(n)}`;
        if (cascaded(rules, n, 'visibility', { width }) === 'hidden') return `visibility: hidden sur ${nom(n)}`;
    }
    return null;
}

export function ecartsHeros(doc = loadPage('index.html'), rules = pageRules(doc)) {
    const out = [];
    const [hero] = byClass(doc, 'hero'), [h1] = byTag(hero, 'h1');
    const freres = elements(h1.parent), i = freres.indexOf(h1);
    const [surTitre, lead, ligne] = [freres[i - 1], freres[i + 1], freres[i + 2]];
    if (!surTitre || !hasClass(surTitre, 'hero-kicker')) out.push('pas de p.hero-kicker juste avant le h1');
    else {
        if (lu(surTitre) !== SUR_TITRE) out.push(`sur-titre « ${lu(surTitre)} »`);
        for (const w of LARGEURS) if (taille(rules, surTitre, w) < 13) out.push(`${w} px : sur-titre à ${taille(rules, surTitre, w)} px`);
    }
    if (!lead || !hasClass(lead, 'lead')) out.push('pas de p.lead juste après le h1');
    else if (lu(lead) !== ACCROCHE) out.push(`accroche « ${lu(lead)} »`);
    const a = ligne && hasClass(ligne, 'hero-status') ? byTag(ligne, 'a')[0] : null;
    if (!a) out.push('pas de p.hero-status avec un lien juste après l\'accroche');
    else {
        if (lu(a) !== ETAT) out.push(`ligne d'état « ${lu(a)} »`);
        if (a.attrs.href !== 'index.html#parcours') out.push(`ligne d'état vers ${a.attrs.href}`);
        const html = byTag(doc, 'html')[0], avant = html.attrs.class;
        for (const js of [true, false]) {
            html.attrs.class = js ? 'js' : '';
            for (const w of LARGEURS) {
                const m = masque(rules, a, w);
                if (m) out.push(`${w} px${js ? '' : ', sans JS'} : ligne d'état masquée (${m})`);
            }
        }
        html.attrs.class = avant;
    }
    const actions = byClass(hero, 'hero-actions')[0];
    const vus = actions ? byTag(actions, 'a').map(b => [lu(b), b.attrs.href]) : [];
    if (JSON.stringify(vus) !== JSON.stringify(BOUTONS)) out.push(`boutons ${JSON.stringify(vus)}`);
    return out;
}

export function ecartsCarte(doc = loadPage('index.html'), rules = pageRules(doc)) {
    const [carte] = byClass(doc, 'profile-card'), [rl] = byClass(carte, 'rl'), out = [];
    if (lu(rl) !== CARTE.ligne) out.push(`ligne « ${lu(rl)} »`);
    for (const w of LARGEURS) if (taille(rules, rl, w) < 11) out.push(`${w} px : ligne à ${taille(rules, rl, w)} px`);
    const vues = byClass(carte, 'pills').map(p => byTag(p, 'span').map(lu));
    if (JSON.stringify(vues) !== JSON.stringify(CARTE.pastilles)) out.push(`pastilles ${JSON.stringify(vues)}`);
    return out;
}

test('héros : sur-titre de 13 px au moins avant le h1, accroche validée, ligne d\'état vers le Parcours visible à toutes les largeurs, boutons inchangés', () => {
    assert.deepEqual(ecartsHeros(), []);
});

test('carte profil : « PARIS · EN ALTERNANCE » à 11 px au moins, pastilles prouvées par les projets (Django et Docker, plus d\'Unreal)', () => {
    assert.deepEqual(ecartsCarte(), []);
});

const ACCUEIL_CSS = 'assets/css/accueil.css';
const avecCss = (ajout, f = ecartsHeros) => {
    const doc = loadPage('index.html');
    return f(doc, pageRules(doc, { [ACCUEIL_CSS]: `${readText(ACCUEIL_CSS)}\n${ajout}\n` }));
};

test('témoin : sur-titre à 12 px, signalé à chaque largeur', () => {
    assert.deepEqual(avecCss('.hero-kicker { font-size: 12px; }'), LARGEURS.map(w => `${w} px : sur-titre à 12 px`));
});

test('témoin : ligne d\'état masquée sur téléphone, signalée avec et sans JS', () => {
    assert.deepEqual(avecCss('@media (max-width: 720px) { .hero-status { display: none; } }'),
        [320, 375, 720].flatMap(w => [`${w} px : ligne d'état masquée (display: none sur <p.hero-status>)`])
            .concat([320, 375, 720].map(w => `${w} px, sans JS : ligne d'état masquée (display: none sur <p.hero-status>)`)));
});

test('témoin : Unreal revenu dans la carte, ligne de la carte à 9 px, signalés', () => {
    const src = readText('index.html'), casse = src.replace('<span>Figma</span>', '<span>Figma</span><span>Unreal</span>');
    assert.notEqual(casse, src, 'le défaut doit modifier la page');
    assert.deepEqual(ecartsCarte(parseHTML(casse)), ['pastilles [["Three.js","React","JavaScript","HTML / CSS"],["Node.js","Python","Django","MySQL","PHP"],["Git","Docker","Netlify","Figma","Unreal"]]']);
    assert.deepEqual(avecCss('.profile-card .rl { font-size: 9px; }', ecartsCarte), LARGEURS.map(w => `${w} px : ligne à 9 px`));
});
```

- [x] **Step 2 : lancer, constater l'échec**

Run : `node --test tests/hero.test.mjs`
Expected : 5 échecs. Héros : `'pas de p.hero-kicker juste avant le h1'`, `"accroche « Je développe des applications web complètes, du front au back — interfaces, … un jeu de cartes en ligne avec sa base de données. »"`, `"pas de p.hero-status avec un lien juste après l'accroche"` ; carte : `'ligne « PARIS · ALTERNANCE 2026 »'`, `'320 px : ligne à 9 px'` … `'1440 px : ligne à 9 px'`, `'pastilles [[…],["Node.js","Python","MySQL","PHP"],["Git","Netlify","Figma","Unreal"]]'`. Les témoins échouent tant que la nouvelle structure n'existe pas.

- [x] **Step 3 : page**

Dans `index.html`, les l. 47-51

```html
                        <h1>Je construis des applications <em>qui tiennent.</em></h1>
                        <p class="lead">Je développe des applications web complètes, du front au back —
                            interfaces, API, bases de données, mise en production. Parmi mes derniers projets :
                            un jeu 3D multijoueur écrit sans moteur, le site d'une ONG présente dans 13 pays,
                            un jeu de cartes en ligne avec sa base de données.</p>
```

deviennent

```html
                        <p class="hero-kicker">Rayan Madi · Développeur full-stack</p>
                        <h1>Je construis des applications <em>qui tiennent.</em></h1>
                        <p class="lead">Je développe des applications web complètes, du front au back :
                            interfaces, API, bases de données, mise en production. Parmi mes derniers projets :
                            un jeu 3D multijoueur écrit sans moteur, le site d'une ONG présente dans 13 pays,
                            un assistant vocal à IA locale et un jeu de cartes en ligne avec sa base de données.</p>
                        <p class="hero-status">
                            <a href="index.html#parcours"><span class="status-dot" aria-hidden="true"></span>En alternance chez Maestro Media · Paris</a>
                        </p>
```

Puis :
- l. 77 : `<p class="rl">PARIS · ALTERNANCE 2026</p>` devient `<p class="rl">PARIS · EN ALTERNANCE</p>` ;
- l. 86 : `<span>Node.js</span><span>Python</span><span>MySQL</span><span>PHP</span>` devient `<span>Node.js</span><span>Python</span><span>Django</span><span>MySQL</span><span>PHP</span>` ;
- l. 90 : `<span>Git</span><span>Netlify</span><span>Figma</span><span>Unreal</span>` devient `<span>Git</span><span>Docker</span><span>Netlify</span><span>Figma</span>`.

- [x] **Step 4 : feuille**

Dans `assets/css/accueil.css` :
- avant la règle `.hero h1 {` (l. 39), ajouter :

```css
/* Sur-titre : qui parle, avant ce qu'il fait (spec 5.1, 13 px au moins) */
.hero-kicker {
    margin: 0 0 14px;
    font: 600 13px/1.4 var(--mono);
    letter-spacing: .08em;
    text-transform: uppercase;
    color: var(--muted);
}

```

- dans la règle `.lead` (l. 47-53), `margin: 0 0 26px;` devient `margin: 0 0 14px;` (seul l'accueil utilise cette règle ; celle de Contact est `.contact-form-card .lead`), et après la règle, ajouter :

```css

/* Ligne d'état sous l'accroche, à toutes les largeurs (la pastille de la
   barre disparaît sous 980 px) : mène au Parcours. */
.hero-status { margin: 0 0 24px; font-size: 13.5px; line-height: 1.5; }
.hero-status a {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    padding: 4px 0;
    color: var(--muted);
    text-decoration: none;
    transition: color .25s var(--ease);
}
.hero-status a:hover, .hero-status a:focus-visible { color: var(--text); }
```

- dans la règle `.profile-card .rl` (l. 76-81), `font: 500 9px/1 var(--mono);` devient `font: 500 11px/1.2 var(--mono);`.

- [x] **Step 5 : lancer, constater le vert, casser exprès**

Run : `node --test tests/hero.test.mjs tests/first-screen.test.mjs tests/anchors.test.mjs tests/links.test.mjs` → PASS (la ligne d'état n'est pas `.reveal`). Puis la suite complète : `tests 802`, `pass 802`, `fail 0`.
Casser exprès : retirer « un assistant vocal à IA locale et » de l'accroche : le test du héros tombe (`accroche « … »`). Rétablir.

- [x] **Step 6 : vérification dans Edge**

```bash
node tools/capture.mjs http://127.0.0.1:4173/ .captures/lot3/t6-accueil.png 1440
node tools/capture.mjs http://127.0.0.1:4173/ .captures/lot3/t6-accueil.png 375
node tools/capture.mjs "http://127.0.0.1:4173/?nojs" .captures/lot3/t6-accueil-nojs.png 375
```

Ouvrir les premiers écrans : sur-titre en capitales grises au-dessus du titre, accroche, puis la ligne au point orange « En alternance chez Maestro Media · Paris » (aussi sans JS, à 375 px), boutons dessous ; carte profil : « PARIS · EN ALTERNANCE » lisible, Django dans « Back & données », Docker dans « Outils ». Sortie de l'outil : `ok` partout. Aucun Edge restant.

- [x] **Step 7 : commit**

```bash
git add index.html assets/css/accueil.css tests/hero.test.mjs
git commit -m "Lot 3 : héros avec sur-titre, accroche à jour et ligne d'état ; carte profil en alternance, Django et Docker"
```

---

### Task 7 : couleurs, `--dim`, `--accent` et accent codé en dur

Spec 5.4 et 8.1 : `--text`, `--muted`, `--dim` et `--accent` à 4,5:1 au moins, sans arrondi, sur `--bg` et `--surface` ; le texte `#14171c` des boutons pleins aussi sur l'accent ; les couleurs codées en dur suivent le nouvel accent.

**Files :**
- Modify : `assets/css/base.css:14-15`
- Modify : `mesprojets.html:274`, `contact.html:136` (nœuds cachés), `404.html:8, 27, 35`
- Modify : `tests/helpers/css.mjs` (export `jetons`), `tests/publish.test.mjs:308`, `tests/projects-page.test.mjs:468`
- Create : `tests/lisibilite.test.mjs`

**Interfaces :**
- Produces : `jetons(css = base.css) → { '--bg': '#14171c', … }` dans `tests/helpers/css.mjs` (propriétés personnalisées de `:root` hors `@media`), réutilisé par la tâche 9 ; `tests/lisibilite.test.mjs` (constante `SITE`), que la tâche 8 complète.

- [x] **Step 1 : helper et test**

Ajouter à la fin de `tests/helpers/css.mjs` (`readText` et `parseCSS` y sont déjà) :

```js

/** Propriétés personnalisées de :root (hors @media) d'une feuille, par
    défaut base.css : { '--bg': '#14171c', … }. */
export const jetons = (css = readText('assets/css/base.css')) => Object.assign({}, ...parseCSS(css)
    .filter(r => r.selectors.includes(':root') && !r.at.length)
    .map(r => Object.fromEntries(Object.entries(r.decls).filter(([k]) => k.startsWith('--')))));
```

`tests/lisibilite.test.mjs` :

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { PAGES, ROOT, readText } from './helpers/html.mjs';
import { jetons } from './helpers/css.mjs';
import { rgb, contraste } from './helpers/couleurs.mjs';

/* Spec 5.4 : lisibilité. Les quatre pages du site et ce qu'elles chargent. */
const SITE = [...PAGES, '404.html'];

/* ─── Jetons de couleur ────────────────────────────────────
   Spec 8.1 : --text, --muted, --dim et --accent à 4,5:1 au moins, sans
   arrondi, sur --bg et sur --surface ; spec 5.4 : le texte #14171c des
   boutons pleins aussi, sur l'accent. */
const TEXTES = ['--text', '--muted', '--dim', '--accent'];
const FONDS = ['--bg', '--surface'];
const TEXTE_BOUTON = '#14171c';

export function contrastesFaibles(j = jetons()) {
    const out = [];
    const verifier = (texte, nomTexte, fond, nomFond) => {
        const r = contraste(rgb(texte), rgb(fond));
        if (!(r >= 4.5)) out.push(`${nomTexte} (${texte}) sur ${nomFond} (${fond}) : ${r.toFixed(3)}:1`);
    };
    for (const t of TEXTES) for (const f of FONDS) verifier(j[t], t, j[f], f);
    verifier(TEXTE_BOUTON, 'texte des boutons pleins', j['--accent'], '--accent');
    return out;
}

test('jetons de base.css : --text, --muted, --dim et --accent à 4,5:1 au moins sur --bg et --surface, texte des boutons pleins aussi', () => {
    assert.deepEqual(contrastesFaibles(), []);
});

test('jetons : --dim et --accent aux valeurs de la spec 5.4', () => {
    const j = jetons();
    assert.deepEqual([j['--dim'], j['--accent']], ['#7d8897', '#f5436f']);
});

test('témoin : l\'ancien accent, à 4,499:1 sur --surface, est signalé (aucun arrondi)', () => {
    assert.deepEqual(contrastesFaibles({ ...jetons(), '--accent': '#f43f6e' }), ['--accent (#f43f6e) sur --surface (#1c2027) : 4.499:1']);
});

/* Spec 5.4 : les couleurs codées en dur suivent le nouvel accent (nœuds
   cachés de Projets et Contact, page 404 et son icône) ; les halos en
   rgba(244, 63, 110, …) ne changent pas. Fichiers du site : les quatre
   pages, les feuilles et scripts de assets/, les SVG de assets/img/. */
const ANCIEN_ACCENT = /#f43f6e|%23f43f6e/i;
const fichiersDuSite = () => [
    ...SITE,
    ...readdirSync(new URL('assets/', ROOT), { recursive: true }).map(f => `assets/${f.replaceAll('\\', '/')}`)
        .filter(f => /\.(css|js|svg)$/.test(f) && !f.startsWith('assets/vendor/'))
];
export const ancienAccent = (fichiers = fichiersDuSite(), lire = readText) => fichiers.filter(f => ANCIEN_ACCENT.test(lire(f)));

test('plus aucun #f43f6e codé en dur dans les fichiers du site', () => {
    assert.deepEqual(ancienAccent(), []);
});

test('témoin : #f43f6e remis dans une feuille ou dans une icône en data:, signalé', () => {
    const lire = f => f === 'assets/css/projets.css' ? `${readText(f)}\n.x { color: #F43F6E; }` : f === '404.html' ? "<link rel=\"icon\" href=\"data:image/svg+xml,%3Crect fill='%23f43f6e'/%3E\">" : readText(f);
    assert.deepEqual(ancienAccent(['index.html', '404.html', 'assets/css/projets.css'], lire), ['404.html', 'assets/css/projets.css']);
});
```

- [x] **Step 2 : lancer, constater l'échec**

Run : `node --test tests/lisibilite.test.mjs`
Expected : 4 échecs. Contrastes : `'--dim (#5f6b7a) sur --bg (#14171c) : 3.311:1'`, `'--dim (#5f6b7a) sur --surface (#1c2027) : 3.012:1'`, `'--accent (#f43f6e) sur --surface (#1c2027) : 4.499:1'` ; valeurs : `['#5f6b7a', '#f43f6e']` ; le témoin liste en plus les deux écarts de `--dim` ; codé en dur : `['mesprojets.html', 'contact.html', '404.html', 'assets/css/base.css']`.

- [x] **Step 3 : couleurs**

`assets/css/base.css`, l. 14-15 :

```css
    --dim:     #5f6b7a;
    --accent:  #f43f6e;
```

deviennent

```css
    --dim:     #7d8897;   /* 5,00:1 sur --bg, 4,54:1 sur --surface (spec 5.4) */
    --accent:  #f5436f;   /* 4,60:1 sur --surface, 5,06:1 sur --bg (spec 5.4) */
```

(ne pas écrire l'ancienne valeur dans un commentaire : le test des couleurs codées en dur la verrait.)

- `mesprojets.html:274` : `color: '#f43f6e'` devient `color: '#f5436f'` ;
- `contact.html:136` : `color: '#f43f6e'` devient `color: '#f5436f'` ;
- `404.html:8` : dans l'icône en `data:`, `fill='%23f43f6e'` devient `fill='%23f5436f'` ;
- `404.html:27` : `color: #f43f6e;` devient `color: #f5436f;` ;
- `404.html:35` : `background: #f43f6e;` devient `background: #f5436f;`.

Les `rgba(244, 63, 110, …)` (halos, ombres, sélection) ne changent pas.

- [x] **Step 4 : témoins existants qui s'ancrent sur les anciennes valeurs**

- `tests/publish.test.mjs:308` : `['fond du bouton en #d0335c (3,69:1)', 'background: #f43f6e;', 'background: #d0335c;', …` devient `['fond du bouton en #d0335c (3,69:1)', 'background: #f5436f;', 'background: #d0335c;', …` (le reste de la ligne ne change pas ; `swap` exige une occurrence unique, `background: #f5436f;` n'apparaît qu'une fois).
- `tests/projects-page.test.mjs:468` : `var(--dim)` passe à 5,00:1, le témoin ne prouverait plus rien. La ligne

```js
    ['phrase sur l\'IA en var(--dim)', remplace(/(\.page-head \.page-intro \{[^}]*?)color: #a8b2c0;/, '$1color: var(--dim);'), lis,
```

devient

```js
    ['phrase sur l\'IA dans l\'ancien --dim (#5f6b7a, avant le lot 3)', remplace(/(\.page-head \.page-intro \{[^}]*?)color: #a8b2c0;/, '$1color: #5f6b7a;'), lis,
```

(la ligne suivante, `['1440 px, .page-intro : contraste 3.31:1 sur --bg'], []],`, ne change pas.)

- [x] **Step 5 : lancer, constater le vert, casser exprès**

Run : `node --test tests/lisibilite.test.mjs tests/projects-page.test.mjs tests/publish.test.mjs tests/projects-home.test.mjs` → PASS (le test de la page 404 recalcule ses contrastes avec `#f5436f`). Puis la suite complète : `tests 807`, `pass 807`, `fail 0`.
Casser exprès : remettre `--dim: #5f6b7a;` : le test des jetons tombe (`3.311:1`). Rétablir.

- [x] **Step 6 : commit**

```bash
git add assets/css/base.css mesprojets.html contact.html 404.html tests/helpers/css.mjs tests/lisibilite.test.mjs tests/publish.test.mjs tests/projects-page.test.mjs
git commit -m "Lot 3 : --dim et --accent au contraste AA partout, accent codé en dur à jour"
```

---

### Task 8 : aucun texte sous 11 px

Spec 5.4 et 8.1 : chaque `font-size` et chaque taille de raccourci `font` des feuilles des quatre pages à 11 px au moins, hors sélecteurs qui visent `.icon`. Les 16 déclarations relevées le 07/10 sont aujourd'hui 14 : `.profile-card .rl` est passée à 11 px (tâche 6) et `.alternance-pill` a disparu (tâche 4).

**Files :**
- Modify : `assets/css/base.css`, `accueil.css`, `contact.css`, `projets.css` (14 déclarations, table du step 3 ; bloc `@container` de `projets.css`)
- Modify : `tests/lisibilite.test.mjs` ; `tests/lightbox.test.mjs:981-1001` ; `tests/projects-page.test.mjs:753-756` ; `tests/projects-home.test.mjs:325-331, 349, 376`

**Interfaces :**
- Consumes : `tests/lisibilite.test.mjs` (tâche 7).
- Produces : `feuilles()` et `textesTropPetits(sources)` dans `tests/lisibilite.test.mjs` ; constantes `CHASSE = 7.59`, `HAUT_TEXTE = 18`, `BAS_TEXTE = 5` dans `tests/projects-home.test.mjs` (lues par la tâche 11).

- [x] **Step 1 : écrire le test**

Dans `tests/lisibilite.test.mjs`, les imports

```js
import { PAGES, ROOT, readText } from './helpers/html.mjs';
import { jetons } from './helpers/css.mjs';
```

deviennent

```js
import { EXTERNAL, PAGES, ROOT, all, loadPage, readText, text } from './helpers/html.mjs';
import { jetons, parseCSS } from './helpers/css.mjs';
```

et ajouter à la fin du fichier :

```js

/* ─── Aucun texte sous 11 px ───────────────────────────────
   Spec 5.4 et 8.1 : chaque déclaration font-size, ou taille du raccourci
   font, des feuilles des quatre pages (fichiers liés, blocs <style> et
   attributs style), hors sélecteurs qui visent une icône (.icon). Taille
   en px, ou le minimum d'un clamp() en px ; toute autre forme est signalée
   « non gérée » plutôt qu'ignorée. Étiquettes de la galaxie et HUD
   compris (règles de accueil.css). */
const PX = /^(\d*\.?\d+)px$/;
const viseIcone = s => /\.icon(?![\w-])[^\s>+~]*$/.test(s);

/** Plus petite taille en px d'une valeur de font-size, ou NaN. */
function pxMin(v) {
    const c = /^clamp\(\s*([^,]+),/.exec(v);
    const m = PX.exec(c ? c[1].trim() : v);
    return m ? Number(m[1]) : NaN;
}
/** Taille du raccourci font (« 600 11px/1.9 var(--mono) » : 11px). */
const tailleDuRaccourci = v => v.split(/\s+/).find(t => /^(\d*\.?\d+(px|r?em|%)|clamp\()/.test(t))?.split('/')[0] ?? '';

/** Feuilles du site : nom lisible -> texte CSS. */
export function feuilles() {
    const vues = new Map();
    for (const page of SITE) {
        const doc = loadPage(page);
        for (const n of all(doc, n => n.tag === 'style' || (n.tag === 'link' && n.attrs.rel === 'stylesheet' && !EXTERNAL.test(n.attrs.href)))) {
            if (n.tag === 'style') vues.set(`${page} <style>`, text(n));
            else vues.set(n.attrs.href, readText(n.attrs.href));
        }
        for (const el of all(doc, n => n.attrs.style)) vues.set(`${page} <${el.tag} style>`, `* { ${el.attrs.style} }`);
    }
    return vues;
}

export function textesTropPetits(sources = feuilles()) {
    const out = [];
    for (const [nom, css] of sources) {
        for (const r of parseCSS(css)) {
            if (r.at.some(a => a.startsWith('@keyframes'))) continue;
            const selecteurs = r.selectors.filter(s => !viseIcone(s)).join(', ');
            if (!selecteurs) continue;
            for (const p of ['font-size', 'font']) {
                if (r.decls[p] === undefined) continue;
                const px = pxMin(p === 'font' ? tailleDuRaccourci(r.decls.font) : r.decls[p]);
                if (Number.isNaN(px)) out.push(`${nom} : ${selecteurs} { ${p}: ${r.decls[p]} }, taille non gérée`);
                else if (px < 11) out.push(`${nom} : ${selecteurs}, ${px} px`);
            }
        }
    }
    return out;
}

test('aucun texte sous 11 px dans les feuilles des quatre pages (icônes exceptées)', () => {
    assert.deepEqual(textesTropPetits(), []);
});

test('témoin : raccourci font à 10 px signalé, taille en em non gérée signalée, icône à 9 px ignorée', () => {
    const css = '.a { font: 600 10px/1 var(--mono); }\n.b .icon { font-size: 9px; }\n.c { font-size: .6em; }\n.d, .d .icon { font-size: 8px; }\n.e { font-size: clamp(9px, 2vw, 14px); }';
    assert.deepEqual(textesTropPetits(new Map([['essai.css', css]])), [
        'essai.css : .a, 10 px',
        'essai.css : .c { font-size: .6em }, taille non gérée',
        'essai.css : .d, 8 px',
        'essai.css : .e, 9 px'
    ]);
});
```

- [x] **Step 2 : lancer, constater l'échec**

Run : `node --test tests/lisibilite.test.mjs`
Expected : 1 échec (le témoin passe), qui liste exactement :

```
'assets/css/base.css : .lab, 9.5 px'
'assets/css/accueil.css : .node-link, 10 px'
'assets/css/accueil.css : .hud, 9 px'
'assets/css/accueil.css : .sec-head a, 10.5 px'
'assets/css/accueil.css : .badge, 9 px'
'assets/css/accueil.css : .project-title p, 8.5 px'
'assets/css/accueil.css : .timeline-date, 9.5 px'
'assets/css/accueil.css : .timeline-tag, 8.5 px'
'assets/css/projets.css : .page-head .count, 10 px'
'assets/css/projets.css : .play-demo, 9.5 px'
'assets/css/projets.css : .badge-live, 9.5 px'
'assets/css/projets.css : .project-kicker, 9.5 px'
'assets/css/projets.css : .video-lightbox-title, 10.5 px'
'assets/css/contact.css : .form-group label, 9.5 px'
```

- [x] **Step 3 : les 14 déclarations**

Dans chaque règle, seule la déclaration `font` citée change (lignes à HEAD `f8f3d1b` ; celles de `accueil.css` sont décalées par les tâches 4 et 6, chercher le sélecteur) :

| Fichier (ligne à HEAD) | Règle | Avant | Après |
|---|---|---|---|
| `base.css:99` | `.lab` | `font: 600 9.5px/1 var(--mono);` | `font: 600 11px/1 var(--mono);` |
| `accueil.css:92` | `.node-link` | `font: 600 10px/1 var(--mono);` | `font: 600 11px/1 var(--mono);` |
| `accueil.css:110` | `.hud` | `font: 600 9px/1.7 var(--mono);` | `font: 600 11px/1.7 var(--mono);` |
| `accueil.css:133` | `.sec-head a` | `font: 600 10.5px/1 var(--mono);` | `font: 600 11px/1 var(--mono);` |
| `accueil.css:193` | `.badge` | `font: 600 9px/1 var(--mono);` | `font: 600 11px/1 var(--mono);` |
| `accueil.css:209` | `.project-title p` | `font: 500 8.5px/1 var(--mono);` | `font: 500 11px/1.2 var(--mono);` |
| `accueil.css:244` | `.timeline-date` | `font: 600 9.5px/1 var(--mono);` | `font: 600 11px/1 var(--mono);` |
| `accueil.css:251` | `.timeline-tag` | `font: 600 8.5px/1 var(--mono);` | `font: 600 11px/1 var(--mono);` |
| `contact.css:50` | `.form-group label` | `font: 600 9.5px/1 var(--mono);` | `font: 600 11px/1 var(--mono);` |
| `projets.css:24` | `.page-head .count` | `font: 500 10px/1 var(--mono);` | `font: 500 11px/1 var(--mono);` |
| `projets.css:71` | `.play-demo` | `font: 600 9.5px/1 var(--mono);` | `font: 600 11px/1 var(--mono);` |
| `projets.css:106` | `.badge-live` | `font: 600 9.5px/1 var(--mono);` | `font: 600 11px/1 var(--mono);` |
| `projets.css:114` | `.project-kicker` | `font: 600 9.5px/1 var(--mono);` | `font: 600 11px/1 var(--mono);` |
| `projets.css:251` | `.video-lightbox-title` | `font: 600 10.5px/1.35 var(--mono);` | `font: 600 11px/1.35 var(--mono);` |

`.badge .icon { font-size: 9px; }` (`accueil.css:200`) est une icône : inchangée.

Bouton de démo à 11 px (mesuré dans la copie du dépôt : il touchait « Battle of Roles » écrit dans la vignette, cadres de 274 à 279 px en « DÉMO », de 431 à 450 px en « DÉMO VIDÉO ») : dans `projets.css`, les l. 81-89

```css
/* Vignette de moins de 430 px de large (téléphone, ou colonne étroite
   entre 821 et 900 px) : « DÉMO VIDÉO » recouvrait la fin de « Roles »,
   écrit dans l'image de Battle of Roles (mesuré dans Edge le 26/11). Le
   bouton y dit « DÉMO » et se place comme le badge des vignettes de
   l'accueil ; son nom accessible (aria-label) ne change pas. */
@container (max-width: 430px) {
    .play-demo { top: 9px; right: 9px; padding: 6px 10px; }
```

deviennent

```css
/* Vignette de 450 px de large au plus (téléphone, ou colonne étroite
   entre 821 et 1000 px) : « DÉMO VIDÉO » recouvrait la fin de « Roles »,
   écrit dans l'image de Battle of Roles (mesuré dans Edge le 26/11 ; le
   seuil passe de 430 à 450 px avec le libellé à 11 px, lot 3). Le bouton y
   dit « DÉMO » et se place comme le badge des vignettes de l'accueil ; son
   nom accessible (aria-label) ne change pas. Padding de 9 px : à 10, il
   touchait encore « Battle of Roles » dans un cadre de 274 à 279 px. */
@container (max-width: 450px) {
    .play-demo { top: 9px; right: 9px; padding: 6px 9px; }
```

(la ligne `.play-demo-long { display: none; }` et l'accolade fermante suivent sans changement.)

- [x] **Step 4 : tests existants qui s'ancrent sur les anciennes tailles**

`tests/projects-page.test.mjs:753-756`, les deux premiers témoins de `DEFAUTS_BOUTON_TEXTE` sont remplacés par ces quatre (le troisième, « vignette de Battle of Roles remplacée », ne change pas) :

```js
    ['libellé long gardé partout (bloc @container retiré)', () => avecFeuille(remplace(/@container \(max-width: 450px\) \{[\s\S]*?\n\}/, '')),
        'battle : « DÉMO VIDÉO » sur « Battle of Roles », cadres de 274 à 450 px'],
    ['libellé court seulement sous 380 px', () => avecFeuille(remplace('@container (max-width: 450px)', '@container (max-width: 380px)')),
        'battle : « DÉMO VIDÉO » sur « Battle of Roles », cadres de 381 à 450 px'],
    ['seuil d\'avant le lot 3 (430 px) avec le libellé à 11 px', () => avecFeuille(remplace('@container (max-width: 450px)', '@container (max-width: 430px)')),
        'battle : « DÉMO VIDÉO » sur « Battle of Roles », cadres de 431 à 450 px'],
    ['libellé court avec son padding d\'avant (10 px)', () => avecFeuille(remplace('.play-demo { top: 9px; right: 9px; padding: 6px 9px; }', '.play-demo { top: 9px; right: 9px; padding: 6px 10px; }')),
        'battle : « DÉMO » sur « Battle of Roles », cadres de 274 à 279 px'],
```

`tests/lightbox.test.mjs`, titre de la lightbox à 11 px (valeurs relevées en jouant le test) :
- l. 981-983, le commentaire se termine désormais ainsi (ajouter deux lignes après `// était en y -44 à -12 et le bas de la vidéo en y 886.`) :

```js
// était en y -44 à -12 et le bas de la vidéo en y 886. Titre à 11 px depuis le
// lot 3 (spec 5.4) : le × mord de 5 px (interligne 1) ou 5,15 px (1,35) sur la
// vidéo quand le titre perd sa hauteur minimale.
```

- l. 996 : `.replace('10.5px/1.35', '10.5px/1'))` devient `.replace('11px/1.35', '11px/1'))` ;
- l. 997 : `'1440×900, sniper.mp4 (1280×720) : × sur la vidéo (5.5 px)'` devient `'1440×900, sniper.mp4 (1280×720) : × sur la vidéo (5 px)'` ;
- l. 999 : `['1440×900, aithan.mp4 (1280×720) : × sur la vidéo (5.8']],` devient `['1440×900, aithan.mp4 (1280×720) : × sur la vidéo (5.15 px)']],` ;
- l. 1000 : `swap('10.5px/1.35', '10.5px/1.2')` devient `swap('11px/1.35', '11px/1.2')`.

`tests/projects-home.test.mjs`, étiquettes de la galaxie à 11 px :
- l. 325-331, l'approximation de la boîte de texte devient :

```js
   - la boîte du texte est calculée, pas mesurée. Police à chasse fixe de
     11 px depuis le lot 3 (spec 5.4 ; 10 px avant), interlettrage 0,09 em
     (.node-link, accueil.css) : 7,59 px par caractère avec une chasse de
     0,6 em, celle des polices de téléphone (SF Mono, Roboto Mono, Droid
     Sans Mono) ; Consolas, sous Windows, n'en fait que 0,55 em. Hauteur
     13 px (12 px mesurés dans Edge à 10 px, à l'échelle) ; centrée
     horizontalement sur le nœud, de 18 à 5 px au-dessus du `top` que
     scene.js pose (padding de 6 px sous le texte).
```

- l. 349 : `const CHASSE = 6.9;` devient

```js
const CHASSE = 7.59;   // 11 px × (0,6 + 0,09)
const HAUT_TEXTE = 18, BAS_TEXTE = 5;   // au-dessus du top posé par scene.js
```

- l. 376 : `haut: top - 17, bas: top - 5 };` devient `haut: top - HAUT_TEXTE, bas: top - BAS_TEXTE };`.

Mesuré dans la copie du dépôt : avec ces valeurs, aucun recouvrement, seul `375 px : sniper` hors cadre, et les témoins d'AITHAN gardent leurs listes. (À l'exécution : plus aucun nœud hors cadre, celui de Line ayant été rapproché à x -195 à la tâche 2.)

- [x] **Step 5 : lancer, constater le vert, casser exprès**

Run : `node --test tests/lisibilite.test.mjs tests/projects-page.test.mjs tests/lightbox.test.mjs tests/projects-home.test.mjs` → PASS. Puis la suite complète : `tests 811`, `pass 811`, `fail 0`.
Casser exprès : `.badge` à `font: 600 9px/1 var(--mono);` : le test des tailles tombe (`assets/css/accueil.css : .badge, 9 px`) ; seuil `@container` remis à 430 px : « le bouton de démo reste à 2 px au moins du texte » tombe (`cadres de 431 à 450 px`). Rétablir.

- [x] **Step 6 : vérification dans Edge**

```bash
node tools/capture.mjs http://127.0.0.1:4173/mesprojets .captures/lot3/t8-projets.png 375
node tools/capture.mjs http://127.0.0.1:4173/mesprojets .captures/lot3/t8-projets.png 1024
node tools/capture.mjs http://127.0.0.1:4173/ .captures/lot3/t8-accueil.png 1440
```

Regarder : « DÉMO » de Battle of Roles à côté de « Battle of Roles », pas dessus (375 et 1024 px) ; sur-titres des fiches, ligne de comptage, étiquettes de la galaxie, HUD, dates et étiquettes du Parcours lisibles ; aucune pastille ni étiquette coupée. Sortie `ok`. Aucun Edge restant.

- [x] **Step 7 : commit**

```bash
git add assets/css/base.css assets/css/accueil.css assets/css/contact.css assets/css/projets.css tests/lisibilite.test.mjs tests/projects-page.test.mjs tests/lightbox.test.mjs tests/projects-home.test.mjs
git commit -m "Lot 3 : plus aucun texte sous 11 px, bouton de démo court jusqu'à 450 px"
```

---

### Task 9 : partage, favicon et bannière aux couleurs actuelles

Spec 5.5 : `favicon.svg` et `og-banner.png` (1200 × 630) refaits avec l'identité actuelle (accent rose, fond sombre ; ils gardaient l'ancienne identité violette). La bannière est rendue dans Edge à partir d'un gabarit HTML, aux couleurs de `base.css` et dans les polices du site ; elle reprend les textes validés du premier écran (sur-titre, titre, ligne d'état), aucun texte nouveau.

**Files :**
- Modify (remplacés) : `assets/img/favicon.svg`, `assets/img/og-banner.png`
- Modify : `README.md` (ligne `tools/` de « Organisation »)
- Create : `tools/banniere.mjs`, `tests/helpers/png.mjs`, `tests/partage.test.mjs`

**Interfaces :**
- Consumes : `jetons()` (tâche 7) ; `--orange` (tâche 3) ; `launch`, `lancerPuisFermer`, `evaluer` de `tools/capture.mjs`.
- Produces : `node tools/banniere.mjs [cible.png]` ; exports `LARGEUR`, `HAUTEUR`, `jetons(css)`, `gabarit(jetons)`, `main(args, { lancer, processus })` ; `pngSize(buf)`, `pngPixels(buf)` (`{ width, height, rgb(x, y) }`), `fauxPng(l, h, couleur)` dans `tests/helpers/png.mjs`.

- [x] **Step 1 : helper PNG**

`tests/helpers/png.mjs` :

```js
// PNG pour les tests : dimensions, pixels (8 bits par canal, RVB ou RVBA,
// sans entrelacement : ce que rend Page.captureScreenshot d'Edge) et PNG
// fabriqué pour les témoins. node:zlib seul, aucune dépendance.
import { crc32, deflateSync, inflateSync } from 'node:zlib';

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// Blocs du fichier, dans l'ordre : { type, data }.
function blocs(buf) {
    if (!buf.subarray(0, 8).equals(SIGNATURE)) throw new Error('pas un PNG');
    const out = [];
    for (let o = 8; o < buf.length; ) {
        const n = buf.readUInt32BE(o), type = buf.toString('latin1', o + 4, o + 8);
        if (o + 12 + n > buf.length) throw new Error(`bloc ${type} tronqué`);
        out.push({ type, data: buf.subarray(o + 8, o + 8 + n) });
        o += 12 + n;
    }
    if (out[0]?.type !== 'IHDR') throw new Error('PNG sans IHDR en tête');
    return out;
}

export function pngSize(buf) {
    const [ihdr] = blocs(buf);
    return { width: ihdr.data.readUInt32BE(0), height: ihdr.data.readUInt32BE(4) };
}

/** { width, height, rgb(x, y) -> [r, g, b] } ; les filtres PNG 0 à 4 sont défaits. */
export function pngPixels(buf) {
    const b = blocs(buf), ihdr = b[0].data;
    const width = ihdr.readUInt32BE(0), height = ihdr.readUInt32BE(4);
    const [profondeur, type, entrelacement] = [ihdr[8], ihdr[9], ihdr[12]];
    const canaux = { 2: 3, 6: 4 }[type];
    if (profondeur !== 8 || !canaux || entrelacement !== 0) {
        throw new Error(`PNG non géré : profondeur ${profondeur}, type ${type}, entrelacement ${entrelacement}`);
    }
    const brut = inflateSync(Buffer.concat(b.filter(x => x.type === 'IDAT').map(x => x.data)));
    const ligne = width * canaux, px = Buffer.alloc(ligne * height);
    for (let y = 0; y < height; y++) {
        const filtre = brut[y * (ligne + 1)], src = y * (ligne + 1) + 1, dst = y * ligne;
        for (let i = 0; i < ligne; i++) {
            const a = i >= canaux ? px[dst + i - canaux] : 0;
            const h = y > 0 ? px[dst - ligne + i] : 0;
            const c = y > 0 && i >= canaux ? px[dst - ligne + i - canaux] : 0;
            const p = a + h - c, pa = Math.abs(p - a), pb = Math.abs(p - h), pc = Math.abs(p - c);
            const predit = [0, a, h, (a + h) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? h : c][filtre];
            if (predit === undefined) throw new Error(`filtre PNG inconnu : ${filtre}`);
            px[dst + i] = (brut[src + i] + predit) & 0xff;
        }
    }
    return { width, height, rgb: (x, y) => { const o = (y * width + x) * canaux; return [px[o], px[o + 1], px[o + 2]]; } };
}

/** PNG RVB fabriqué pour les témoins : couleur(x, y) -> [r, g, b], filtre 0. */
export function fauxPng(width, height, couleur) {
    const brut = Buffer.alloc((width * 3 + 1) * height);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) brut.set(couleur(x, y), y * (width * 3 + 1) + 1 + x * 3);
    }
    const bloc = (type, data) => {
        const t = Buffer.from(type, 'latin1'), taille = Buffer.alloc(4), crc = Buffer.alloc(4);
        taille.writeUInt32BE(data.length);
        crc.writeUInt32BE(crc32(Buffer.concat([t, data])));
        return Buffer.concat([taille, t, data, crc]);
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 2;
    return Buffer.concat([SIGNATURE, bloc('IHDR', ihdr), bloc('IDAT', deflateSync(brut)), bloc('IEND', Buffer.alloc(0))]);
}
```

(Le décodeur a été vérifié sur l'`og-banner.png` actuelle, RVB 8 bits : 66,1 % de pixels violets, coins du bas en `rgb(33, 18, 68)`.)

- [x] **Step 2 : outil de la bannière**

`tools/banniere.mjs` :

```js
// Bannière de partage (og:image des trois pages, aperçu du README) :
// 1200 x 630, aux couleurs de :root dans base.css et dans les polices du
// site, rendue par Edge sans interface. Aucune dépendance.
//
//   node tools/banniere.mjs [cible.png]        par défaut assets/img/og-banner.png
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { evaluer, launch, lancerPuisFermer } from './capture.mjs';

export const LARGEUR = 1200, HAUTEUR = 630;
const CIBLE = 'assets/img/og-banner.png';
const BASE_CSS = new URL('../assets/css/base.css', import.meta.url);
const POLICE = 'https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;700&display=swap';
const USAGE = 'usage : node tools/banniere.mjs [cible.png]';
const UTILES = ['--bg', '--text', '--muted', '--dim', '--accent', '--orange', '--mono', '--display'];

/** Propriétés personnalisées du premier bloc :root d'une feuille (commentaires retirés). */
export function jetons(css) {
    const racine = /:root\s*\{([^}]*)\}/.exec(css.replace(/\/\*[\s\S]*?\*\//g, ''));
    if (!racine) throw new Error('bloc :root introuvable');
    return Object.fromEntries([...racine[1].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(m => [m[1], m[2].trim().replace(/\s+/g, ' ')]));
}

/** Page HTML de la bannière : textes du premier écran, couleurs et polices du site. */
export function gabarit(j) {
    for (const k of UTILES) if (!j[k]) throw new Error(`jeton ${k} absent de base.css`);
    return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<link rel="stylesheet" href="${POLICE}">
<style>
    * { box-sizing: border-box; }
    html, body { margin: 0; width: ${LARGEUR}px; height: ${HAUTEUR}px; overflow: hidden; }
    /* Un fond sombre éclairé d'une seule source, le halo rose du haut du site */
    body {
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        padding: 64px 80px 56px;
        background: radial-gradient(ellipse 75% 70% at 50% -12%, rgba(244, 63, 110, .30) 0%, transparent 64%), ${j['--bg']};
        color: ${j['--text']};
        font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
    }
    .logo { display: flex; align-items: center; gap: 14px; margin: 0; font: 700 26px/1 ${j['--display']}; letter-spacing: -.01em; }
    .logo::before { content: ""; width: 16px; height: 16px; border-radius: 3px; background: ${j['--accent']}; box-shadow: 0 0 0 5px rgba(244, 63, 110, .16); }
    .kicker { margin: 0 0 22px; font: 600 22px/1.4 ${j['--mono']}; letter-spacing: .08em; text-transform: uppercase; color: ${j['--muted']}; }
    h1 { margin: 0; font: 700 72px/1.05 ${j['--display']}; letter-spacing: -.035em; }
    h1 em { font-style: normal; color: ${j['--accent']}; }
    .etat { display: flex; align-items: center; gap: 14px; margin: 28px 0 0; font-size: 24px; color: ${j['--muted']}; }
    .etat::before { content: ""; width: 10px; height: 10px; border-radius: 50%; background: ${j['--orange']}; }
    .site { margin: 0; font: 500 20px/1 ${j['--mono']}; letter-spacing: .04em; color: ${j['--dim']}; }
</style>
</head>
<body>
    <p class="logo">RM</p>
    <main>
        <p class="kicker">Rayan Madi · Développeur full-stack</p>
        <h1>Je construis des applications <em>qui tiennent.</em></h1>
        <p class="etat">En alternance chez Maestro Media · Paris</p>
    </main>
    <p class="site">madirayanportfolio.netlify.app</p>
</body>
</html>
`;
}

// `lancer` remplace launch, `processus` remplace process (tests).
export async function main(args, { lancer = launch, processus = process } = {}) {
    const [cible = CIBLE, ...reste] = args;
    if (reste.length || !/\.png$/i.test(cible)) throw new Error(USAGE);
    const html = gabarit(jetons(readFileSync(BASE_CSS, 'utf8')));
    await lancerPuisFermer(lancer, async ({ page }) => {
        await page.send('Emulation.setDeviceMetricsOverride', { width: LARGEUR, height: HAUTEUR, deviceScaleFactor: 1, mobile: false });
        const charge = page.once('Page.loadEventFired');
        await page.send('Page.navigate', { url: `data:text/html;base64,${Buffer.from(html).toString('base64')}` });
        await charge;
        // Sans Space Grotesk, le titre retomberait sur la police système :
        // la bannière n'est pas écrite (police chargée depuis Google Fonts).
        const police = await evaluer(page, `document.fonts.load('700 72px "Space Grotesk"', 'Je construis').then(f => f.length > 0)`);
        if (!police) throw new Error('Space Grotesk non chargée (réseau ?) : bannière non écrite');
        const { data } = await page.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: LARGEUR, height: HAUTEUR, scale: 1 } });
        const png = Buffer.from(data, 'base64');
        writeFileSync(cible, png);
        console.log(`${cible} : ${LARGEUR}x${HAUTEUR}, ${png.length} octets`);
    }, { processus });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
```

- [x] **Step 3 : écrire le test**

`tests/partage.test.mjs` :

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, parseHTML, all, byTag, readBytes, readText } from './helpers/html.mjs';
import { jetons } from './helpers/css.mjs';
import { rgb, luminance } from './helpers/couleurs.mjs';
import { fauxPng, pngPixels } from './helpers/png.mjs';
import { HAUTEUR, LARGEUR, gabarit, jetons as jetonsDeLOutil, main } from '../tools/banniere.mjs';

/* Spec 5.5 : favicon.svg et og-banner.png refaits avec l'identité actuelle,
   accent rose sur fond sombre ; ils gardaient l'ancienne identité violette.
   Couleurs de référence : les jetons de base.css. */

/* ─── Icône ────────────────────────────────────────────────
   Le carré d'accent du logo (.logo::before) sur une tuile --bg : seules
   ces deux couleurs, l'accent présent, pas de texte (illisible en 16 px).
   L'icône de la page 404, en data: (page autonome), est le même dessin. */
export function ecartsIcone(svg, j = jetons()) {
    const doc = parseHTML(svg), [racine] = byTag(doc, 'svg');
    if (!racine) return ['pas de <svg>'];
    const out = [], permises = [j['--bg'], j['--accent']];
    if (racine.attrs.viewbox !== '0 0 64 64') out.push(`viewBox ${racine.attrs.viewbox}`);
    const couleurs = all(doc, n => n.attrs.fill !== undefined).map(n => n.attrs.fill.toLowerCase());
    for (const c of couleurs) if (!permises.includes(c)) out.push(`couleur ${c} hors de l'identité (${permises.join(', ')})`);
    if (!couleurs.includes(j['--accent'])) out.push(`accent ${j['--accent']} absent`);
    if (byTag(doc, 'text').length) out.push('texte dans l\'icône');
    return out;
}
const icone404 = () => decodeURIComponent(byTag(loadPage('404.html'), 'link').find(l => l.attrs.rel === 'icon').attrs.href.replace(/^data:image\/svg\+xml,/, ''));
const forme = svg => svg.replace(/'/g, '"').replace(/>\s+</g, '><').trim();

test('favicon.svg : carré d\'accent sur fond sombre, aux couleurs de base.css, sans texte', () => {
    assert.deepEqual(ecartsIcone(readText('assets/img/favicon.svg')), []);
});

test('404.html : son icône en data: est le dessin de favicon.svg', () => {
    assert.equal(forme(icone404()), forme(readText('assets/img/favicon.svg')));
});

test('témoin : l\'ancienne icône violette « </> » est signalée', () => {
    const ancienne = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#131030"/><text x="32" y="43" fill="#cd94cb">&lt;/&gt;</text></svg>';
    assert.deepEqual(ecartsIcone(ancienne), [
        'couleur #131030 hors de l\'identité (#14171c, #f5436f)',
        'couleur #cd94cb hors de l\'identité (#14171c, #f5436f)',
        'accent #f5436f absent',
        'texte dans l\'icône'
    ]);
});

/* ─── Bannière ─────────────────────────────────────────────
   Pixels lus un sur deux dans chaque sens : 1200 x 630 ; 85 % au moins
   sombres (luminance sous 0,05) ; 0,2 % au moins à l'accent (à 40 près,
   distance dans l'espace RVB) ; moins de 1 % de violets (bleu au-dessus du
   rouge et du vert de plus de 20, l'ancien fond #131030 en est) ; coins
   du bas sur --bg (à 8 près). */
const loin = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export function ecartsBanniere(buf, j = jetons()) {
    let img;
    try { img = pngPixels(buf); } catch (e) { return [e.message]; }
    const out = [], accent = rgb(j['--accent']), fond = rgb(j['--bg']);
    if (img.width !== 1200 || img.height !== 630) out.push(`${img.width}x${img.height}, attendu 1200x630`);
    let n = 0, sombres = 0, accents = 0, violets = 0;
    for (let y = 0; y < img.height; y += 2) {
        for (let x = 0; x < img.width; x += 2) {
            const c = img.rgb(x, y);
            n++;
            if (luminance(c) < 0.05) sombres++;
            if (loin(c, accent) <= 40) accents++;
            if (c[2] - Math.max(c[0], c[1]) > 20) violets++;
        }
    }
    const pc = k => (100 * k / n).toFixed(1);
    if (sombres / n < 0.85) out.push(`${pc(sombres)} % de pixels sombres, 85 % au moins attendus`);
    if (accents / n < 0.002) out.push(`${(100 * accents / n).toFixed(2)} % de pixels à l'accent ${j['--accent']}, 0,2 % au moins attendus`);
    if (violets / n >= 0.01) out.push(`${pc(violets)} % de pixels violets (ancienne identité)`);
    for (const [x, y] of [[0, img.height - 1], [img.width - 1, img.height - 1]]) {
        if (loin(img.rgb(x, y), fond) > 8) out.push(`coin (${x}, ${y}) en rgb(${img.rgb(x, y).join(', ')}), pas sur le fond ${j['--bg']}`);
    }
    return out;
}

test('og-banner.png : 1200x630, fond sombre, accent rose, plus de violet', () => {
    assert.deepEqual(ecartsBanniere(readBytes('assets/img/og-banner.png')), []);
});

test('témoin : bannière violette signalée ; fond --bg et bande d\'accent acceptés', () => {
    assert.deepEqual(ecartsBanniere(fauxPng(1200, 630, () => [19, 16, 48])), [
        '0.00 % de pixels à l\'accent #f5436f, 0,2 % au moins attendus',
        '100.0 % de pixels violets (ancienne identité)',
        'coin (0, 629) en rgb(19, 16, 48), pas sur le fond #14171c',
        'coin (1199, 629) en rgb(19, 16, 48), pas sur le fond #14171c'
    ]);
    assert.deepEqual(ecartsBanniere(fauxPng(1200, 630, (x, y) => y >= 300 && y < 310 ? [245, 67, 111] : [20, 23, 28])), []);
    assert.deepEqual(ecartsBanniere(Buffer.from('pas une image')), ['pas un PNG']);
});

/* ─── Outil de la bannière (tools/banniere.mjs) ────────────
   Couleurs lues dans base.css comme les tests les lisent, gabarit aux
   textes du premier écran (spec 5.1), polices du site, sans tiret
   cadratin. L'outil est lancé à la main (il charge Space Grotesk sur
   Google Fonts) ; son résultat est jugé par le test de og-banner.png. */
test('outil de la bannière : jetons de base.css lus comme par les tests', () => {
    assert.deepEqual(jetonsDeLOutil(readText('assets/css/base.css')), jetons());
});

test('outil de la bannière : gabarit 1200x630 aux couleurs et aux textes du site', () => {
    const j = jetons(), html = gabarit(j);
    assert.deepEqual([LARGEUR, HAUTEUR], [1200, 630]);
    for (const k of ['--bg', '--text', '--muted', '--dim', '--accent', '--orange']) assert.ok(html.includes(j[k]), `${k} absent du gabarit`);
    for (const t of ['Rayan Madi · Développeur full-stack', 'Je construis des applications <em>qui tiennent.</em>',
        'En alternance chez Maestro Media · Paris', 'madirayanportfolio.netlify.app', 'family=Space+Grotesk']) assert.ok(html.includes(t), t);
    assert.doesNotMatch(html, /\u2014/);
    assert.throws(() => gabarit({ ...j, '--accent': undefined }), /--accent absent/);
});

test('outil de la bannière : cible autre qu\'un .png ou argument en trop, le mode d\'emploi, Edge pas lancé', async () => {
    const lancer = () => { throw new Error('Edge lancé'); };
    for (const args of [['x.webp'], ['a.png', 'b.png']]) {
        await assert.rejects(main(args, { lancer }), /usage : node tools\/banniere\.mjs/, args.join(' '));
    }
});
```

- [x] **Step 4 : lancer, constater l'échec**

Run : `node --test tests/partage.test.mjs`
Expected : 3 échecs. Icône : `"couleur #131030 hors de l'identité (#14171c, #f5436f)"`, `"couleur #cd94cb hors de l'identité (#14171c, #f5436f)"`, `'accent #f5436f absent'`, `"texte dans l'icône"` ; 404 : l'icône de la page 404 (`<rect … fill="#14171c"/><rect x="23" … fill="#f5436f"/>`, mise à jour à la tâche 7) diffère de `favicon.svg` ; bannière : `"0.00 % de pixels à l'accent #f5436f, 0,2 % au moins attendus"`, `'66.1 % de pixels violets (ancienne identité)'`, `'coin (0, 629) en rgb(33, 18, 68), pas sur le fond #14171c'`, `'coin (1199, 629) en rgb(33, 18, 68), pas sur le fond #14171c'`. Les cinq autres passent.

- [x] **Step 5 : favicon**

Remplacer tout `assets/img/favicon.svg` par le dessin de l'icône de la page 404 (le carré du logo sur une tuile sombre) :

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="14" fill="#14171c"/>
  <rect x="23" y="23" width="18" height="18" rx="3" fill="#f5436f"/>
</svg>
```

Run : `node --test tests/partage.test.mjs` → seul le test de `og-banner.png` échoue encore.

- [x] **Step 6 : rendre la bannière**

```bash
node tools/banniere.mjs
```

Expected : une ligne `assets/img/og-banner.png : 1200x630, …` suivie de la taille du fichier en octets (à noter dans le rapport). Si l'outil dit `Space Grotesk non chargée`, le réseau manque : ne rien écrire à la main, relancer plus tard. Ouvrir `assets/img/og-banner.png` (`Read`) et vérifier : fond sombre éclairé d'un halo rose venu du haut, sans étoiles ni violet ; « ■ RM » en haut à gauche ; sur-titre en capitales grises ; titre en deux ou trois lignes, « qui tiennent. » en rose, rien de coupé ni collé aux bords ; ligne au point orange ; adresse du site en bas. Si le titre touche le bord droit ou dépasse trois lignes, baisser `72px` dans la règle `h1` du gabarit par pas de 4 px (jamais sous 56 px), relancer, revérifier. Aucun Edge restant.

- [x] **Step 7 : README**

Dans `README.md`, section « Organisation », la ligne

```markdown
- `tools/` : serveur de développement, captures d'écran et vignettes des projets.
```

devient

```markdown
- `tools/` : serveur de développement, captures d'écran, vignettes des projets et bannière de partage.
```

- [x] **Step 8 : lancer, constater le vert, casser exprès**

Run : `node --test tests/partage.test.mjs tests/vignette.test.mjs tests/avatar.test.mjs tests/links.test.mjs tests/readme.test.mjs tests/projects-media.test.mjs` → PASS. `tests/vignette.test.mjs` encode `og-banner.png` en WebP dans Edge et attend `qualité 0.9` (la première qualité qui passe sous 150 Ko) : si ce test tombe parce que la nouvelle bannière exige une qualité plus basse, simplifier la bannière (halo plus petit) et la rendre de nouveau, sans toucher au test. Puis la suite complète : `tests 819`, `pass 819`, `fail 0`.
Casser exprès : dans `favicon.svg`, `fill="#f5436f"` devient `fill="#9a58eb"` : les deux tests d'icône tombent. Rétablir.

- [x] **Step 9 : commit**

```bash
git add assets/img/favicon.svg assets/img/og-banner.png tools/banniere.mjs tests/helpers/png.mjs tests/partage.test.mjs README.md
git commit -m "Lot 3 : favicon et bannière de partage aux couleurs du site, rendues par Edge"
```

---

### Task 10 : plus aucun tiret cadratin

Spec 5.9 : aucun tiret cadratin dans les textes des quatre pages (texte visible, `title`, `meta`, `alt`, `aria-label`, et `data-title`) ; « – » dans les dates, « · » entre poste et entreprise et dans les `title`, deux-points ou virgule ailleurs. Après les tâches 3 à 6, il en reste onze, tous listés au step 2.

**Files :**
- Modify : `index.html:7, 17` (`<title>`, `og:title`), Parcours (dates, `h3` FEMED et LDLC, deux textes de l'IMIE) ; `contact.html:17` (`og:title`)
- Create : `tests/tirets.test.mjs`
- Modify : `tests/parcours.test.mjs`

**Interfaces :**
- Consumes : `textesLus` (tâche 2), `lignes()` (tâche 4).
- Produces : `tiretsCadratins(pages)`.

- [x] **Step 1 : écrire les tests**

`tests/tirets.test.mjs` :

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAGES, loadPage, parseHTML, byTag, readText } from './helpers/html.mjs';
import { textesLus } from './helpers/textes.mjs';

/* Spec 5.9 (26/11) : plus aucun tiret cadratin dans les textes du site
   (texte visible, title, meta, alt, aria-label, et data-title, lu par la
   lightbox), sur les quatre pages. « – » dans les intervalles de dates,
   « · » entre un poste et son entreprise et dans les title, deux-points ou
   virgule ailleurs (formes du Parcours : parcours.test.mjs). Les
   commentaires HTML et le code des scripts ne sont pas des textes du site. */
const CADRATIN = '\u2014';
const SITE = [...PAGES, '404.html'];

export const tiretsCadratins = (pages = SITE.map(p => [p, loadPage(p)])) => pages.flatMap(([page, doc]) =>
    textesLus(doc).filter(t => t.texte.includes(CADRATIN)).map(t => `${page}, ${t.ou} : « ${t.texte} »`));

test('aucun tiret cadratin dans les textes des quatre pages', () => {
    assert.deepEqual(tiretsCadratins(), []);
});

// <title> puis og:title de chaque page.
const TITRES = {
    'index.html': ['Rayan Madi · Développeur full-stack', 'Rayan Madi · Développeur full-stack'],
    'mesprojets.html': ['Projets | Rayan Madi', 'Projets | Rayan Madi'],
    'contact.html': ['Contact | Rayan Madi', 'Contact | Rayan Madi']
};
const titres = doc => [textesLus(byTag(doc, 'title')[0]).map(t => t.texte).join(' '),
    byTag(doc, 'meta').find(m => m.attrs.property === 'og:title')?.attrs.content];

for (const page of PAGES) {
    test(`${page} : <title> et og:title sans tiret cadratin, sous leur forme courte`, () => {
        assert.deepEqual(titres(loadPage(page)), TITRES[page]);
    });
}

test('témoin : tiret cadratin dans une meta, un alt ou un data-title, signalé ; dans un commentaire ou un script, ignoré', () => {
    const doc = parseHTML(`<html><head><title>A</title><meta name="description" content="a ${CADRATIN} b"></head><body>
        <!-- x ${CADRATIN} y --><img alt="c ${CADRATIN} d"><button data-title="e ${CADRATIN} f"></button>
        <script>const s = 'g ${CADRATIN} h';</script></body></html>`);
    assert.deepEqual(tiretsCadratins([['x.html', doc]]), [
        `x.html, meta description : « a ${CADRATIN} b »`,
        `x.html, <img> alt : « c ${CADRATIN} d »`,
        `x.html, <button> data-title : « e ${CADRATIN} f »`
    ]);
});

test('témoin : intervalle de dates remis en tiret cadratin dans le Parcours, signalé', () => {
    const src = readText('index.html'), casse = src.replace('<span class="timeline-date">2024 – 2026</span>', `<span class="timeline-date">2024 ${CADRATIN} 2026</span>`);
    assert.notEqual(casse, src, 'le défaut doit modifier la page');
    assert.deepEqual(tiretsCadratins([['index.html', parseHTML(casse)]]), [`index.html, <span.timeline-date> : « 2024 ${CADRATIN} 2026 »`]);
});
```

Ajouter à la fin de `tests/parcours.test.mjs` :

```js

/* Spec 5.9 : formes de remplacement du tiret cadratin dans la frise. */
const DATES = ['Sept. 2026 – 2027', '2026 – 2027', 'Mars – Mai 2026', '2024 – 2026', 'Juin – Août 2025', '2024'];
const POSTES = ['Développeur full-stack · Maestro Media', 'Bachelor Développeur Full-Stack', 'Développeur web · FEMED',
    'Concepteur Développeur Web & Mobile', 'Technicien IT & web · LDLC', 'Baccalauréat général'];
const ECOLE = ["École IMIE Paris : conception et intégration d'API, architecture des systèmes, sécurisation des services, déploiement d'infrastructures.",
    "École IMIE Paris : développement d'applications web et mobiles, front-end et back-end, gestion de projet."];

test('Parcours : dates en « – », poste · entreprise, « École IMIE Paris : … » (spec 5.9)', () => {
    const l = lignes();
    assert.deepEqual(l.map(x => x.date), DATES);
    assert.deepEqual(l.map(x => x.titre), POSTES);
    assert.deepEqual([l[1].texte, l[3].texte], ECOLE);
});
```

- [x] **Step 2 : lancer, constater l'échec**

Run : `node --test tests/tirets.test.mjs tests/parcours.test.mjs`
Expected : 5 échecs. Le test global liste exactement :

```
'index.html, <title> : « Rayan Madi — Développeur Fullstack »'
'index.html, meta og:title : « Rayan Madi — Développeur Fullstack »'
'index.html, <span.timeline-date> : « 2026 — 2027 »'
"index.html, <p> : « École IMIE Paris — conception et intégration d'API, architecture des systèmes, sécurisation des services, déploiement d'infrastructures. »"
'index.html, <span.timeline-date> : « Mars — Mai 2026 »'
'index.html, <h3> : « Développeur web — FEMED »'
'index.html, <span.timeline-date> : « 2024 — 2026 »'
"index.html, <p> : « École IMIE Paris — développement d'applications web et mobiles, front-end et back-end, gestion de projet. »"
'index.html, <span.timeline-date> : « Juin — Août 2025 »'
'index.html, <h3> : « Technicien IT & web — LDLC »'
'contact.html, meta og:title : « Contact — Rayan Madi »'
```

Tombent aussi : les titres de l'accueil et de Contact, la frise (`'2026 — 2027'` au lieu de `'2026 – 2027'`…) et le témoin de l'intervalle (la date « 2024 – 2026 » n'existe pas encore).

- [x] **Step 3 : remplacer les tirets**

`index.html` :
- l. 7 : `<title>Rayan Madi — Développeur Fullstack</title>` devient `<title>Rayan Madi · Développeur full-stack</title>` ;
- l. 17 : `content="Rayan Madi — Développeur Fullstack"` devient `content="Rayan Madi · Développeur full-stack"` ;
- Parcours (l. 181-200 à HEAD, décalées de 6 lignes : +2 par la tâche 4, +4 par la tâche 6) :
  - `<span class="timeline-date">2026 — 2027</span>` devient `<span class="timeline-date">2026 – 2027</span>` ;
  - `<p>École IMIE Paris — conception et intégration d'API, architecture des systèmes,` devient `<p>École IMIE Paris : conception et intégration d'API, architecture des systèmes,` ;
  - `<span class="timeline-date">Mars — Mai 2026</span>` devient `<span class="timeline-date">Mars – Mai 2026</span>` ;
  - `<h3>Développeur web — FEMED <span class="timeline-tag">STAGE</span></h3>` devient `<h3>Développeur web · FEMED <span class="timeline-tag">STAGE</span></h3>` ;
  - `<span class="timeline-date">2024 — 2026</span>` devient `<span class="timeline-date">2024 – 2026</span>` ;
  - `<p>École IMIE Paris — développement d'applications web et mobiles, front-end et back-end,` devient `<p>École IMIE Paris : développement d'applications web et mobiles, front-end et back-end,` ;
  - `<span class="timeline-date">Juin — Août 2025</span>` devient `<span class="timeline-date">Juin – Août 2025</span>` ;
  - `<h3>Technicien IT &amp; web — LDLC <span class="timeline-tag">STAGE</span></h3>` devient `<h3>Technicien IT &amp; web · LDLC <span class="timeline-tag">STAGE</span></h3>`.

`contact.html:17` : `content="Contact — Rayan Madi"` devient `content="Contact | Rayan Madi"` (la forme de son `<title>`, comme Projets).

Le tiret cadratin d'un commentaire de `assets/js/scene.js:202` n'est pas un texte du site : il reste.

- [x] **Step 4 : lancer, constater le vert, casser exprès**

Run : `node --test tests/tirets.test.mjs tests/parcours.test.mjs tests/head.test.mjs` → PASS. Puis la suite complète : `tests 826`, `pass 826`, `fail 0`. Contrôle : `grep -c "—" index.html mesprojets.html contact.html 404.html` → `0` partout (aucun commentaire de page n'en contient).
Casser exprès : remettre `Mars — Mai 2026` : le test global et la frise tombent. Rétablir.

- [x] **Step 5 : commit**

```bash
git add index.html contact.html tests/tirets.test.mjs tests/parcours.test.mjs
git commit -m "Lot 3 : plus aucun tiret cadratin dans les textes du site"
```

---

### Task 11 : remonter les projets, et mesure d'acceptation

Spec 5.3 : padding du héros 48/32 px, bande de galaxie en `clamp(240px, 26vw, 360px)` ; à 1440 × 900, lot 3 entier appliqué (tâches 1 à 10 faites), le haut du titre « Projets » à 1000 px au plus du haut de la page ; sinon, réduire encore la bande, jamais le `h1`.

**Files :**
- Modify : `assets/css/accueil.css:12` (`.hero-inner`), `:22` (`.scene-band`)
- Modify : `tests/hero.test.mjs` ; `tests/projects-home.test.mjs:348` (`CADRES`), `:407-409` (témoin d'AITHAN)
- Create (non suivi) : `.superpowers/sdd/lot3/mesure-premier-ecran.mjs`

**Interfaces :**
- Consumes : `tests/hero.test.mjs` (tâche 6 : `LARGEURS`, `ACCUEIL_CSS`) ; `CHASSE`, `HAUT_TEXTE` (tâche 8).
- Produces : valeur finale de la bande (`BANDE` dans `tests/hero.test.mjs`), cadres de `#labels` mesurés (`CADRES`), reprises à la tâche 12.

- [x] **Step 1 : écrire le test**

Ajouter à la fin de `tests/hero.test.mjs` :

```js

/* Spec 5.3 : les projets remontent. Au-dessus de 820 px, héros en 48/32 px
   et bande de galaxie en clamp(240px, 26vw, 360px) ; sous 820 px, valeurs
   du téléphone inchangées (32/20 px, 240 px). Mesure d'acceptation (titre
   « Projets » à 1000 px au plus du haut de la page à 1440 x 900) : dans
   Edge, tâche 11. */
const BANDE = 'clamp(240px, 26vw, 360px)';
export function ecartsRemontee(doc = loadPage('index.html'), rules = pageRules(doc)) {
    const [inner] = byClass(doc, 'hero-inner'), [bande] = byClass(doc, 'scene-band'), out = [];
    for (const width of LARGEURS) {
        const lire = (el, p) => cascaded(rules, el, p, { width });
        const vu = { haut: lire(inner, 'padding-top'), bas: lire(inner, 'padding-bottom'), bande: lire(bande, 'height') };
        const attendu = width > 820 ? { haut: '48px', bas: '32px', bande: BANDE } : { haut: '32px', bas: '20px', bande: '240px' };
        if (JSON.stringify(vu) !== JSON.stringify(attendu)) out.push(`${width} px : ${JSON.stringify(vu)}`);
    }
    return out;
}

test('accueil : héros en 48/32 px et bande en clamp(240px, 26vw, 360px) au-dessus de 820 px, téléphone inchangé', () => {
    assert.deepEqual(ecartsRemontee(), []);
});

test('témoin : padding du héros d\'avant le lot 3 (72/44 px), signalé au-dessus de 820 px seulement', () => {
    const doc = loadPage('index.html');
    const css = readText(ACCUEIL_CSS).replace('padding: 48px 0 32px;', 'padding: 72px 0 44px;');
    assert.notEqual(css, readText(ACCUEIL_CSS), 'le défaut doit modifier la feuille');
    assert.deepEqual(ecartsRemontee(doc, pageRules(doc, { [ACCUEIL_CSS]: css })),
        [821, 980, 981, 1024, 1440].map(w => `${w} px : {"haut":"72px","bas":"44px","bande":"${BANDE}"}`));
});
```

- [x] **Step 2 : lancer, constater l'échec**

Run : `node --test tests/hero.test.mjs`
Expected : 2 échecs : `'821 px : {"haut":"72px","bas":"44px","bande":"clamp(300px, 36vw, 460px)"}'` (puis 980, 981, 1024, 1440 px) ; le témoin : `le défaut doit modifier la feuille` (la valeur 48/32 n'existe pas encore).

- [x] **Step 3 : feuille**

Dans `assets/css/accueil.css` :
- l. 12 : `    padding: 72px 0 44px;` devient `    padding: 48px 0 32px;   /* 72/44 px avant le lot 3 : les projets remontent (spec 5.3) */` ;
- l. 22 : `    height: clamp(300px, 36vw, 460px);` devient `    height: clamp(240px, 26vw, 360px);   /* 300 à 460 px avant le lot 3 (spec 5.3) */`.

La règle du téléphone (`@media (max-width: 820px)` : `padding: 32px 0 20px` et `height: 240px`) ne change pas.

- [x] **Step 4 : cadres du test des étiquettes**

`tests/projects-home.test.mjs:348` :

```js
const CADRES = [[375, 329, 238], [768, 696.9, 238], [820, 744.2, 238], [1024, 1024, 368.6], [1440, 1440, 460]];
```

devient

```js
// Bande de galaxie du lot 3 (spec 5.3) : clamp(240px, 26vw, 360px) au-dessus de 820 px.
const CADRES = [[375, 329, 238], [768, 696.9, 238], [820, 744.2, 238], [1024, 1024, 266.2], [1440, 1440, 360]];
```

et le témoin l. 407-409 :

```js
test('témoin des étiquettes à l\'écran : AITHAN remis à x 150, z 95 (bande de 240 px), son texte recouvre celui de BATTLE OF ROLES', () => {
    assert.deepEqual(aithanEn('x:  150, z:  95').recouvrements, ['375 px : aithan et battle', '768 px : aithan et battle', '820 px : aithan et battle']);
});
```

devient

```js
// Bande de 266 px à 1024 px depuis le lot 3 : le recouvrement s'y voit aussi.
test('témoin des étiquettes à l\'écran : AITHAN remis à x 150, z 95 (bande de 240 px), son texte recouvre celui de BATTLE OF ROLES', () => {
    assert.deepEqual(aithanEn('x:  150, z:  95').recouvrements, ['375 px : aithan et battle', '768 px : aithan et battle', '820 px : aithan et battle', '1024 px : aithan et battle']);
});
```

Run : `node --test tests/hero.test.mjs tests/projects-home.test.mjs tests/scene.test.mjs` → PASS (mesuré dans la copie du dépôt).

- [x] **Step 5 : mesure dans Edge**

Créer `.superpowers/sdd/lot3/mesure-premier-ecran.mjs` :

```js
// Lot 3, spec 5.3 : haut du titre « Projets » de l'accueil, en px depuis le
// haut de la page, et cadre de #labels (bande de galaxie), aux largeurs du
// test des étiquettes. Mouvement réduit émulé : .js .reveal sans son
// décalage de 9 px. Edge sans interface, fermé à la fin.
//   node .superpowers/sdd/lot3/mesure-premier-ecran.mjs [url de l'accueil]
import { evaluer, launch, lancerPuisFermer } from '../../../tools/capture.mjs';

const ACCUEIL = process.argv[2] ?? 'http://127.0.0.1:4173/';
const MESURE = `(async () => {
    await document.fonts.ready;
    const h2 = [...document.querySelectorAll('.sec-head h2')].find(h => h.textContent.trim() === 'Projets');
    const l = document.getElementById('labels').getBoundingClientRect();
    return {
        projets: Math.round((h2.getBoundingClientRect().top + scrollY) * 10) / 10,
        labels: [Math.round(l.width * 10) / 10, Math.round(l.height * 10) / 10],
        police: [...document.fonts].some(f => f.family.replace(/["']/g, '') === 'Space Grotesk' && f.status === 'loaded')
    };
})()`;
await lancerPuisFermer(launch, async ({ page }) => {
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    for (const [largeur, hauteur] of [[375, 812], [768, 900], [820, 900], [1024, 900], [1440, 900]]) {
        const mobile = largeur < 768;
        await page.send('Emulation.setDeviceMetricsOverride', { width: largeur, height: hauteur, deviceScaleFactor: mobile ? 2 : 1, mobile });
        const charge = page.once('Page.loadEventFired');
        await page.send('Page.navigate', { url: ACCUEIL });
        await charge;
        await new Promise(r => setTimeout(r, 1500));
        console.log(`${largeur} x ${hauteur} : ${JSON.stringify(await evaluer(page, MESURE))}`);
    }
});
```

Run : `node .superpowers/sdd/lot3/mesure-premier-ecran.mjs`
Expected : cinq lignes `largeur x hauteur : {"projets":…,"labels":[…],"police":true}`. `police` doit valoir `true` partout (sinon la mesure est faite dans la police de repli : la refaire avec le réseau). `labels` doit valoir `[329, 238]` à 375, `[696.9, 238]` à 768, `[744.2, 238]` à 820, `[1024, 266.2]` à 1024 et `[1440, 360]` à 1440 : ce sont les `CADRES` du test (à ±0,1 près ; un autre écart veut dire que la bande n'est pas celle attendue : chercher pourquoi avant d'aller plus loin). Aucun Edge restant.

- [x] **Step 6 : décision sur la bande**

Lire `projets` à `1440 x 900`, noté P.

- **P ≤ 1000** : critère tenu, rien à changer. Noter P pour la tâche 12.
- **P > 1000** : réduire le maximum de la bande de l'écart arrondi à la dizaine supérieure : `M = 360 - 10 × ⌈(P - 1000) / 10⌉`. À 1440 px, 26vw vaut 374 px, la bande vaut donc M et le titre remonte d'autant. Si M serait sous 240 px, **s'arrêter** et le signaler au contrôleur pour Rayan (le padding est fixé par la spec, le `h1` ne se réduit jamais). Sinon, dans la même tâche :
  1. `accueil.css` : `clamp(240px, 26vw, 360px)` devient `clamp(240px, 26vw, Mpx)` (M écrit en chiffres) ;
  2. `tests/hero.test.mjs` : `const BANDE = 'clamp(240px, 26vw, Mpx)';` et le titre du test « bande en clamp(240px, 26vw, Mpx) » ;
  3. `tests/projects-home.test.mjs` : `CADRES` à 1440 devient `[1440, 1440, M]`, à 1024 `[1024, 1024, min(266.2, M)]`, et le commentaire au-dessus dit la nouvelle valeur ;
  4. témoin d'AITHAN : sa liste garde `1024 px` ; elle gagne `'1440 px : aithan et battle'` si M ≤ 320 (calculé pour 325, 320, 310, 300, 266,2 et 240 ; sans lui pour 360 et 330). Le test principal reste sans recouvrement et sans autre nœud hors cadre jusqu'à 240 px (calculé) ;
  5. relancer la mesure : P ≤ 1000 attendu, et `labels` à 1440 égal à `[1440, M]`.

- [x] **Step 7 : lancer, constater le vert, casser exprès**

Run : `node --test tests/hero.test.mjs tests/projects-home.test.mjs` → PASS. Puis la suite complète : `tests 828`, `pass 828`, `fail 0`, sans avertissement.
Casser exprès : remettre `height: clamp(300px, 36vw, 460px);` : le test de remontée tombe. Rétablir.

- [x] **Step 8 : vérification dans Edge**

```bash
node tools/capture.mjs http://127.0.0.1:4173/ .captures/lot3/t11-accueil.png 1440
node tools/capture.mjs http://127.0.0.1:4173/ .captures/lot3/t11-accueil.png 1024
```

Premier écran à 1440 : le haut des vignettes « Projets » apparaît dans le premier écran ou juste dessous ; la galaxie garde ses quatre étiquettes entières ; HUD lisible. Sortie `ok`. Aucun Edge restant.

- [x] **Step 9 : commit**

Bande gardée à 360 px (P ≤ 1000 au step 6) :

```bash
git add assets/css/accueil.css tests/hero.test.mjs tests/projects-home.test.mjs
git commit -m "Lot 3 : les projets remontent, héros en 48/32 px et bande de galaxie plus basse"
```

Bande réduite au step 6 (M écrit en chiffres, par exemple 330) :

```bash
git add assets/css/accueil.css tests/hero.test.mjs tests/projects-home.test.mjs
git commit -m "Lot 3 : les projets remontent, héros en 48/32 px et bande de galaxie à M px au plus"
```

---

### Task 12 : vérification complète et validation par Rayan

Spec 8.2 et 8.3. Rien n'est poussé avant l'accord explicite de Rayan, donné dans la conversation.

**Files :**
- Create (non suivi) : `.superpowers/sdd/lot3/verif-pages.mjs`
- Modify (après l'accord de Rayan seulement) : `docs/superpowers/specs/2026-10-07-refonte-portfolio-design.md`, ce plan

- [ ] **Step 1 : suite et historique**

Run : `node --test "tests/**/*.test.mjs"` → `tests 886`, `pass 886`, `fail 0`, aucun avertissement (855 à la fin de la tâche 11, en `9671c58` ; 886 après les finitions de la revue finale).
Run : `git log --format=%B f8f3d1b..HEAD | grep -ci "co-authored"` → `0` ; `git merge-base --is-ancestor f8f3d1b HEAD && echo ok` → `ok` ; `git log --oneline f8f3d1b..HEAD` → à la fin de la tâche 11 (`9671c58`), 19 commits : 12 « Lot 3 : … » (le plan et les onze tâches) et 7 « Lot 3, tâche N : corrections après revue » ; s'y ajoutent les commits « Lot 3, finitions : … » de la revue finale (step 3).

- [ ] **Step 2 : pages dans Edge, avec et sans JavaScript**

Créer `.superpowers/sdd/lot3/verif-pages.mjs` :

```js
// Lot 3, vérification (spec 8.2) : à 375, 768, 1024 et 1440 px, avec et sans
// JavaScript (?nojs du serveur de dev), pas de défilement horizontal ; avec
// JavaScript, aucune erreur (script, promesse rejetée, ressource absente,
// console.error). Edge sans interface, fermé à la fin.
//   node .superpowers/sdd/lot3/verif-pages.mjs [http://127.0.0.1:4173/]
import { evaluer, launch, lancerPuisFermer } from '../../../tools/capture.mjs';

const BASE = process.argv[2] ?? 'http://127.0.0.1:4173/';
const ESPION = `window.__erreurs = [];
addEventListener('error', e => __erreurs.push(e.message || ('ressource : ' + (e.target.src || e.target.href))), true);
addEventListener('unhandledrejection', e => __erreurs.push('promesse : ' + e.reason));
const __ce = console.error; console.error = (...a) => { __erreurs.push('console : ' + a.join(' ')); __ce(...a); };`;
let problemes = 0;
await lancerPuisFermer(launch, async ({ page }) => {
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source: ESPION });
    for (const chemin of ['', 'mesprojets', 'contact']) {
        for (const largeur of [375, 768, 1024, 1440]) {
            for (const sansJs of [false, true]) {
                const mobile = largeur < 768;
                await page.send('Emulation.setDeviceMetricsOverride', { width: largeur, height: mobile ? 812 : 900, deviceScaleFactor: mobile ? 2 : 1, mobile });
                const charge = page.once('Page.loadEventFired');
                await page.send('Page.navigate', { url: new URL(chemin + (sansJs ? '?nojs' : ''), BASE).href });
                await charge;
                await new Promise(r => setTimeout(r, 1200));
                const r = await evaluer(page, '({ deborde: document.documentElement.scrollWidth > document.documentElement.clientWidth, erreurs: window.__erreurs ?? [] })');
                const ici = `${chemin || 'accueil'}, ${largeur} px${sansJs ? ', sans JS' : ''}`;
                if (r.deborde) { problemes++; console.log(`${ici} : DÉBORDEMENT HORIZONTAL`); }
                for (const e of r.erreurs) { problemes++; console.log(`${ici} : ${e}`); }
            }
        }
    }
});
console.log(problemes ? `${problemes} problème(s)` : 'aucun problème');
process.exitCode = problemes ? 1 : 0;
```

Run : `node .superpowers/sdd/lot3/verif-pages.mjs` → `aucun problème`. Puis `node .superpowers/sdd/lot3/mesure-premier-ecran.mjs` : à `1440 x 900`, `projets` ≤ 1000 (relever la valeur exacte). Aucun Edge restant.

- [ ] **Step 3 : revue finale de la branche**

Revue de `f8f3d1b..HEAD`, multi-angles (exactitude des textes contre la spec, accessibilité, tests qui prouvent vraiment, CSS et cascade), chaque point contre-vérifié avant correction, comme aux lots 1 et 2 (`superpowers:requesting-code-review`). Une correction suit le même cycle (test rouge, correctif, suite verte, commit « Lot 3, finitions : … »).

- [ ] **Step 4 : captures avant et après, planches**

```bash
node tools/capture.mjs --serie https://madirayanportfolio.netlify.app/ .captures/avant-lot3
node tools/capture.mjs --serie http://127.0.0.1:4173/ .captures/apres-lot3
python -I .superpowers/sdd/lot3/planches.py .captures/avant-lot3 .captures/apres-lot3 .captures/comparaison-lot3
```

« Avant » est le site en ligne, c'est-à-dire `main` (`1b6a8e7`, lots 1 et 2), pris avec la même version de l'outil. Expected : douze planches `<page>-<largeur>-avant-apres.png` (accueil, projets, contact à 375, 768, 1024 et 1440 px), et chaque ligne de capture finit par `ok`. Aucun Edge restant.

- [ ] **Step 5 : envoi à Rayan, une seule question**

Montrer à Rayan les planches de l'accueil, de Projets et de Contact en 375 et 1440 px (chemins absolus, images ouvertes dans la conversation), et la bannière `assets/img/og-banner.png`, avec ce qui a changé et les points à valider qui ne sont pas dans la spec mot pour mot :
- `description` et `og:description` de l'accueil (tâche 5) ;
- accroche du héros (spec 5.1 : « à revalider par Rayan ») ;
- bloc Contact sans « Paris et Île-de-France » (tâche 5) ;
- point orange fixe (il pulsait en vert) et sur-titre du héros en capitales mono (tâches 3 et 6) ;
- contenu de la bannière : textes du premier écran, aucun texte nouveau (tâche 9) ;
- nœud de LINE rapproché du centre (x -235 → x -195, tâche 2) : il tient dans le cadre à 375 px, plus aucune exception ; bouton « DÉMO » jusqu'à 450 px de vignette ;
- bande de galaxie à 330 px au plus (360 px dans la spec du 07/10) : titre « Projets » à 997,1 px à 1440 × 900 (mesuré le 01/12) ;
- finitions de la revue finale (spec 5.4 et ligne du 01/12 en section 2) : petits textes posés sur le fond d'ambiance en `#a8b2c0` au lieu de `--muted` ou `--dim`, dates du Parcours en `#f985a1` au lieu de `--accent`, carte profil à .76 d'opacité, ligne de technologies des vignettes en `#b6c0cd`, badge « DÉMO » réduit à son icône dans une vignette de 280 px au plus, contour de focus sur la barre et les boutons, ancre `#parcours` seule sur l'accueil ; et les deux points laissés à sa décision (barre translucide sur une vignette claire, titre « FEMED » au survol).

Une seule question : mise en ligne du lot 3 (avance rapide de `main`), ou changements.

- [ ] **Step 6 : après l'accord explicite de Rayan seulement**

1. Spec : en 5.3, la mesure du step 2 (valeur relevée de `projets` à 1440 × 900, date de la mesure, et la bande finale si elle a été réduite à la tâche 11) ; en 5.4, le seuil `@container` à 450 px et le padding court de 9 px ; la puce de 5.8 sur LINE est déjà juste (nœud à x -195, exception retirée) : ne pas y toucher ; 5.3 (bande à 330 px, titre à 997,1 px le 01/12) et la dernière puce de 5.4 (renvoi à 5.8) ont été corrigées à la revue finale : n'y reporter que la mesure du step 2 si elle diffère ; en section 2, une ligne datée du jour de l'accord avec les décisions de Rayan sur les points du step 5 et « Lot 3 mis en ligne ». Cocher ce plan. Commit : `git commit -m "Lot 3 : spec et plan à jour après la validation"`.
2. Mise en ligne, en avance rapide seulement :

```bash
git fetch origin
git merge-base --is-ancestor origin/main HEAD && echo avance-rapide
git push origin refonte-2026-10:main
```

Expected : `avance-rapide`, puis `1b6a8e7..<HEAD>  refonte-2026-10 -> main`. Sans `avance-rapide` (le lot 4 ou autre chose est passé sur `main`), ne rien pousser et le dire. Ne pas pousser la branche `origin/refonte-2026-10` (ancien historique, exigerait un force-push).
3. Après le déploiement Netlify : `curl -s https://madirayanportfolio.netlify.app/ | grep -c "En alternance · Maestro Media"` → au moins `1` ; `curl -s -o /dev/null -w "%{http_code}\n" https://madirayanportfolio.netlify.app/assets/img/og-banner.png` → `200`.

---

## Couverture de la spec

| Spec | Tâche |
|---|---|
| 5.1 sur-titre de 13 px au moins | 6 |
| 5.1 accroche réécrite, sans tiret cadratin | 6 |
| 5.1 ligne « En alternance chez Maestro Media · Paris » vers `#parcours`, à toutes les largeurs | 6 |
| 5.1 boutons inchangés | 6 (testés) |
| 5.1 pastille de la barre | 3 |
| 5.2 « PARIS · EN ALTERNANCE » à 11 px au moins | 6 |
| 5.2 Unreal sort, Django et Docker entrent | 6 |
| 5.3 padding 48/32, bande `clamp(240px, 26vw, 330px)` (360 px prévus, ramenés à 330 par la mesure), mesure à 1440 × 900 | 11 (re-mesure en 12) |
| 5.4 `--dim`, `--accent`, couleurs codées en dur, halos inchangés | 7 |
| 5.4 aucun texte sous 11 px (16 déclarations du 07/10, HUD et étiquettes compris), icônes exceptées | 6 (`.rl`), 4 (`.alternance-pill` retirée), 8 |
| 5.4 et 5.8 SNIPER, puis LINE, à 375 px : nœud rapproché à x -195, exception du test de cadre retirée | 2 (step 5 bis) |
| 5.4 contraste sur le fond réellement peint, interligne des étiquettes, badge des vignettes étroites, focus clavier (revue finale, 01/12) | 12 (step 3, commits « Lot 3, finitions : … ») |
| 5.5 favicon et bannière à l'identité actuelle | 9 |
| 5.5 `description` et `og:description` de l'accueil | 5 |
| 5.6 `id="parcours"` | 1 |
| 5.7 Parcours : ligne Maestro Media en tête, pastille retirée | 4 |
| 5.7 pastille de la barre, point orange `aria-hidden`, 3:1, vers le Parcours | 3 |
| 5.7 Contact : accroche, `og:description`, bloc, `description` | 5 |
| 5.7 CV inchangé | aucune modification ; liens figés par `tests/publish.test.mjs` |
| 5.7 test : plus aucun appel à l'embauche, frise qui commence par Maestro Media | 5, 4 |
| 5.8 LINE et Line, identifiants et fichiers inchangés | 2 |
| 5.9 plus aucun tiret cadratin, formes de remplacement, test sur les quatre pages | 10 (et 5, 6 pour les textes réécrits) |
| 6.2 `data-page` sur chaque `<body>` | 1 |
| 8.1 `data-page`, contraste des jetons, tailles | 1, 7, 8 |
| 8.2 pas de défilement horizontal, aucune erreur, navigation sans JS | 12 |
| 8.3 captures avant/après, accord de Rayan avant le push | 12 |
