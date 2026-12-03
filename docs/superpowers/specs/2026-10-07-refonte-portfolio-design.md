# Refonte du portfolio — octobre 2026

Spec de conception. Rédigée le 07/10/2026 à partir de la revue du 06/10 et des
décisions prises avec Rayan, puis corrigée après une relecture contradictoire
(exactitude, faisabilité, cohérence). Branche : `refonte-2026-10`.

## 1. Objectif et contraintes

Le portfolio vise d'abord un **recruteur pressé** (30 secondes pour comprendre qui
est Rayan, ce qu'il cherche et ce qu'il sait faire), ensuite un jury d'école.
La refonte corrige les bugs relevés, rend les projets plus probants, clarifie le
premier écran, puis ajoute un guide interactif (« Dédale ») et un motion design utile.

Contraintes non négociables :

- **100 % gratuit** : aucune API payante, aucun service tiers nouveau.
- **Site statique sans étape de build** : HTML, CSS et JS servis tels quels.
  Aucune dépendance d'exécution nouvelle. Les outils de développement utilisent
  Node seul (`node --test`, petit serveur local), sans paquet npm.
- **Rien ne bloque la lecture** : le contenu du premier écran est visible au
  premier rendu, avec ou sans JavaScript, quel que soit le temps de chargement
  de Three.js. Le site reste navigable sans JavaScript.
- **Accessibilité** : utilisable au clavier, texte au contraste AA (au moins
  4,5:1, sans arrondi), `prefers-reduced-motion` respecté partout.
- **Hébergement** : Netlify (`madirayanportfolio.netlify.app`) devient l'adresse
  officielle (URL du CV, du QR code et des balises Open Graph). Netlify réécrit
  les liens internes en forme courte (`/mesprojets`, `/contact`), constaté le
  07/10 ; les URL officielles suivent cette forme. GitHub Pages reste un miroir ;
  le couper relève d'un réglage GitHub que Rayan fera lui-même.

### Premier écran

Dans toute la spec, le **premier écran** désigne ces conteneurs : `.hero`
(Accueil), `.page-head` et la première `.project-section` (Projets),
`.contact-inner` (Contact).

## 2. Décisions prises

| Date | Décision |
|---|---|
| 06/10 | AITHAN et Tout Night entrent dans les projets, le site vitrine sort. |
| 06/10 | Rayan refait la vidéo de Sniper et tourne celle d'AITHAN (sur son autre PC). |
| 06/10 | Motion design uniquement s'il montre du contenu ou un état, jamais bloquant. |
| 07/10 | Guide = PNJ en pixel art, activable, parcours et réponses scriptés, sans IA ni son. |
| 07/10 | Le PNJ ne **se déplace** que pendant une visite lancée par le visiteur. Au repos, il se balance, cligne des yeux et suit le curseur du regard. |
| 07/10 | Le « ! » disparaît dès que le visiteur a interagi avec Dédale sans finir la visite ; il devient « ? » une fois la visite terminée. |
| 07/10 | Ton de Dédale : vouvoiement, avec humour et clins d'œil de jeu vidéo (« Quête accomplie », « +1 XP »). |
| 07/10 | Approche technique : vanilla JS + CSS, sprite SVG, aucune bibliothèque. |
| 07/10 | Textes du parcours et des questions validés (section 6.7). « Disponible immédiatement » confirmé. |
| 07/10 | FEMED : « refonte complète » partout, pastille GTranslate (Polylang retiré). |
| 07/10 | Tout Night est un projet solo : pastilles Django et Docker validées, textes de l'étape 6 et de la question 3 confirmés. |
| 07/10 | Battle of Roles quitte l'accueil et garde sa fiche sur la page Projets (confirmé). Remplacé le 09/10, voir plus bas. |
| 07/10 | Accroche du héros : version qui cite les quatre projets de l'accueil (5.1). |
| 07/10 | Démo d'AITHAN réenregistrée en clip court, avec le son (exception à la règle « sans son », 4.4). |
| 07/10 | Nom du guide : **Dédale** (« Pix » était provisoire ; « Talos » écarté, trop proche de Thales à l'oral). Corps aux couleurs du site, pas de variante bronze. |
| 09/10 | Tout Night n'entre pas à l'accueil : il a seulement sa fiche sur la page Projets (5ᵉ). Battle of Roles reste à l'accueil. L'accroche cite donc le jeu de cartes au lieu de l'application temps réel (5.1). Les pastilles Django et Docker restent prévues (la fiche Tout Night les prouve), l'étape 6 de Dédale aussi. |
| 09/10 | Page Projets : sous le titre, « Projets conçus et menés seul, avec un développement assisté par IA (Claude Code). » Les fiches ne disent plus « écrit à la main » ni « seul sur le code ». |
| 09/10 | Textes des cinq fiches validés (4.3, repris mot pour mot dans le plan du lot 2). FEMED : la carte D3 des membres est de Rayan (pastille D3.js), et c'est elle qui sert de vignette (aucun visage). AITHAN : « 279 tests » confirmé par Rayan. Sniper : plus de « projet le plus ambitieux ». |
| 09/10 | Médias : Rayan fait lui-même la capture en jeu de Sniper (1920×1080) ; AITHAN prend en attendant son clip la vignette de repli sur la sphère, sans aucun texte (enregistrement du 07/10 à 1:07) ; Tout Night est capturé dans sa version publiée (dernier commit), pas dans la refonte locale non commitée. Remplacé le 24/11, voir plus bas. |
| 24/11 | Médias : la démo AITHAN est montée à partir de l'enregistrement du 27/08 fourni par Rayan (4.4) ; Sniper prend ses images (boucle muette et vignette) dans le tournage de la bande-annonce (session Motion-Design), au lieu d'une capture de Rayan. La fiche Sniper est confirmée exacte par la session du jeu (24/11). Les sur-titres trop petits et trop pâles des fiches seront corrigés au lot 3, avec tous les autres textes (5.4), plutôt que deux fois. |
| 25/11 | Médias : la session Motion-Design refilme les plans bruts sur le jeu du lot 3 (nouvelle cible du tir, balle suivie). La boucle Sniper est refaite avant son intégration (21,2 s, le tir coupé 0,6 s après la chute puis fondu au noir) ; la vignette vient du plan du marché (homme en costume, repère de cible, de jour). |
| 26/11 | Revue finale du lot 2. Titre de la démo Sniper : « Sniper, plans tournés dans le jeu » (« moteur » contredisait la fiche, « sans moteur de jeu ») ; celui de Battle of Roles reste « partie en ligne ». Démo d'AITHAN annoncée « avec le son » et sous-titrée par une piste WebVTT. Pastilles posées sur les images opaques à 97 %, sans flou. Dans une vignette étroite, le bouton dit « DÉMO ». Sans JavaScript, ni bande de galaxie ni boutons de démo (accepté : les fiches gardent leurs liens). Détails en 4.3 et 4.4. |
| 26/11 | Lots 1 et 2 mis en ligne (accord de Rayan, `main` en 1b6a8e7). |
| 26/11 | Rayan est en alternance chez Maestro Media depuis septembre 2026 : le portfolio devient une **vitrine**, sans appel à l'embauche. Pastille du menu « En alternance · Maestro Media » avec un point orange (occupé, en poste), ligne Maestro Media en tête du Parcours, plus aucun « en recherche d'alternance » ni « disponible immédiatement » (5.7). Texte de la ligne validé, sans Python (pile réelle : Next.js, React, Twilio, Supabase). |
| 26/11 | AITHAN est dit « assistant vocal à IA locale » partout : le cerveau (Ollama) et l'écoute (Whisper) sont locaux, la voix par défaut (edge-TTS) ne l'est pas. Plus de « 100 % local ». |
| 26/11 | Le jeu Sniper s'appelle **Line** (décision de Rayan relayée par la session Motion-Design, conception `Motion-Design/sniper-trailer/docs/2026-11-26-line-design.md` 3.6) : « LINE » dans les titres et l'étiquette de galaxie, « Line » dans le texte courant (5.8). |
| 26/11 | Lots 3 et 4 construits en parallèle (Dédale vit dans ses propres fichiers), mis en ligne l'un après l'autre, chacun après l'accord de Rayan. Textes de Dédale mis à jour (6.7). Plus aucun tiret cadratin dans les textes du site (5.9). |
| 01/12 | Revue finale du lot 3, à valider par Rayan sur les captures (détail en 5.4) : les petits textes posés à même le fond d'ambiance passent au gris de l'accroche (`#a8b2c0`) et les dates du Parcours à un rose éclairci (`#f985a1`), parce que `--muted`, `--dim` et `--accent` tombaient sous 4,5:1 sur les halos du fond ; carte profil un peu plus opaque (.76) ; badge « DÉMO » réduit à son icône dans une vignette étroite ; bande de galaxie à 330 px au plus (5.3) ; ancre du Parcours écrite `#parcours` sur l'accueil (5.1, 5.7) ; contour de focus rendu aux liens de la barre et aux boutons. Les valeurs de `--dim` et `--accent`, les halos et tous les textes restent inchangés. |
| 01/12 | Accord de Rayan sur les captures avant/après du lot 3 (« vas-y mets en ligne ») : les choix de la revue finale ci-dessus sont validés. Lot 3 mis en ligne, `main` avancé en avance rapide depuis `refonte-2026-10`. Vérifié avant l'envoi : 886 tests verts, aucune erreur ni défilement horizontal sur les trois pages à 375, 768, 1024 et 1440 px avec et sans JavaScript, titre « Projets » à 997,1 px à 1440 × 900. Quatre points restent ouverts (section 10). |
| 02/12 | Lot 4 construit (branche `lot4-dedale`, pas encore en ligne : il attend l'accord de Rayan sur son rendu, 8.3). Les sections 6 et 7 disent maintenant ce qui a été construit : les choix d'implémentation du plan (`docs/superpowers/plans/2026-11-26-lot4-dedale.md`, section « Choix ») et ceux des revues y sont reportés, chacun à sa place. Corrections de la revue finale, à voir par Rayan sur le rendu : le « ! » disparaît dès le premier clic sur Dédale (6.4, décision du 07/10 appliquée aussi quand la bulle reste ouverte) ; sous 720 px, Dédale reste effacé tant que le focus est dans le formulaire, bouton « Envoyer » compris, et ne revient qu'une fois le geste fini, au doigt comme à la souris (6.4) ; la boîte de Dédale laisse passer les clics hors du robot et de la bulle (6.4) ; la bulle tient dans une fenêtre d'ordinateur étroite avec barre de défilement (6.5) ; l'adresse de repli du message d'échec du formulaire prend la couleur du message, soulignée (7.3). Aucun texte validé n'a changé. |
| 03/12 | Tout Night entre dans la galaxie de l'accueil (demande de Rayan), comme cinquième nœud, sans vignette. La décision du 09/10 tient pour les vignettes et l'accroche (4.1, 4.2). Mis en ligne avec le lot 4, sur son accord (« quand ta fini les retouches galaxier etc push »). |
| 03/12 | Étape 5 de la visite : « un projet open source » devient « un projet au code public ». Mark-XLIX, repris par AITHAN, est sous CC BY-NC 4.0, qui interdit l'usage commercial : ce n'est pas de l'open source au sens strict, et la fiche le dit. Accord de Rayan (« vzy fais ça et push »). |
| 03/12 | Bulle en bas qui cachait la fiche présentée (point remis à Rayan le 02/12) : sur téléphone et tablette, une fiche défile jusqu'à son texte ; sous 720 px, boutons d'une étape côte à côte ; place réservée sous la page tant que Dédale est en bas (6.5). Accord de Rayan (« vzy cherche une correction et push »). Reste couvert à l'arrivée : le bas du Parcours (étape 3) et le bouton Envoyer (étape 7, Dédale s'efface dès qu'un champ est touché). |

Ordre de livraison : **lot 1** (bugs et hygiène) → **lot 2** (projets) →
**lot 3** (premier écran et lisibilité) → **lot 4** (Dédale et motion design).
Chaque lot est livrable seul. Le lot 4 suppose les `id` créés aux lots 2 et 3.
Depuis le 26/11, les lots 3 et 4 sont construits en parallèle (Dédale vit dans
ses propres fichiers) et mis en ligne l'un après l'autre : le lot 3 d'abord.

## 3. Lot 1 — Bugs et hygiène

Chaque point donne le défaut, sa cause, le correctif et le critère d'acceptation.

### 3.1 Contenu invisible tant que Three.js n'est pas chargé

- **Défaut** : `.reveal { opacity: 0 }` (`base.css:102`) s'applique sans
  condition. `ui.js` n'ajoute `.in` qu'au `DOMContentLoaded` (`ui.js:6`), qui
  attend l'exécution des scripts module, donc le téléchargement de
  `three.module.js` (1,3 Mo). Sans JS, les pages restent vides. Constaté en
  mobile le 06/10 : titre à demi transparent et paragraphe absent après plus de 3 s.
- **Correctif** :
  - un script classique en ligne dans `<head>` pose la classe `js` sur `<html>` ;
    la règle masquante devient `.js .reveal` ;
  - aucun descendant des conteneurs du premier écran (section 1) ne porte
    `.reveal` ;
  - `ui.js` et `contact.js` s'exécutent immédiatement (ils sont déjà en fin de
    `<body>`), sans attendre `DOMContentLoaded`.
- **Acceptation** : avec JS désactivé, tout le contenu est visible. Avec JS et
  un réseau bridé, le contenu du premier écran est visible dès le premier rendu,
  avant la fin du chargement de Three.js.

### 3.2 Menu mobile

- **Défaut** : sous 720 px, `.nav-links` est en `position: absolute` dans la
  grille de `.navbar`, mais garde `justify-self: center` (`base.css:164`). Le
  menu s'ouvre en panneau de 91 px centré par-dessus le titre (mesuré le 06/10).
  Liens en 12 px (`base.css:260`). Sans JS, les liens sont en `display: none`
  et le menu ne peut pas s'ouvrir : le site n'est plus navigable.
- **Correctif** : dans la media query, `justify-self: stretch` et liens en
  16 px. Le comportement replié ne s'applique qu'avec JS (`.js .nav-links`,
  `.js .nav-links.open`) ; sans JS (`html:not(.js)`), le hamburger est masqué
  et les trois liens restent affichés dans la barre. S'ils ne tiennent pas à
  côté du logo, ils passent à la ligne sous le logo (la barre s'agrandit).
- **Acceptation** : à 375 px, le menu ouvert occupe toute la largeur sous la
  barre ; avec JS désactivé, les trois liens sont visibles et cliquables, sans
  défilement horizontal.

### 3.3 Formulaire : le message part comme objet du mail

- **Défaut** : le `<textarea>` porte `name="subject"` (`contact.html:57`) ;
  Formspree utilise ce champ comme objet.
- **Correctif** :
  - le `<textarea>` devient `name="message"`, `id="message"`, avec son
    `<label for>` ;
  - un `<input type="hidden" name="subject" value="Nouveau message depuis le portfolio">`
    garde un objet propre (le nom `subject` est celui que Formspree utilise déjà
    comme objet, comme le défaut le prouve) ;
  - un champ piège `<input type="text" name="_gotcha" tabindex="-1" autocomplete="off" style="display:none">`
    (en `display:none`, il n'est ni focusable ni rempli automatiquement, mais il
    figure dans le `FormData`) ;
  - le texte d'erreur de `contact.js` passe au vouvoiement (« Écrivez-moi
    directement à… »).
- **Acceptation** : le `FormData` du formulaire contient `message`, `subject`
  et `_gotcha` (vérifiable sans rien envoyer).

### 3.4 Lien LinkedIn affiché faux

`contact.html:84` affiche `linkedin.com/in/rayan-madi` alors que le lien pointe
vers `https://www.linkedin.com/in/rayan-madi-/`. Le texte devient
`linkedin.com/in/rayan-madi-`.

### 3.5 Contact et Projets décentrés entre 410 et 820 px

- **Cause** : sous 820 px, `.contact-page` et `.page-head` passent en flex en
  colonne (`contact.css:117`, `projets.css:220`). `.wrap` (`margin: 0 auto`)
  y prend la largeur de son contenu (428 px sur Contact, 357 px sur Projets à
  768 px) au lieu de toute la largeur.
- **Correctif** : `width: 100%` sur `.wrap` dans ces conteneurs. Le canvas de
  ces pages passe à `margin: 16px var(--gut) 0; width: calc(100% - 2 * var(--gut));`
  (`contact.css:123-124`, `projets.css:226-227`, avec `14px` en haut pour
  Projets), comme l'accueil le fait déjà (`accueil.css:266-267`).
- **Acceptation** : à 768 px, le formulaire et l'en-tête Projets occupent la
  largeur utile, et le canvas est centré (écart gauche égal à l'écart droit).

### 3.6 Galaxie au toucher

- **Défaut** : `scene.js:179-185` n'écoute pas `pointercancel` et aucun
  `touch-action` n'est posé. Quand un scroll démarre sur la scène, le navigateur
  annule le pointeur sans `pointerup` : `dragging` reste vrai et la caméra saute
  au geste suivant. L'écouteur `pointerdown` est posé sur `o.host` qui, sur
  Projets et Contact, englobe tout le haut de page, formulaire compris.
- **Correctif** :
  - le glisser devient une option `drag: true`, passée seulement par l'accueil ;
    sur Projets et Contact, la scène est décorative ;
  - à l'accueil, `pointerdown` est écouté sur `#scene-band`, qui reçoit
    `touch-action: pan-y pinch-zoom` ;
  - `pointercancel` (écouté sur `window`) remet `dragging` à faux ; les
    pointeurs non principaux sont ignorés (`if (!e.isPrimary) return`).
- **Acceptation** : à 375 px, un glissé vertical sur la galaxie fait défiler la
  page, un glissé horizontal la fait tourner, le geste suivant ne fait pas
  sauter la caméra, et le zoom à deux doigts reste possible partout.

### 3.7 Lightbox vidéo

- **Défaut** : `aria-modal="true"`, mais le focus ne va pas dans la lightbox et
  n'y reste pas (`video-lightbox.js:10-20`).
- **Correctif** : passer à `<dialog>` avec `showModal()`.
  - **HTML** : `<dialog class="video-lightbox" id="video-lightbox" aria-labelledby="video-lightbox-title">`,
    sans `role`, `aria-modal` ni `aria-hidden`. Le `div` de fond
    `[data-close]` est conservé pour le clic extérieur.
  - **CSS** : `.video-lightbox` perd son `display: none` de base (la feuille du
    navigateur s'en charge) et neutralise les styles par défaut du dialog :
    `position: fixed; inset: 0; width: 100%; height: 100%; max-width: none;
    max-height: none; margin: 0; padding: 22px; border: 0; background:
    transparent; color: inherit; overflow: hidden`.
    `.video-lightbox[open]` est en `display: flex` centré ;
    `.video-lightbox::backdrop` est transparent. Pour les navigateurs sans
    `<dialog>` (Safari avant 15.4, Firefox avant 98), qui le lisent comme un
    élément inconnu que rien ne masque, `.video-lightbox:not([open])` est en
    `display: none`. `.video-lightbox-inner` ne dépasse pas la hauteur du
    dialog (`max-height: 100%`, colonne flex) et la vidéo y rétrécit
    (`min-height: 0`, `object-fit: contain`) : la démo presque carrée de
    Battle of Roles (1000×891) sortait de l'écran d'un portable (1366×768).
  - **JS** : `showModal()` et `close()` remplacent la classe `.open`. Le
    nettoyage (pause, retrait du `src`, `load()`, rétablissement du défilement,
    retour du focus au déclencheur) se fait dans l'écouteur de l'événement
    `close`, qui se déclenche quelle que soit la cause de fermeture. L'écouteur
    `keydown` Échap actuel est supprimé ; aucun script n'appelle
    `preventDefault()` sur Échap. Sans `showModal()` (mêmes navigateurs),
    le bouton ouvre la vidéo seule dans l'onglet et la page reste défilable.
- **Acceptation** : au clavier, le focus entre dans la lightbox à l'ouverture
  et n'en sort pas avec Tab. Après Échap, × ou clic sur le fond, la vidéo est
  arrêtée, la page défile de nouveau et le focus revient au bouton déclencheur.
  Le ×, le titre et les commandes du lecteur restent dans la fenêtre, sur un
  portable comme sur un téléphone en paysage.

### 3.8 Hygiène

- **Avatar** : `assets/img/bien recadré.PNG` (178 Ko pour un affichage en 42 px)
  devient `assets/img/avatar.webp` en 84×84, et l'ancien fichier est supprimé.
  `profile.webp` n'est plus utilisé que par les prototypes de `proto/` : il est
  conservé avec eux.
- **CV** : le fichier servi devient `assets/cv/Rayan-Madi-CV-alternance.pdf`
  (même nom à l'enregistrement : attribut `download` sans valeur). Les deux
  anciens chemins ont été publics : `cv pour alternance de Rayan.pdf` (lien
  actuel) et `CV-Rayan-Madi.pdf` (lien jusqu'en août, toujours servi). Les deux
  anciens fichiers sont supprimés et redirigés en 301 vers le nouveau dans
  `_redirects` (Netlify). Sur le miroir GitHub Pages, les anciens liens cassent ;
  c'est accepté.
- **Three.js** : passer à `three.module.min.js` de la même révision (r169,
  fichier officiel du paquet npm `three@0.169.0`) ; le téléchargement se fait
  avec l'accord de Rayan.
- **Polices** : l'`@import` Google Fonts (`base.css:7`) est remplacé, dans
  chaque page, par `<link rel="preconnect" href="https://fonts.googleapis.com">`,
  `<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>` puis le
  `<link rel="stylesheet">` avec `display=swap`.
- **Ancres** : `ui.js` mesure la hauteur de l'en-tête (`ResizeObserver`) et la
  publie dans `--header-h` (64 px par défaut en CSS) ;
  `html { scroll-padding-top: calc(var(--header-h) + 12px) }`. Les ancres, le
  focus clavier et les défilements de Dédale s'arrêtent ainsi sous la barre.
  La barre elle-même en est exclue : collante, elle ne quitte jamais l'écran,
  mais ses liens et son bouton sont dans la bande réservée, et leur focus
  clavier remontait la page à chaque Tab (relevé le 09/10). `header *` reçoit
  donc `scroll-margin-top: calc(-1 * (var(--header-h) + 12px))` et
  `scroll-margin-bottom: calc(var(--header-h) + 12px)`, qui descendent leur
  zone de défilement sous la bande sans changer sa hauteur.
- **Mouvement réduit** : la plongée de caméra au scroll (`dive`) est coupée
  quand `prefers-reduced-motion` est actif (aujourd'hui seules la rotation et
  la respiration le sont).
- **Canonical** : chaque page déclare `<link rel="canonical">` vers son URL
  officielle courte (`https://madirayanportfolio.netlify.app/`, `/mesprojets`,
  `/contact`) ; `og:url` suit la même forme.
- **Fichiers non publiés** : `docs/`, `proto/`, `tests/`, `tools/`,
  `README.md`, `_config.yml` et `package.json` ne doivent pas être servis, ni
  `package-lock.json` : absent du dépôt (`.gitignore` l'écarte), il est écrit
  au déploiement dans le dossier publié par le `npm install` que Netlify lance
  dès qu'il trouve un `package.json`.
  - GitHub Pages (build Jekyll) : `_config.yml` avec
    `exclude: [docs, proto, tests, tools, README.md, package.json]` ; les
    fichiers commençant par `_` (dont `_redirects`) ne sont pas publiés par
    Jekyll.
  - Netlify : `_redirects` avec des règles **forcées** (`!`), sans quoi Netlify
    sert quand même un fichier qui existe :
    `/docs/* /404.html 404!`, de même pour `/proto/*`, `/tests/*`, `/tools/*`,
    `/README.md`, `/_config.yml`, `/package.json` et `/package-lock.json`.
- **Page 404** : `404.html` **autonome** (servie à n'importe quelle profondeur
  d'URL, et le miroir est sous un sous-chemin) : CSS en ligne, aucun fichier
  externe, favicon en `data:` URI, lien absolu vers
  `https://madirayanportfolio.netlify.app/`, `<meta name="robots" content="noindex">`,
  ni Dédale ni canonical.
- **Outils** : `tools/serve.mjs`, serveur statique local en Node sans
  dépendance, pour les vérifications de la section 8.2 (formes courtes,
  règles de `_redirects`, page 404, `?nojs` pour servir une page sans script,
  `--lent=<préfixe>` pour simuler un réseau lent) ; `tools/capture.mjs`,
  captures page entière, écran par écran à chaque largeur, par Edge sans
  interface (émulation mobile réelle, WebGL logiciel) pour la section 8.3.
- **README** : réécrit (stack réelle, lien vers le site, aperçu, lancement
  local, commande de test).

## 4. Lot 2 — Projets

### 4.1 Sélection et ordre

| Page | Projets |
|---|---|
| Accueil (4 vignettes) | Sniper, AITHAN, FEMED, Battle of Roles |
| Accueil (5 nœuds de galaxie, depuis le 03/12) | les quatre ci-dessus, plus Tout Night |
| Projets (5 fiches) | Sniper, AITHAN, FEMED, Battle of Roles, Tout Night |

Le site vitrine disparaît (fiche, vignette, nœud, image `site-vitrine.webp`).
La ligne de comptage de la page Projets et les meta descriptions sont mises à
jour.

### 4.2 Identifiants et lien vignette ↔ nœud de galaxie

Aujourd'hui, une vignette allume le nœud de même index (`index.html:237-242`) ;
changer l'ordre d'un côté casse l'autre. Chaque vignette porte désormais
`data-project="<id>"` et chaque nœud un champ `id` identique ; le lien se fait
par identifiant. Identifiants : `sniper`, `aithan`, `femed`, `toutnight`,
`battle`. Ce sont aussi les `id` des fiches de la page Projets (`#aithan` et
`#toutnight` sont créés ici).

Couleurs des nœuds, par catégorie : jeux en cyan (`#35d6e8` : Sniper, Battle
of Roles), web en accent (`#f5436f`, voir 5.4 : FEMED, Tout Night), IA en violet
(`#9a58eb`, déjà présent dans les halos du fond : AITHAN).

Tout Night (03/12) n'a pas de vignette, donc son nœud ne s'allume pas au survol.
Il est posé haut, près du centre (`x -60, z 0, h 114`). Sa pile affichée est
« Django, Node.js, React ». À la hauteur des autres nœuds, il n'y avait aucune
place : sur le tour complet de la caméra, dans la bande de 329 × 238 px du
téléphone, son étiquette en croisait toujours une autre. La recherche a porté
sur tout le plan, puis sur les cinq nœuds ensemble. À sa place actuelle, son
étiquette garde au moins 18 px d'écart avec les autres et 22 px de marge au
cadre. Un test témoin le redescend à h 48 et voit le recouvrement.

### 4.3 Format des fiches

Les pavés d'environ 100 mots deviennent une fiche lisible en diagonale :
sur-titre, titre, puis une liste de définitions `<dl>` à trois entrées
(**Contexte**, **Mon rôle**, **Résultat**, 140 caractères au plus chacune),
les pastilles de stack et les liens (GitHub, démo vidéo, site en ligne).
Les textes sont rédigés à partir des README des dépôts, puis relus et validés
par Rayan avant publication.

- **AITHAN** : présenté honnêtement comme fork de Mark-XLIX (CC BY-NC 4.0) dont
  le cerveau cloud a été remplacé par une pile locale ; « Mon rôle » liste les
  apports (pile vocale locale, mémoire, RAG, interface Cosmos, tests).
- **Tout Night** : projet solo. Lien vers le dépôt principal, mention de la
  version Docker.
- **FEMED** : « refonte complète » partout (la page Projets disait
  « développement et maintenance »). La pastille de traduction devient
  GTranslate, conforme au site en ligne (Polylang retiré).

Une fiche sur deux a l'image à droite sur ordinateur. Ces fiches-là (AITHAN,
Battle of Roles) ont le texte avant l'image dans le HTML, pour que Tab suive
l'écran (26/11). Sur téléphone, l'image repasse au-dessus du texte
(`order: -1`) et `reading-flow: grid-order` rend à Tab l'ordre de l'écran dans
Chrome et Edge ; dans Safari et Firefox, Tab y atteint le texte avant le bouton
de démo, ordre qui reste sensé (accepté).

### 4.4 Médias

- Vignettes en 16:10, WebP, 150 Ko au plus, sans texte coupé (la vignette FEMED
  actuelle coupe le titre).
- `sniper.jpg` (640×360) est remplacée par une capture d'au moins 1280 px.
- Vidéos : mp4 H.264, 720p, 20 à 40 s, sans son, 2 Mo au plus.
  **Exception AITHAN** : c'est un assistant vocal, la démo garde son son (AAC
  mono, 64 kb/s environ) ; elle ne se lit qu'au clic, dans la lightbox, et
  l'aperçu au survol (7.2) reste muet (`muted`). Le plafond de 2 Mo s'applique.
  **Exception Battle of Roles** : sa démo, déjà sur le site avant la refonte,
  est gardée telle quelle (14,3 s, 1000×890, 0,2 Mo).
- Pastilles posées sur une image (« DÉMO », « DÉMO VIDÉO », « EN LIGNE ») :
  fond `rgba(20, 23, 28, .97)`, qui tient 4,5:1 même sur du blanc (à .85, le
  rose de « DÉMO » tombait à 3,15:1), sans `backdrop-filter`. Dans une vignette
  de 450 px de large au plus (`@container` ; 430 px avant le lot 3, relevé
  parce qu'à 11 px le libellé long est plus large ; padding court
  `6px 9px`), le bouton dit « DÉMO » et se
  place comme le badge de l'accueil : « DÉMO VIDÉO » recouvrait « Roles » dans
  l'image de Battle of Roles (mesuré dans Edge de 320 à 1600 px, 26/11). Son
  nom accessible ne change pas.
- Sans JavaScript, les boutons de démo sont masqués : rien ne les relie au
  lecteur (accepté le 26/11).
- Conversion sans téléchargement : les composants vidéo intégrés à Windows
  (WinRT `Windows.Media.Editing`, appelés depuis PowerShell) lisent les MKV
  d'OBS, coupent, passent en 720p et encodent en mp4 H.264 (lecture du MKV et
  extraction d'images vérifiées le 07/10).
- **Source unique de vérité pour les vidéos** : l'attribut `data-video` du
  bouton de démo d'une fiche. Sa présence décide du bouton « Démo vidéo », du
  badge « Démo » de la vignette, de l'aperçu au survol (section 7), de l'action
  « Voir la démo » de Dédale et de la ligne de comptage. Ajouter une vidéo plus tard
  revient à ajouter ce bouton et ses fichiers, puis à mettre à jour la ligne de
  comptage.
- **AITHAN** (décision du 24/11) : la démo est montée à partir de
  l'enregistrement OBS du 27/08 fourni par Rayan. Fenêtre seule, recadrée en
  1280×720 sans webcam, panneaux, journal ni barre des tâches ; deux échanges
  (le plat préféré par l'outil `recall_memory`, la description du CV par
  `read_document`) ; les commentaires que Rayan faisait par-dessus sont coupés,
  la réflexion est accélérée ×2 et le dit à l'écran, des sous-titres propres
  remplacent ceux de l'application. 27 s, son gardé, 1,9 Mo. La vignette et
  l'affiche sont tirées du même enregistrement (outil `recall_memory` visible,
  aucun curseur, aucun texte privé). Sur téléphone, les sous-titres incrustés
  font 5 px de haut et les commandes du lecteur les couvrent : la démo a aussi
  une piste WebVTT, `assets/video/aithan.vtt` (six repères, temps relevés
  image par image), désignée par `data-captions` sur le bouton comme la vidéo
  par `data-video`. La lightbox la pose à l'ouverture
  (`<track kind="captions" srclang="fr" label="Français">`, sans `default`) et
  la retire à la fermeture. Le nom du bouton annonce le son : « Voir la démo
  vidéo d'AITHAN, avec le son ».
- **Sniper** (décision du 24/11) : la démo est une boucle muette de 21,2 s
  montée à partir des plans bruts tournés dans le jeu par la session
  Motion-Design pour la bande-annonce, refilmés le 25/11 sur le jeu du lot 3 :
  quatre missions, l'enquête, puis le tir, sans texte ajouté ni son. Titre de
  la lightbox : « Sniper, plans tournés dans le jeu » (26/11). Caméra de
  bande-annonce : du jeu, seuls la lunette et le repère de cible restent à
  l'image.
  La vignette est une image propre du même tournage (mission 1, le marché, de jour),
  1280×800. Règles de Rayan respectées : aucun corps de la femme ni de la fille,
  pas de calque « CIBLE NEUTRALISÉE ».
- **Tout Night** : pas de vidéo. La capture est faite localement : le dépôt est
  sur le poste (`C:\Users\shark\Tout-Night-`), avec ses dépendances installées
  (environnement Python, `node_modules`) et une base SQLite remplie par
  `populate_data.py`, donc sans téléchargement (à confirmer au lancement).
- **Médias reçus le 24/11** : il n'y a plus rien à attendre pour le lot 2.
  Trois fiches ont une démo (Sniper, AITHAN, Battle of Roles) ; la vignette
  d'AITHAN sur l'accueil porte donc le badge « Démo ». La boucle Sniper a été
  refaite le 25/11 sur les plans refilmés (section 2).

## 5. Lot 3 — Premier écran et lisibilité

### 5.1 Héros

- Sur-titre au-dessus du `h1`, lisible (13 px au moins) :
  « Rayan Madi · Développeur full-stack ».
- Le paragraphe d'accroche (`.lead`) est réécrit pour citer les quatre projets
  de l'accueil et perd son tiret cadratin. Texte (validé le 07/10, fin ajustée
  le 09/10 quand Tout Night a quitté l'accueil, à revalider par Rayan) :
  « Je développe des applications web complètes, du front au back : interfaces,
  API, bases de données, mise en production. Parmi mes derniers projets : un
  jeu 3D multijoueur écrit sans moteur, le site d'une ONG présente dans 13
  pays, un assistant vocal à IA locale et un jeu de cartes en ligne avec sa
  base de données. » (« à IA locale » au lieu de « IA 100 % local », 26/11)
- Sous le paragraphe, une ligne visible à toutes les largeurs, qui mène au
  Parcours (`#parcours`) : « En alternance chez Maestro Media ·
  Paris » (26/11 ; elle remplace la ligne de disponibilité prévue le 07/10).
  L'ancre est écrite seule : `index.html#parcours`, depuis l'adresse
  canonique « / », faisait recharger la page avant de défiler (revue finale,
  01/12).
- Boutons inchangés : « Voir les projets » et « Télécharger mon CV ».
- Pastille de la barre : voir 5.7.

### 5.2 Carte profil

- Ligne « PARIS · ALTERNANCE 2026 », qui devient « PARIS · EN ALTERNANCE »
  (26/11), portée à 11 px au moins.
- Pastilles alignées sur ce que les projets prouvent : Unreal sort (aucun projet
  ne le montre) ; Django et Docker entrent (Tout Night, projet solo).

### 5.3 Remonter les projets

- Le padding vertical du héros passe de 72/44 px à 48/32 px (`accueil.css:12`).
- La bande de galaxie passe de `clamp(300px, 36vw, 460px)` à
  `clamp(240px, 26vw, 330px)`. Le maximum prévu le 07/10 était de 360 px : il
  laissait le titre « Projets » à 1027,1 px (mesuré dans Edge le 01/12) et ne
  tenait pas l'acceptation ci-dessous ; il a été ramené à 330 px.
- **Acceptation**, mesurée avec tout le lot 3 appliqué : à 1440×900, le haut du
  titre « Projets » est à 1000 px au plus du haut de la page. S'il ne l'est pas,
  on réduit encore la bande, jamais la taille du `h1`. **Mesuré le 01/12**
  (Edge, mouvement réduit, finitions de la revue finale comprises) : 997,1 px,
  bande de 330 px.

### 5.4 Lisibilité

- `--dim` passe de `#5f6b7a` (3,31:1 sur `--bg`) à `#7d8897` (5,00:1 sur
  `--bg`, 4,54:1 sur `--surface`).
- `--accent` passe de `#f43f6e` (4,499:1 sur `--surface`, sous le seuil) à
  `#f5436f` (4,60:1 sur `--surface`, 5,06:1 sur `--bg`, et 5,06:1 pour le texte
  `#14171c` des boutons pleins). Différence invisible à l'œil. Les couleurs
  codées en dur (nœuds de galaxie, sprite de Dédale) suivent la nouvelle valeur ;
  les halos décoratifs en `rgba` ne changent pas.
- Aucun texte sous 11 px. 16 déclarations sont concernées aujourd'hui :
  `accueil.css:73, 87, 105, 128, 188, 206, 216, 241, 248`, `base.css:91`,
  `contact.css:48`, `projets.css:22, 67, 92, 102, 191` (dont le HUD et les
  étiquettes de nœuds). Les tailles d'icônes (`accueil.css:197`,
  `.badge .icon`) ne sont pas concernées.
- À 375 px, le nœud SNIPER de la galaxie (x -235, en ligne depuis juillet)
  sortait du cadre pendant 28 % du tour (relevé le 26/11), et le test de cadre
  du lot 2 l'exceptait nommément. Ce n'est plus le cas : le nœud, devenu LINE,
  a été rapproché du centre le 27/11 (x -195), il tient dans le cadre de
  329 px avec 1,6 px de marge et l'exception est retirée (voir 5.8).
- **Contraste sur le fond réellement peint** (revue finale, 01/12). Les
  rapports ci-dessus valent sur `--bg` et `--surface`. Or les pages sont
  posées sur les halos fixes du fond, où tout texte de la colonne passe en
  défilant : le fond peint y monte à rgb(31, 59, 68), `--muted` y tombe à
  3,9:1, `--dim` et `--accent` à 3,3:1 (mesuré dans Edge de 320 à 1440 px,
  une prise tous les 64 px). Les halos et les jetons ne changent pas ; ce sont
  les petits textes posés à même ce fond qui changent de couleur :
  - gris de l'accroche, `#a8b2c0` (5,4:1 au pire sur un halo) : ligne d'état
    du héros, texte et étiquettes du Parcours, « TOUT VOIR », ligne de compte,
    sur-titres et libellés des fiches de Projets, « VOIR PLUS SUR GITHUB »,
    pied de page ;
  - dates du Parcours en rose éclairci, `#f985a1` (l'accent à 35 % de blanc,
    4,9:1 au pire) ;
  - carte profil : fond à .76 au lieu de .62, ses libellés en `--dim` et sa
    ligne en `--accent` y tiennent 4,5:1 sans changer de couleur ;
  - ligne de technologies des vignettes de l'accueil en `#b6c0cd`, le gris
    des pastilles : sur l'image claire de FEMED, `--muted` ne dépassait pas
    4,2:1.
  `--muted`, `--dim` et `--accent` restent pour les fonds opaques ou assez
  couverts (pastilles, cartes, barre, badges). Reste connu, antérieur au
  lot 3 et laissé à la décision de Rayan : la barre, translucide (.72),
  s'éclaircit quand une vignette claire défile dessous, et ses liens y
  passent sous 4,5:1 (jusqu'à 2,7:1 pour le lien courant sur Projets) ; au
  survol, qui éclaircit l'image, le titre « FEMED » de sa vignette descend à
  4,0:1.
- Ligne de compte et sur-titres de Projets : interligne de 17 px au lieu
  de 1. À 11 px, ils passent sur deux lignes sur téléphone (360 px, et 375 px
  avec une police à chasse de 0,6 em), qui se touchaient ; des marges de -3 px
  rendent les 6 px ajoutés, rien ne bouge quand le texte tient sur une ligne.
- Badge « DÉMO » des vignettes de l'accueil : dans une vignette de 280 px de
  large au plus (`@container`), il ne garde que son icône, dans un rond de
  21 px ; son mot reste dans la page pour les lecteurs d'écran. À 11 px, il
  recouvrait la fin de « Roles » dans l'image de Battle of Roles (jusqu'à
  15 px, mesuré dans Edge). « EN LIGNE » garde son mot.
- Focus clavier : les liens de la barre, la pastille et les boutons gardent
  le contour commun (2 px, accent) ; leurs règles le retiraient.

### 5.5 Partage

- `og-banner.png` (1200×630) et `favicon.svg` refaits avec l'identité actuelle
  (accent rose, fond sombre ; ils gardent l'ancienne identité violette).
- `og:description` et `description` de l'accueil disent « en alternance chez
  Maestro Media » (26/11 ; elles disaient « en recherche d'alternance »).

### 5.6 Ancre du Parcours

La section Parcours (`index.html:163`) reçoit `id="parcours"` (utilisé par Dédale).

### 5.7 L'alternance chez Maestro Media (26/11)

Le portfolio est une vitrine : il montre ce que Rayan fait, sans appel à
l'embauche. Partout, « en recherche d'alternance », « Disponible » et
« disponible immédiatement » disparaissent.

- **Parcours** : en tête de la frise, avant le Bachelor :
  - date : « Sept. 2026 – 2027 » ;
  - titre : « Développeur full-stack · Maestro Media », étiquette
    « ALTERNANCE · EN COURS » ;
  - texte : « Développement de MaestroCall, l'outil d'appels interne de
    l'équipe commerciale (Next.js, React, Twilio, PostgreSQL via Supabase).
    Rythme 3 semaines entreprise / 1 semaine école. »
  La pastille « EN RECHERCHE D'ALTERNANCE 2026-2027 · 3 SEMAINES ENTREPRISE /
  1 SEMAINE ÉCOLE » est retirée : la ligne Maestro Media dit déjà tout.
- **Pastille de la barre** (les trois pages) : « En alternance · Maestro
  Media », précédée d'un point orange (au lieu du point vert « disponible »),
  décoratif (`aria-hidden`) : le texte porte seul le sens. Elle mène au
  Parcours (`index.html#parcours` ; `#parcours` seul sur l'accueil, voir 5.1)
  au lieu de Contact. Contraste du texte
  inchangé ; le point, ≥ 3:1 sur le fond de la barre.
- **Contact** : accroche et `og:description` « Un projet, une question
  technique, ou juste envie d'échanger. » ; le bloc « En recherche /
  Alternance 2026 — 2027 / rythme » devient « En alternance » / « Maestro
  Media, 2026-2027 » / « 3 semaines entreprise / 1 semaine école » ;
  `description` : « Contacter Rayan Madi, développeur full-stack à Paris, en
  alternance chez Maestro Media. »
- **CV** : le bouton et le fichier restent (Rayan régénère lui-même le PDF ;
  son nom de fichier ne change pas, les liens existants restent bons).
- **Test** : aucune page ne contient plus « recherche d'alternance »,
  « En recherche », « Disponible — » ni « disponible immédiatement » (texte
  visible, `meta`, `title`), et la frise commence par la ligne Maestro Media.

### 5.8 Line (26/11)

Le jeu Sniper s'appelle Line. Graphie : « LINE » en capitales dans les
titres (`h2` de la fiche, `h3` de la vignette de l'accueil, étiquette du nœud
de la galaxie), « Line » dans le texte courant (`data-title` : « Line, plans
tournés dans le jeu » ; `aria-label` : « Voir la démo vidéo de Line » ; `alt` :
« Line, jeu de tir 3D en Three.js » ; textes de Dédale).

- **Ne changent pas** : les identifiants `#sniper` et `data-project="sniper"`,
  les noms des fichiers (`sniper.webp`, `sniper.mp4`, `sniper-poster.webp`) et
  le lien vers le dépôt GitHub `Sniper-Game`, qui n'est pas renommé.
- **Hors périmètre** : le CV en PDF (Rayan) et la description du dépôt GitHub
  (publication, avec son accord).
- Mesuré le 27/11 : LINE ne rentrait pas à 375 px (texte à 39,5 px hors du
  bord, nœud compris) ; le nœud est rapproché du centre, de x -235 à x -195, et
  l'exception du test de cadre est retirée.

### 5.9 Tirets cadratins (26/11)

Plus aucun tiret cadratin (—) dans les textes du site (texte visible,
`title`, `meta`, `alt`, `aria-label`) : « – » dans les intervalles de dates
(« Sept. 2026 – 2027 », « Mars – Mai 2026 »), « · » entre un poste et son
entreprise (« Développeur web · FEMED ») et dans les `title`
(« Rayan Madi · Développeur full-stack »), deux-points ou virgule ailleurs
(« École IMIE Paris : conception… »). Un test le garde sur les quatre pages.

## 6. Lot 4 — Dédale, le guide

### 6.1 Principe

Un petit robot en pixel art, posé sur le bord de l'écran avec un « ! » de donneur
de quête. Il ne fait rien tant qu'on ne lui demande rien. Sur demande, il fait
visiter le site (7 étapes sur les 3 pages) ou répond à 6 questions scriptées.
Tout est statique : aucun appel réseau, aucun coût, aucune invention possible.
Nom : **Dédale**, l'inventeur des automates et l'architecte du labyrinthe.
Les noms de fichiers et de clés de stockage s'écrivent sans accent (`dedale`).

### 6.2 Fichiers

| Fichier | Rôle |
|---|---|
| `assets/js/bot/machine.js` | Logique pure : états, transitions, marqueur, reprise ou abandon de visite. Aucun accès au DOM ni au stockage global : les objets de stockage (`getItem`, `setItem`, et `removeItem` pour effacer une clé) et une fonction `utilisable(selecteur)` lui sont passés en paramètre. Testable sous Node. |
| `assets/js/bot/scenario.js` | Contenu : étapes de la visite, questions, réponses, actions, textes d'interface. Modifiable sans toucher à la logique. |
| `assets/js/bot/dedale.js` | Interface : sprite, bulle, déplacements, mise en surbrillance, clavier. Passe `localStorage` et `sessionStorage` (protégés par `try/catch`) à `machine.js`. |
| `assets/css/dedale.css` | Apparence et animations. |

Chargement : `<script type="module" src="assets/js/bot/dedale.js" async>` en fin de
`<body>` sur les 3 pages ; `dedale.js` charge `dedale.css`. Si une visite est en
cours, ou si un `dedale-goto` attend (6.7), Dédale s'initialise dès l'exécution
du module (ni la visite ni le défilement vers la cible ne doivent attendre
Three.js). Sinon, il s'initialise après `load` (tout de suite si
`document.readyState === 'complete'`), via
`requestIdleCallback(init, { timeout: 2000 })`, avec `setTimeout` en repli.
Si `dedale.css` ne se charge pas, Dédale ne se construit pas : la page reste
celle du lot 3.

Budget : 12 Ko au plus pour les quatre fichiers concaténés, compressés en gzip
niveau 9 (vérifié par un test). La validation du scénario (8.1) n'est pas servie :
jamais appelée chez le visiteur, elle vit dans les aides de test
(`tests/helpers/dedale.mjs`), ce qui a rendu 695 octets au budget (revue
finale). Aucune boucle `requestAnimationFrame` au repos :
les animations de repos sont en CSS.

Chaque `<body>` porte `data-page="accueil|projets|contact"`. Dédale ne déduit
jamais la page de l'URL (Netlify réécrit les URL).

### 6.3 Sprite

Robot de 14×16 pixels dessiné en SVG (rectangles, `shape-rendering: crispEdges`),
affiché à l'échelle 4 sur ordinateur (56×64 px) et 3 sous 720 px. Couleurs :
corps `--muted` (`#8b95a3`), visière `--line` (`#2a3038`), yeux `--cyan`,
antenne et cœur `--accent`. Images : repos, clignement, deux images de marche,
parole (l'antenne clignote). Le regard : les pupilles se décalent d'un pixel
vers le pointeur (écouteur `pointermove` passif, limité à une mise à jour par
image, actif seulement si `(pointer: fine)`). Le marqueur au-dessus de la tête
est un « ! » ou un « ? » jaune (`#f5c542`, 11:1 sur le fond).

### 6.4 États

```
repos ──clic──▶ menu ──« Visite guidée »──▶ visite 1…7 ──« Terminer »──▶ fin ──« Fermer »──▶ repos
                 │                              │ Échap, « Quitter la visite »  ─────────────▶ repos
                 │──« Une question précise »──▶ questions ──clic──▶ réponse ──« Retour »──▶ questions
                 │                              │ « Retour » ──▶ menu ;  Échap ──▶ repos
                 │──« Non merci », Échap, × ─────────────────────────────────────────────────▶ repos
                 └──« Masquer le guide » ──▶ masqué ──clic sur la languette──▶ repos
```

- **Repos** : posé sur le bord droit, dans le tiers bas de la fenêtre (en bas à
  droite sous 720 px). Si la marge droite de la page est plus étroite que le
  sprite, Dédale est à moitié rentré dans le bord (seuls sa tête et son marqueur
  dépassent) et ressort au survol ou au focus. Au repos, il ne recouvre jamais
  de texte. Construit ainsi : Dédale tient dans la gouttière de la page
  (`--gut`), où les textes pleine largeur s'arrêtent (le relevé technique de
  la galaxie a son bord droit sur elle) : il est centré dans la marge droite
  de la colonne tant que cela l'y laisse, sinon posé contre le bord intérieur
  de la gouttière ; à moitié rentré, c'est sa moitié droite qui passe
  sous le bord de la fenêtre, et le marqueur se décale au quart gauche du
  sprite pour rester visible. La boîte de Dédale ne reçoit aucun clic
  (`pointer-events: none`), seuls le robot et la bulle en reçoivent : sa
  moitié vide, Dédale rentré, laisse passer le toucher vers la page (dernier
  lien du pied de page, revue finale).
- **Marqueur** : `done` → « ? » ; sinon `dismissed` → aucun ; sinon « ! ».
  `dismissed` est posé dès le premier clic sur Dédale (ouverture du menu),
  conformément à la décision du 07/10 : le « ! » ne revient pas sur la page
  suivante, que la bulle ait été fermée ou laissée ouverte (question posée,
  GitHub ouvert, CV téléchargé). Il est posé aussi à toute fermeture de la
  bulle sans visite terminée (« Non merci », Échap, ×, « Masquer le guide »,
  visite quittée, fermeture après une réponse) et quand une visite s'arrête
  parce que la page ne correspond plus à son étape. `done` est posé à
  l'affichage de « Quête accomplie ! » et passe devant `dismissed`.
- **Clic sur Dédale, bulle ouverte** : la bulle se replie par le même chemin
  que × (visite arrêtée, `dismissed` posé hors de la fin), et le focus reste
  sur Dédale. Revue finale : Dédale s'annonce comme un bouton qui déplie la
  bulle (`aria-expanded`), et un bouton annoncé « développé » doit se
  replier ; avant, rien ne se fermait et le focus allait au premier choix.
  Pendant le départ vers une autre page, il ne fait rien (× non plus).
  **Échap à la fin** (« Quête accomplie ! ») : retour au repos, « ? » gardé.
- **Menu** : « Bonjour ! Je suis Dédale, le guide de ce portfolio. Je vous fais
  visiter ? » et trois choix : « Visite guidée (1 min) », « Une question
  précise », « Non merci ». La bulle a un bouton × et un lien « Masquer le
  guide ». La bulle des questions n'a pas de phrase d'introduction (aucune
  n'a été validée, rien n'est inventé) : elle liste les six questions et
  « Retour ».
- **Visite lancée depuis Projets ou Contact** : la visite commence toujours à
  l'étape 1. Dédale annonce « On commence par l'accueil » et la navigation part
  aussitôt. Une fois le départ lancé (ici, ou d'une page à l'autre pendant la
  visite), la page change déjà : Échap, × et « Quitter la visite » n'annulent
  plus rien, la visite arrive sur la page suivante.
- **Masqué** : Dédale devient une languette de 18 px sur le bord droit
  (« Afficher le guide »). Le choix est mémorisé d'une page et d'une session à
  l'autre. La languette montre 18 px et se clique sur 22 px de large et 64 px
  de haut : elle tient dans la plus petite marge de la page (22 px à 375 px)
  et ne passe jamais sur le texte. Une visite déjà en cours dans l'onglet
  reprend au rechargement même si le guide a été masqué entre-temps (depuis
  un autre onglet) ; quittée ou finie, Dédale redevient la languette.
- **Effacement automatique** : Dédale est caché quand le menu mobile est ouvert,
  quand un `dialog[open]` existe (lightbox), et sous 720 px quand le focus est
  dans le formulaire (clavier virtuel). Le bouton « Envoyer » compte, pas
  seulement les champs : quand Dédale revenait dès que le focus passait d'un
  champ au bouton, sa bulle, fixe en bas de l'écran, se posait sur le bouton
  entre l'appui et le relâchement, et le clic partait sur elle (rien n'était
  envoyé) ; au clavier, le bouton focalisé et le message de confirmation
  restaient sous la bulle (revue finale). Dédale ne revient jamais pendant
  qu'un pointeur est appuyé (Safari ne donne pas le focus à un bouton
  cliqué), ni à l'instant où un élément prend le focus : au doigt, le
  pointeur est déjà relâché quand le lien touché prend le focus, entre
  `mousedown` et `click`, et la bulle revenue à cet instant avalait le
  toucher (mail, LinkedIn, GitHub, CV : revue finale). `focusin` cache donc
  Dédale mais ne le ramène jamais : il revient une fois le geste fini, quand
  le focus a quitté le formulaire, par les relectures remises à la tâche
  suivante (`focusout`, pointeur relâché ou annulé). L'effacement suit les
  classes et l'attribut `open` par un `MutationObserver`, et le focus par
  `focusin` et `focusout` (pas de `:has`).
  À l'arrivée à l'étape 7 sur un téléphone, la bulle, rangée en bas, recouvre
  encore le bas du formulaire (la carte fait 569 px de haut, il en
  reste 437 entre la barre et la bulle à 375 × 812 px) : elle s'efface dès
  que le visiteur touche un champ.
- **Plan d'empilement** : au-dessus du contenu, sous la barre de navigation
  (`z-index` 30) et sous la lightbox (top layer).

### 6.5 Visite : déplacements et pages

- **Pas d'attente** : à chaque étape, le texte et les boutons s'affichent
  immédiatement ; la page défile vers la cible et Dédale marche en parallèle, en
  400 ms au plus. La marche démarre à `scrollend`, avec un délai de repli de
  600 ms.
- **Cible** : elle reçoit un contour d'accent tant que l'étape est affichée.
  Une cible plus haute que l'écran est alignée par le haut, sous la barre.
  Exception depuis le 03/12 : à 820 px et moins, où les fiches de Projets sont
  empilées (image puis texte), une fiche est alignée par son texte
  (`.project-body`). Son image passe au-dessus de la barre, le contour reste
  sur la fiche entière. Sans cela, la bulle rangée en bas cachait le texte
  présenté sous l'image : 8 à 10 textes de la fiche à 375 × 812 px, 0 à 2
  maintenant (des liens GitHub).
- **Placement** : sur ordinateur, Dédale se place à côté de la cible si l'espace
  libre entre la cible et le bord de la fenêtre dépasse la largeur du sprite
  plus 24 px ; sinon, et toujours sous 720 px, Dédale se range en bas de la fenêtre
  (position fixe). La bulle est placée vers l'intérieur de la fenêtre et reste
  entre le bas de la barre et le bas de l'écran au moment du placement.
  Construit ainsi, à côté d'une cible : si le bas de la cible est à l'écran,
  Dédale se place dans la marge, au coin bas de la cible, et sa bulle juste
  sous lui, vers l'intérieur ; quand la bulle dépasserait le bas de l'écran,
  Dédale remonte le long de la cible jusqu'à ce qu'elle y tienne (8 px
  au-dessus du bas), et la bulle passe alors sur le bas du cadre de la cible
  (un test vérifie à 1536 × 730 px qu'elle n'en recouvre aucun texte). Si le
  bas de la cible est sous l'écran, Dédale se place au coin haut de la cible
  et la bulle, à sa gauche, est bornée entre la barre et le bas de l'écran.
  Rangé en bas de la fenêtre, la bulle est au-dessus de lui ; sous 720 px
  elle prend la largeur de la page moins 8 px de chaque côté, largeur lue
  sans la barre de défilement (`--l`, publiée par `dedale.js` : `100vw` la
  compte, et la bulle sortait de 7 px à gauche dans une fenêtre d'ordinateur
  étroite). Elle peut alors recouvrir une partie d'une cible plus haute que
  la place qui reste au-dessus d'elle. Sous 720 px, les boutons d'une étape
  sont côte à côte, et la bulle est moins haute d'une ligne de bouton.
  Un libellé sur deux lignes ne laisse pas un mot seul en bas
  (`text-wrap: pretty` : « Télécharger le CV » puis « (+1 XP) »).
- **Place réservée** (03/12) : pendant une visite, tant que Dédale est rangé
  en bas, `dedale.js` pose `data-dedale-bas` sur `html` et la page garde sous
  elle une place de `50vh` (`padding-bottom` du `body`). La dernière fiche
  ou le formulaire peuvent ainsi monter sous la barre, au-dessus de la bulle,
  au lieu d'être retenus par le bas de la page (Tout Night à 1366 × 768 px :
  7 textes cachés avant, aucun après). L'attribut est posé avant le
  défilement de l'étape et retiré quand la visite s'arrête ; à côté d'une
  cible, rien n'est réservé.
- **Compteur** : « n / total » en haut de la bulle, en chiffres tabulaires.
- **Suivi au défilement** : à côté d'une cible, Dédale et sa bulle sont en
  `position: absolute` en coordonnées du document ; ils suivent la cible sans
  JavaScript quand la page défile. Leur position est recalculée au
  redimensionnement (`ResizeObserver` sur la cible et sur la fenêtre).
- **Cible inutilisable** : si la cible est absente, de taille nulle, en
  `visibility: hidden`, ou si elle contient un `canvas` non rendu (galaxie
  sans WebGL : `#scene-band` garde sa taille, son canevas est en
  `display: none`), l'étape est sautée et le compteur s'ajuste : une étape
  sautée retire 1 au total, sur la page courante comme sur les suivantes
  (le nombre d'étapes déjà sautées voyage avec la visite, voir 6.8).
- **Changement de page** : Dédale sort par le bord (200 ms au plus) et la
  navigation part ; sur la page suivante, il entre par le bord et reprend
  l'étape. Au changement de page, le focus va au bouton principal de la bulle.
- **Rechargement** pendant une visite : la visite reprend à son étape.
- **Précédent / Suivant du navigateur** : si la page affichée correspond à
  l'étape mémorisée, la visite reprend ; sinon elle s'arrête. Une page restaurée
  depuis le cache d'historique ne rejoue pas `load` : `dedale.js` écoute
  `pageshow` (`event.persisted`) pour relire l'état et se resynchroniser.
- **Stockage indisponible** : la visite ne peut pas passer d'une page à
  l'autre ; à la dernière étape de la page courante, la bulle indique où se
  trouve la suite et la visite se termine. Construit ainsi : le texte de
  l'étape est suivi, à la ligne, de « La suite de la visite est sur la page
  Projets » (ou Contact), avec un seul bouton « Fermer », et la visite finit
  sans « Quête accomplie ! ». Lancée hors de l'accueil, la bulle dit « La
  suite de la visite est sur la page Accueil » et « Fermer ».

### 6.6 Clavier, lecteurs d'écran, mouvement réduit

- Dédale est un `<button>` (« Ouvrir le guide », `aria-expanded`). À l'ouverture,
  le focus va au premier choix de la bulle. Activé bulle ouverte, il la replie
  comme × et garde le focus (6.4).
- Dédale ne traite une touche que si le focus est dans Dédale, et l'ignore si
  `event.defaultPrevented`, si `event.isComposing`, si elle est répétée par le
  clavier tenu enfoncé (`event.repeat` : un appui, une étape), si Alt, Ctrl ou Méta est
  enfoncée (Alt+→ fait avancer le navigateur dans son historique, pas la
  visite), si la cible est un champ
  (`input`, `textarea`, `select`, `[contenteditable]`) ou une `video`, ou si un
  `dialog[open]` existe. Les touches sont lues par `event.code`
  (`ArrowRight`, `Escape`), jamais par `event.key`. → passe à l'étape suivante ; Entrée active
  normalement le bouton qui a le focus (aucun gestionnaire en plus, pour ne pas
  avancer deux fois) ; Échap suit le diagramme 6.4 et rend le focus à Dédale.
  Dédale n'appelle jamais `preventDefault()` sur Échap.
- Après « Voir la démo », à la fermeture de la lightbox, le focus revient au
  bouton « Suivant » de la bulle.
- La bulle n'est pas modale : la page reste utilisable pendant la visite.
- Le texte de la bulle est annoncé par une région `aria-live="polite"` créée
  vide à l'initialisation ; le texte y est écrit environ 100 ms plus tard, pour
  que les lecteurs d'écran l'annoncent aussi au changement de page.
- Avec `prefers-reduced-motion` : ni balancement, ni clignement, ni regard, ni
  antenne qui clignote, ni marche. Dédale change de place instantanément et le
  défilement est immédiat.

### 6.7 Scénario

**Visite guidée**

| # | Page | Cible | Texte | Actions |
|---|---|---|---|---|
| 1 | Accueil | `.profile-card` | Voici Rayan, développeur full-stack en alternance chez Maestro Media et en 3ᵉ année de Bachelor à Paris. | Suivant |
| 2 | Accueil | `#scene-band` | Cette galaxie est codée en Three.js. Chaque point est un projet. Essayez de la faire tourner. | Suivant |
| 3 | Accueil | `#parcours` | Diplômé concepteur développeur web et mobile. Avant Maestro Media, deux stages, dont la refonte du site d'une ONG présente dans 13 pays. | Voir ses projets → (page Projets) |
| 4 | Projets | `#sniper` | Line : un jeu de tir 3D multijoueur, écrit sans moteur de jeu. | Voir la démo · Suivant |
| 5 | Projets | `#aithan` | Un assistant vocal dont l'IA tourne en local. Il a repris un projet au code public et en a remplacé tout le cerveau. | Voir la démo · Suivant |
| 6 | Projets | `#toutnight` | Le plus proche de votre quotidien : une API Django, du temps réel en Node.js, React et Docker. | Suivant → (page Contact) |
| 7 | Contact | `.contact-form-card` | Quête finale : lui écrire. Formulaire, mail ou LinkedIn, comme vous préférez. | Télécharger le CV (+1 XP) · Terminer |

- La fin affiche « Quête accomplie ! » et un bouton « Fermer ».
- Les textes des étapes 3 et 6 et la réponse sur les technos sont confirmés
  (FEMED en « refonte complète », Tout Night en solo).
- Mis à jour le 26/11, validés par Rayan : étapes 1 à 5 et les trois
  premières questions (alternance chez Maestro Media, Line, « à IA locale » ;
  l'étape 2 ne dit plus « codée à la main », qui contredisait la mention
  « développement assisté par IA » du 09/10, ni l'étape 4 « le plus
  ambitieux »).
- « Voir la démo » n'apparaît que si la fiche a un `data-video` (4.4).

**Questions précises**

| Question | Réponse | Action |
|---|---|---|
| Que fait-il en ce moment ? | En alternance chez Maestro Media pour 2026-2027, il y développe MaestroCall, l'outil d'appels de l'équipe commerciale. | Voir le parcours |
| Son projet le plus technique ? | Line : rendu 3D, IA des personnages et multijoueur, sans moteur de jeu. | Voir le projet |
| Quelles technos maîtrise-t-il ? | React et Django (Tout Night), PHP et WordPress (FEMED, en production), Three.js (Line), Python et IA locale (AITHAN), Next.js et Supabase chez Maestro Media. | Voir les projets |
| A-t-il déjà travaillé en entreprise ? | Oui : il est en alternance chez Maestro Media, après deux stages, chez FEMED (site en production) et chez LDLC. | Voir le parcours |
| Je peux voir son code ? | Tout est sur GitHub. | Ouvrir GitHub |
| Je veux son CV | Le voici. | Télécharger le CV (+1 XP) |

**Textes d'interface** (à relire par Rayan avec le reste) : « Ouvrir le
guide », « Afficher le guide », « Masquer le guide », « Quitter la visite »,
« Retour », « Fermer », « Terminer », « On commence par l'accueil »,
« Quête accomplie ! », « +1 XP », et le texte de suite quand le stockage est
indisponible (« La suite de la visite est sur la page Projets »).

**Types d'action** : `next` (étape suivante), `goto` (page et cible), `video`
(déclenche le bouton de démo de la cible), `download` (CV, affiche « +1 XP »),
`link` (lien externe dans un nouvel onglet), `finish`.

**`goto` hors visite** (réponses aux questions) : Dédale reste au repos et ne
marche pas. Sur la page courante, la page défile vers la cible ; sur une autre
page, la navigation part vers la page, et la clé `sessionStorage["dedale-goto"]`,
lue une seule fois à l'arrivée, fait défiler vers la cible. Dans les deux cas,
la cible reçoit le contour d'accent pendant 3 s. Aucune vidéo n'est lancée à
distance (la lecture automatique serait bloquée de toute façon). « Voir les
projets » (question sur les technos) vise l'en-tête de la page Projets
(`.page-head`). Cet en-tête prend toute la largeur et commence sous la barre :
son contour ne se voyait que par le bas. La page y arrive toujours, mais le
cadre de 3 s (2 px d'accent) entoure son bloc de titre (`.page-head-inner`),
rentré de 4 px en haut pour rester sous la barre (revue finale).

Dans la visite, les boutons qui changent de page (« Voir ses projets → »,
« Suivant → ») sont des actions `next` : la page suivante se déduit de l'étape
suivante. `goto` ne sert qu'aux réponses.

### 6.8 Mémorisation

- `localStorage["dedale"]` : `{ v: 1, dismissed, done, hidden }`.
- `sessionStorage["dedale-tour"]` : `{ step, page, saut }` pendant une visite
  (`saut` : nombre d'étapes déjà sautées, pour que le compteur reste juste
  d'une page à l'autre ; absent, il vaut 0).
- `sessionStorage["dedale-goto"]` : `{ page, target }`, effacée dès sa lecture.
- Toute lecture ou écriture passe par un `try/catch`. Si le stockage est
  indisponible (données bloquées), Dédale fonctionne avec les valeurs par défaut et
  ne mémorise rien (voir 6.5 pour la visite).
- Une valeur illisible ou retouchée à la main est absorbée sans erreur : une
  étape qui n'est pas un entier arrête la visite, un `saut` hors de 0 à l'étape
  compte pour 0, une cible de `dedale-goto` qui n'est pas un sélecteur est
  ignorée (revue finale).

## 7. Lot 4 — Motion design

### 7.1 La vignette devient la fiche

Transition entre pages (View Transitions API, inter-documents), d'une vignette
de l'accueil vers sa fiche sur la page Projets. Chrome et Edge 126+, Safari
18.2+ ; les autres navigateurs naviguent normalement.

- `@view-transition { navigation: auto; }` dans `base.css`, sous
  `@media (prefers-reduced-motion: no-preference)`. La même règle est répétée
  en ligne, en premier, dans le `<head>` de la page Projets, page d'arrivée :
  une fois sur trois, Edge décidait avant que `base.css` soit appliqué et
  abandonnait la transition (mesuré au lot 4). La page Contact s'en retire
  (`@view-transition { navigation: none; }` dans `contact.css`) : sans cela,
  la quitter lançait une transition que la page suivante abandonnait, avec
  une erreur dans sa console.
- Pas de fondu général : `::view-transition-old(root)` et
  `::view-transition-new(root)` sans animation. Seule la vignette se transforme,
  conformément à la règle « montrer du contenu » (section 2). Une navigation qui
  ne part pas d'une vignette (menu, liens) se fait donc sans animation.
- Les noms sont posés **dynamiquement**, sinon toutes les vignettes partiraient
  vers leurs fiches à chaque navigation :
  - page de départ (l'accueil, par `assets/js/vignettes.js`, chargé par elle
    seule) : à l'événement `pageswap`, si l'URL de destination vise une fiche
    (`…mesprojets#<id>`, quelle que soit la forme de l'URL) **et** si le clic
    venait de la vignette `[data-project="<id>"]`, cette vignette reçoit
    `view-transition-name: proj` ; sinon la transition est sautée
    (`skipTransition()`) : un lien de la galaxie vers la même fiche ne
    transforme pas la vignette. Le nom est retiré à `pageshow` (retour depuis
    le cache d'historique) ;
  - page d'arrivée (Projets) : un écouteur `pagereveal`, dans le script
    classique en ligne du `<head>` (il doit exister avant le premier rendu),
    lit `location.hash` et pose `view-transition-name: proj` sur le
    `.project-media` de la fiche visée. `.in` est ajoutée à la fiche
    elle-même (`article.reveal` ; `.project-media` ne porte pas `.reveal`),
    avec `transition: none` le temps de la transition (sinon `.js .reveal` la
    rendrait invisible, puis la ferait remonter, pendant la transition). La
    fiche est aussi amenée à sa place d'un coup (`scrollIntoView` instantané),
    après que le script a publié la hauteur de la barre (`--header-h`, d'où
    `scroll-padding-top`) : le navigateur ne défile vers l'ancre qu'une fois
    la page chargée, et `ui.js`, en fin de page, publiait la hauteur trop
    tard (la fiche remontait de 3 px après la transition). Sans fiche visée,
    la transition est sautée ;
  - au départ de la page Projets, toute transition est sautée (`pageswap`
    dans le même script) : seule une vignette de l'accueil en lance une ;
  - `<link rel="expect" href="#battle" blocking="render">` sur la page Projets,
    pour que les fiches soient analysées avant le premier rendu.
- Durée 350 ms au plus : 300 ms retenus (`::view-transition-group(proj)`).

### 7.2 Aperçu vidéo au survol

Sur les vignettes de l'accueil dont la fiche a un `data-video` : seulement si
`(hover: hover) and (pointer: fine)`, sans mouvement réduit, et sans mode
économie de données (`navigator.connection?.saveData`, qui n'existe que dans
Chromium ; ailleurs, la condition est considérée comme remplie). Après 150 ms
de survol, une `<video muted loop playsinline>` se superpose à la vignette ;
elle est retirée à la sortie. Revue finale : elle est d'abord arrêtée et son
téléchargement coupé (source retirée, puis `load()`), pour qu'un survol bref
sur une connexion lente ne tire plus de données ; il en va de même au retour
depuis le cache d'historique (`pageshow` persisted), où l'aperçu de la
vignette cliquée restait en lecture jusqu'au mouvement suivant du pointeur. L'accueil ne connaît pas les vidéos : chaque
vignette à démo porte `data-preview`, et un test exige qu'il soit égal au
`data-video` de sa fiche (la fiche reste la source de vérité, comme pour le
badge « DÉMO »).

### 7.3 Micro-interaction

Le bouton du formulaire affiche un état de succès pendant 2,5 s : icône `i-check`
(à ajouter à `icons.svg`) et « Envoyé », en plus du message existant.

Construit ainsi :

- la flèche et la coche sont toutes deux dans le bouton ; la classe `ok`
  choisit laquelle se voit. La coche grossit en 200 ms (coupé en mouvement
  réduit). Le bouton garde la couleur d'accent ;
- pendant l'envoi, le bouton dit « Envoi… » et est déclaré inactif par
  `aria-disabled="true"`, sans être désactivé (`disabled`) : désactivé, il
  perdait le focus dans Edge, qui ne le lui rendait pas, et un visiteur au
  clavier se retrouvait sur `<body>`. C'est le script qui refuse un second
  envoi tant que le premier n'a pas répondu ;
- le bouton garde sa largeur de repos (106,5 px) pendant « Envoi… » et
  « Envoyé » : à l'envoi, le libellé reçoit en largeur minimale celle qu'il
  avait au repos, retirée au retour d'« Envoyer » ; son bord droit bougeait
  de 4,6 px (revue finale ; le changement pendant « Envoi… » existait déjà au
  lot 3) ;
- le bouton garde sa taille visible (38,5 px de haut, celle des autres
  boutons) et se clique sur 44 px de haut : un `::after` vide étend sa zone
  de 4 px au-dessus et au-dessous ;
- quand l'envoi échoue, l'adresse de repli du message est un lien : il prend
  la couleur du message d'erreur et reste souligné (`.form-status a`). Sans
  règle, il prenait le bleu du navigateur, à 1,91:1 sur la carte (revue
  finale ; le défaut existait déjà au lot 3).

## 8. Vérification

### 8.1 Tests automatiques

Commande : `node --test "tests/**/*.test.mjs"` (Node 22 ou plus récent, comme
le dit le README ; la suite tourne sous Node 22.16 ; aucune dépendance ;
les fichiers de test se nomment `*.test.mjs`). La même commande figure dans le
README. Les tests HTML portent sur les trois pages `index.html`,
`mesprojets.html` et `contact.html`, plus `404.html` là où c'est précisé.

- **HTML** :
  - aucun `.reveal` parmi les descendants des conteneurs du premier écran ;
  - champs `message`, `subject` et `_gotcha` présents ;
  - texte du lien LinkedIn égal à son `href` une fois retirés le schéma,
    `www.` et la barre finale ;
  - chaque `href` et `src` local pointe vers un fichier existant, et chaque
    fragment interne (`mesprojets.html#sniper`) vers un `id` existant ;
  - les fichiers de `data-video` et `data-poster` existent ;
  - `canonical` (forme courte) et `data-page` sur les trois pages ; script de
    Dédale inclus sur les trois pages ;
  - `404.html` n'utilise aucune ressource locale, et n'a ni canonical ni Dédale ;
  - chaque entrée `<dd>` des fiches fait 140 caractères au plus ;
  - images de vignette de 150 Ko au plus, vidéos de 2 Mo au plus.
- **CSS** :
  - contraste de `--text`, `--muted`, `--dim` et `--accent` d'au moins 4,5:1
    (sans arrondi) sur `--bg` et `--surface` ;
  - aucune taille de texte sous 11 px, en analysant `font-size` et le raccourci
    `font`, hors sélecteurs qui visent `.icon` ;
  - la règle masquante est `.js .reveal`, sans règle `.reveal` masquante seule.
- **Dédale** (`machine.js`, avec stockages factices injectés) :
  - transitions du diagramme 6.4, dont toutes les sorties ;
  - table du marqueur ;
  - reprise au rechargement, reprise ou abandon selon la page, visite lancée
    hors accueil, étape sautée quand la cible est inutilisable ;
  - stockage qui lève une exception en lecture et en écriture ;
  - validation du scénario : chaque cible de visite et de question existe dans
    la page HTML visée, chaque action a un type connu ;
  - budget : les quatre fichiers de Dédale concaténés font 12 Ko au plus en gzip
    niveau 9 (`zlib.gzipSync`).
- **Dédale et motion design dans Edge sans interface** (lot 4 ; tests sautés
  si Edge est absent) : l'interface, la visite et ses déplacements sur des
  pages factices servies avec les vrais fichiers de Dédale
  (`tests/helpers/dedale-banc.mjs`), puis le site lui-même (visite complète,
  repos sans texte recouvert, formulaire, transition, aperçu). Un seul Edge
  ouvert à la fois d'un fichier de test à l'autre. Le formulaire n'est jamais
  réellement envoyé : la requête vers Formspree est arrêtée avant le réseau.
  Un fichier lance Edge avec ses barres de défilement (`launch({ barres: true })`),
  pour voir ce que la barre change à la largeur utile.

### 8.2 Vérifications dans le navigateur

Avec `tools/serve.mjs`, à 375, 768, 1024 et 1440 px de large :

- pas de défilement horizontal
  (`document.documentElement.scrollWidth <= document.documentElement.clientWidth`),
  aucune erreur console ;
- menu mobile pleine largeur ; navigation sans JS, sans défilement horizontal
  à 375 px ;
- lightbox au clavier (critères 3.7) ;
- au repos, Dédale ne recouvre aucun texte (vérifié sur tous les nœuds texte
  de la page, écran par écran ; seules les étiquettes de la galaxie,
  `#labels`, sont laissées de côté parce qu'elles tournent avec elle : le
  relevé technique du bandeau, `#hud-l` et `#hud-r`, compte) ;
- visite complète de Dédale au clavier et à la souris, sur les trois pages ;
  rechargement en pleine visite ; Précédent pendant une visite (Dédale visible,
  visite reprise ou arrêtée selon 6.5) ; « Voir la démo » puis Échap (la vidéo
  se ferme, la visite continue, le focus revient à « Suivant ») ; touche →
  dans le formulaire de l'étape 7 (le curseur bouge, la visite n'avance pas) ;
- masquage de Dédale, rechargement, retour de Dédale par la languette.

### 8.3 Validation par Rayan avant mise en ligne

Aucun lot n'est poussé sur `main` avant que Rayan ait vu son rendu réel :

- captures de chaque page touchée par le lot, servie par `tools/serve.mjs` et
  capturée par `tools/capture.mjs --serie`, en format téléphone (375 px) et
  ordinateur (1440 px), page entière ; la page est capturée écran par écran,
  à la taille de la fenêtre, comme le visiteur la voit en défilant (une image
  d'un seul tenant, rendue hors fenêtre, ne peint le fond fixe du site que
  sur le premier écran) ; 768 et 1024 px en plus quand la mise en page change
  à ces largeurs ;
- en regard, les mêmes captures de l'état « avant » : le site en ligne,
  c'est-à-dire `main` avant le lot, pris avec la même version de l'outil
  (pour le lot 1 : `e3ffcd4` servi en local, captures refaites le 09/10 quand
  l'outil est passé à l'écran par écran à toutes les largeurs) ;
- les animations (Dédale, transitions) sont montrées en courtes séquences
  d'images, ou Rayan les essaie lui-même sur le serveur local ;
- le push n'a lieu qu'après son accord explicite, lot par lot.

### 8.4 Après déploiement

- PageSpeed Insights (gratuit) sur l'accueil en mobile. Objectifs :
  performance 90 au moins, accessibilité 95 au moins.
- Par `curl`, sur Netlify et sur GitHub Pages (après la fin du workflow
  « pages build and deployment ») : `/proto/accueil.html`, `/README.md`,
  `/_config.yml`, `/package.json`, `/package-lock.json`,
  `/docs/superpowers/specs/2026-10-07-refonte-portfolio-design.md`
  et un fichier de `tests/` répondent 404 ; `/index.html` et
  `/assets/css/base.css` répondent 200. Sur Netlify, les anciens chemins du CV
  répondent 301 vers le nouveau.

## 9. Hors périmètre

Chatbot IA, son, Sniper jouable dans le navigateur, galaxie pilotée par le
scroll, remplacement du HUD de la galaxie, carte « Ce que je cherche » à côté
du Parcours, transition au retour Projets → Accueil, réécriture de l'historique
git d'AITHAN (tâche à part, avec l'accord de Rayan, car elle exige un
force-push), réglages du dépôt GitHub (description, site, sujets : à faire par
Rayan), désactivation de GitHub Pages (à faire par Rayan s'il le souhaite).

## 10. Points ouverts

| Point | Qui | Bloque |
|---|---|---|
| Validation visuelle de chaque lot (8.3), puis mise en ligne (push sur `main`) | accord de Rayan | chaque livraison |
| Secrets publiés dans les dépôts publics Tout-Night-Version-Docker- (`backend/.env.docker`) et Battle-Of-Roles (`.env`, `admin123`) : clés à changer si elles servent ailleurs, fichiers à retirer | Rayan | rien (le portfolio n'y touche pas) |
| Branche distante `origin/refonte-2026-10` (ancien historique, avec le trailer) : la mettre à jour demande un force-push | accord de Rayan | rien |
| Barre du haut translucide : quand une vignette claire défile dessous, les liens du menu descendent jusqu'à 2,68:1 (mesuré le 01/12, déjà vrai avant le lot 3). Piste : barre presque opaque (environ .92) une fois la page défilée | choix visuel de Rayan | rien |
| Titre « FEMED » de la vignette de l'accueil à 4,04:1 au survol (5,02:1 au repos), antérieur au lot 3 | choix visuel de Rayan | rien |
| Sous 375 px de large (320 et 360 px), l'étiquette et le nœud de LINE sortent du cadre de la galaxie pendant une partie du tour | à reprendre | rien |
| CV en PDF : daté d'avant l'alternance, alors que la page Contact dit « PDF, à jour » | Rayan (5.7 : le PDF est à lui) | rien |

Réglés : clip d'AITHAN (24/11), boucle Sniper (25/11), téléchargement de
`three.module.min.js` r169 (lot 1), disponibilité affichée (5.7, 26/11),
voix d'AITHAN (« à IA locale », 26/11 ; la fiche validée, qui ne cite
qu'Ollama et Whisper, reste juste), étape 4 de Dédale (6.7, 26/11).

Points tranchés le 07/10 (nom du guide, FEMED, part de Rayan dans Tout Night,
accroche, captures) : voir la section 2.
