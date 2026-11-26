# Lot 2 : projets, plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** livrer le lot 2 de la spec `docs/superpowers/specs/2026-10-07-refonte-portfolio-design.md` (section 4, décisions du 09/10 en section 2) : AITHAN entre à l'accueil à la place du site vitrine, Tout Night entre seulement sur la page Projets, les cinq fiches passent au format Contexte / Mon rôle / Résultat avec les textes validés par Rayan, les vignettes deviennent des WebP 16:10 de 150 Ko au plus, et vignettes et nœuds de galaxie sont reliés par identifiant.

**Architecture :** site statique sans build. Le contenu reste dans `index.html` et `mesprojets.html` ; un seul outil nouveau, `tools/vignette.mjs`, qui recadre et encode les vignettes en WebP avec le canevas d'Edge sans interface (Node n'a pas d'encodeur WebP) en réutilisant le lancement d'Edge de `tools/capture.mjs`. La cohérence (badge Démo, ligne de comptage, identifiants, tailles des médias) est garantie par des tests qui lisent les pages, pas par du JavaScript au chargement.

**Tech Stack :** HTML, CSS, JavaScript (modules ES), Three.js r169 ; Node 22 (`node:test`, `node:vm`) ; Edge sans interface piloté par le protocole DevTools ; navigateur intégré pour les vérifications.

## Global Constraints

- 100 % gratuit ; site statique sans étape de build ; aucune dépendance d'exécution nouvelle ; outils en Node seul, sans paquet npm (le `package.json` du dépôt n'a ni dépendance ni script de build).
- Rien ne bloque la lecture : le premier écran (`.page-head` et la première `.project-section` sur Projets, `.hero` sur l'accueil) n'a aucun `.reveal`. La fiche Sniper reste la première fiche.
- Accessibilité : clavier, contraste AA d'au moins 4,5:1 sans arrondi, aucun texte nouveau sous 11 px, `prefers-reduced-motion` respecté.
- Tests : `node --test "tests/**/*.test.mjs"` (ou `npm test`), sortie sans aucun avertissement. Node 22.16 sur ce poste.
- Les helpers de test existants s'imposent : `tests/helpers/html.mjs`, `css.mjs`, `cascade.mjs` (il refuse `:has`, `:is`, `:where` et tout bloc `@` autre que `@media` en largeur ou `prefers-reduced-motion` : n'en écrire aucun dans les feuilles), `webp.mjs`, `mp4.mjs`.
- Politique de tests : préférer les tests qui exécutent le code (pages analysées par `parseHTML`, module de l'accueil exécuté dans `node:vm`) aux expressions régulières sur le source ; chaque test vu rouge avant d'être vert ; témoins pour les règles clés.
- Textes : français, vouvoiement envers le visiteur, aucun tiret cadratin (« — ») dans tout texte réécrit (fiches, `alt`, `data-title`, `aria-label`, balises meta). Les textes des fiches sont ceux validés par Rayan, mot pour mot (tâche 4).
- Médias : vignettes en 16:10, WebP, 150 Ko au plus, sans texte coupé ; capture Sniper d'au moins 1280 px de large ; vidéos mp4 de 2 Mo au plus.
- Git : commits sur `refonte-2026-10`, messages en français, aucun trailer `Co-Authored-By`, jamais de push, **jamais de réécriture d'historique** (pas de `rebase`, `commit --amend` sur un commit existant, `filter-branch` ni `filter-repo`).
- Ne jamais toucher `C:\Users\shark\My-fantastic-Portfolio` ; ne rien écrire dans `C:\Users\shark\Tout-Night-`, `C:\Users\shark\Sniper-Game-reprise` ni aucun autre dépôt (lecture seule) ; ne rien télécharger (lire des pages publiques est permis).
- Processus : tout processus lancé (Edge, serveur, Django, Vite) a un port aléatoire ou dédié, un profil ou dossier temporaire propre, et il est arrêté avant de rendre la main.

## Préalables d'exécution

1. La session travaille dans `C:\Users\shark\My-fantastic-Portfolio-refonte`. `preview_start` avec un nom lit la `launch.json` de l'ancienne copie : pour le navigateur intégré, lancer `node tools/serve.mjs` en arrière-plan puis `preview_start { url: "http://127.0.0.1:4173/" }`.
2. Garder la machine éveillée pendant l'exécution : la veille fige les agents.
3. Sources déjà préparées (ignorées par git) : `.superpowers/sdd/lot2-sources/aithan-1088x680.png` (vignette de repli AITHAN, déjà recadrée sur la sphère, 1088×680, aucun texte) et `femed-accueil-1920x1200.png` (accueil FEMED, non retenu : photo de personnes).
4. Pièges connus : panneau du navigateur masqué = `requestAnimationFrame` à 0 image par seconde ; `scroll-behavior: smooth` (utiliser `behavior: 'instant'`) ; Git Bash réécrit les arguments qui commencent par `/` (préfixer `MSYS_NO_PATHCONV=1`).

## Structure des fichiers

| Fichier | Rôle | Tâche |
|---|---|---|
| `tools/capture.mjs` | exporte `launch()` (déjà là, non exporté) | 1 |
| `tools/vignette.mjs`, `tests/vignette.test.mjs` | recadrage 16:10 et encodage WebP | 1 |
| `assets/img/aithan.webp`, `toutnight.webp`, `femed.webp`, `battle-of-roles.webp`, `tests/projects-media.test.mjs` | vignettes | 2 |
| `mesprojets.html`, `assets/css/projets.css`, `tests/projects-page.test.mjs` ; retrait du site vitrine dans `index.html`, `proto/accueil.html`, `tests/anchors.test.mjs` | page Projets : cinq fiches, site vitrine retiré partout | 3 |
| `index.html`, `assets/js/scene.js`, `tests/projects-home.test.mjs`, `tests/anchors.test.mjs` | accueil : AITHAN, vignettes et galaxie par identifiant | 4 |

L'ordre compte : la page Projets (tâche 3) crée `#aithan` et `#toutnight` avant que l'accueil (tâche 4) n'y renvoie, sinon le test des liens tombe entre les deux.
| `tests/projects-coherence.test.mjs` | badge Démo, comptage, vidéos | 5 |
| `assets/img/sniper.webp` | vignette Sniper (tournage de la bande-annonce, plans refilmés le 25/11 ; spec 4.4) | 6 |

---

### Task 1 : outil de vignettes

**Files :**
- Modify : `tools/capture.mjs:93` (`async function launch()` devient `export async function launch()`)
- Create : `tools/vignette.mjs`, `tests/vignette.test.mjs`

**Interfaces :**
- Consumes : `launch()` de `tools/capture.mjs`, qui rend `{ page, close() }` (page CDP avec `send(method, params)`).
- Produces : `node tools/vignette.mjs <source> <cible.webp> [--rect x,y,l,h] [--largeur 1280]` ; exports `RATIO`, `MAX_OCTETS`, `rect16x10(largeur, hauteur, rect?)`, `tailleSortie(l, max?)`, `parseRect(texte)`.

- [ ] **Step 1 : écrire le test**

`tests/vignette.test.mjs` :

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { rect16x10, tailleSortie, parseRect, MAX_OCTETS } from '../tools/vignette.mjs';
import { webpSize } from './helpers/webp.mjs';

const EDGE = process.env.EDGE ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const ROOT = fileURLToPath(new URL('..', import.meta.url));

test('rectangle 16:10 centré : le plus grand possible dans l\'image', () => {
    assert.deepEqual(rect16x10(1920, 1080), { x: 96, y: 0, l: 1728, h: 1080 });
    assert.deepEqual(rect16x10(1088, 680), { x: 0, y: 0, l: 1088, h: 680 });
    const r = rect16x10(1900, 941);
    assert.equal(r.l, 1505);
    assert.ok(Math.abs(r.l / r.h - 1.6) <= 0.01);
    assert.ok(r.x + r.l <= 1900 && r.y + r.h <= 941);
});

test('rectangle imposé : vérifié dans l\'image et en 16:10', () => {
    assert.deepEqual(rect16x10(1440, 900, { x: 80, y: 50, l: 1280, h: 800 }), { x: 80, y: 50, l: 1280, h: 800 });
    assert.throws(() => rect16x10(1440, 900, { x: 200, y: 0, l: 1280, h: 800 }), /hors de l'image/);
    assert.throws(() => rect16x10(1440, 900, { x: 0, y: 0, l: 1000, h: 800 }), /pas en 16:10/);
});

test('taille de sortie : jamais agrandie, 16:10 exact, plafonnée', () => {
    assert.deepEqual(tailleSortie(1728), { largeur: 1280, hauteur: 800 });
    assert.deepEqual(tailleSortie(1088), { largeur: 1088, hauteur: 680 });
    assert.deepEqual(tailleSortie(1086), { largeur: 1080, hauteur: 675 });
    assert.deepEqual(tailleSortie(2000, 960), { largeur: 960, hauteur: 600 });
});

test('--rect lu en entiers positifs, sinon erreur claire', () => {
    assert.deepEqual(parseRect('406,78,1088,680'), { x: 406, y: 78, l: 1088, h: 680 });
    assert.throws(() => parseRect('406,78,1088'), /x,y,l,h/);
    assert.throws(() => parseRect('a,0,10,10'), /x,y,l,h/);
});

test('encodage réel par Edge : WebP 16:10 de 150 Ko au plus', { skip: !existsSync(EDGE) && 'Edge absent' }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'vignette-'));
    try {
        const out = join(dir, 'banniere.webp');
        const r = spawnSync(process.execPath, ['tools/vignette.mjs', 'assets/img/og-banner.png', out], { cwd: ROOT, encoding: 'utf8', timeout: 60000 });
        assert.equal(r.status, 0, r.stderr);
        const buf = readFileSync(out);
        assert.deepEqual(webpSize(buf), { width: 1008, height: 630 });
        assert.ok(buf.length <= MAX_OCTETS, `${buf.length} octets`);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
```

- [ ] **Step 2 : lancer, constater l'échec**

Run : `node --test tests/vignette.test.mjs`
Expected : FAIL, `Cannot find module '../tools/vignette.mjs'`.

- [ ] **Step 3 : exporter `launch` et écrire `tools/vignette.mjs`**

Dans `tools/capture.mjs`, `async function launch() {` devient `export async function launch() {` (rien d'autre ; le fichier ne lance rien quand il est importé).

`tools/vignette.mjs` :

```js
// Vignettes des projets : recadre une image en 16:10, la réduit sans jamais
// l'agrandir, et l'encode en WebP de 150 Ko au plus avec le canevas d'Edge
// sans interface (Node n'a pas d'encodeur WebP, Windows non plus).
//
//   node tools/vignette.mjs <source> <cible.webp> [--rect x,y,l,h] [--largeur 1280]
import { readFileSync, writeFileSync } from 'node:fs';
import { extname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch } from './capture.mjs';

export const RATIO = 16 / 10;
export const MAX_OCTETS = 150 * 1024;
const TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
const QUALITES = [0.9, 0.84, 0.78, 0.72, 0.66, 0.6, 0.55, 0.5];

/** Le rectangle imposé (vérifié), ou le plus grand rectangle 16:10 centré. */
export function rect16x10(largeur, hauteur, rect = null) {
    if (rect) {
        const { x, y, l, h } = rect;
        if (x + l > largeur || y + h > hauteur) throw new Error(`rectangle ${x},${y},${l},${h} hors de l'image ${largeur}x${hauteur}`);
        if (Math.abs(l / h - RATIO) > 0.01) throw new Error(`rectangle ${l}x${h} pas en 16:10`);
        return { x, y, l, h };
    }
    const l = Math.min(largeur, Math.floor(hauteur * RATIO));
    const h = Math.min(hauteur, Math.round(l / RATIO));
    return { x: Math.floor((largeur - l) / 2), y: Math.floor((hauteur - h) / 2), l, h };
}

/** Largeur multiple de 8 (hauteur entière en 16:10), plafonnée, jamais agrandie. */
export function tailleSortie(l, max = 1280) {
    const largeur = Math.floor(Math.min(l, max) / 8) * 8;
    return { largeur, hauteur: largeur * 5 / 8 };
}

export function parseRect(texte) {
    const v = String(texte).split(',');
    const n = v.map(Number);
    if (v.length !== 4 || n.some(k => !Number.isInteger(k) || k < 0)) throw new Error(`--rect attendu : x,y,l,h en entiers positifs, reçu « ${texte} »`);
    const [x, y, l, h] = n;
    return { x, y, l, h };
}

// Exécuté dans la page : réduit window.__src et encode en WebP, en
// baissant la qualité jusqu'à passer sous le plafond.
const ENCODE = `async (r, out, max, qualites) => {
    const canvas = new OffscreenCanvas(out.largeur, out.hauteur);
    const g = canvas.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(window.__src, r.x, r.y, r.l, r.h, 0, 0, out.largeur, out.hauteur);
    for (const quality of qualites) {
        const blob = await canvas.convertToBlob({ type: 'image/webp', quality });
        if (blob.size > max) continue;
        const octets = new Uint8Array(await blob.arrayBuffer());
        let s = '';
        for (let i = 0; i < octets.length; i += 0x8000) s += String.fromCharCode(...octets.subarray(i, i + 0x8000));
        return { b64: btoa(s), quality, octets: blob.size };
    }
    return { erreur: 'plus de 150 Ko même en qualité 0,5' };
}`;

async function main([source, cible, ...opts]) {
    if (!source || !cible?.toLowerCase().endsWith('.webp')) {
        throw new Error('usage : node tools/vignette.mjs <source> <cible.webp> [--rect x,y,l,h] [--largeur 1280]');
    }
    const opt = nom => { const i = opts.indexOf(nom); return i < 0 ? null : opts[i + 1]; };
    const type = TYPES[extname(source).toLowerCase()];
    if (!type) throw new Error(`format non pris en charge : ${extname(source)}`);
    const b64 = readFileSync(source).toString('base64');
    const edge = await launch();
    try {
        const evaluer = async expression => {
            const { result, exceptionDetails } = await edge.page.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
            if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
            return result.value;
        };
        const [w, h] = await evaluer(`(async () => {
            const octets = Uint8Array.from(atob('${b64}'), c => c.charCodeAt(0));
            window.__src = await createImageBitmap(new Blob([octets], { type: '${type}' }));
            return [__src.width, __src.height];
        })()`);
        const r = rect16x10(w, h, opt('--rect') ? parseRect(opt('--rect')) : null);
        const out = tailleSortie(r.l, Number(opt('--largeur') ?? 1280));
        const res = await evaluer(`(${ENCODE})(${JSON.stringify(r)}, ${JSON.stringify(out)}, ${MAX_OCTETS}, ${JSON.stringify(QUALITES)})`);
        if (res.erreur) throw new Error(res.erreur);
        writeFileSync(cible, Buffer.from(res.b64, 'base64'));
        console.log(`${cible} : ${out.largeur}x${out.hauteur}, ${res.octets} octets, qualité ${res.quality}, source ${w}x${h}, rectangle ${r.x},${r.y},${r.l},${r.h}`);
    } finally {
        await edge.close();
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
```

- [ ] **Step 4 : lancer, constater le vert, casser exprès**

Run : `node --test tests/vignette.test.mjs` → PASS, 5 tests. Puis la suite complète, verte et sans avertissement (`tests/capture.test.mjs` doit rester vert après l'export).
Casser exprès : dans `tailleSortie`, retirer `/ 8) * 8` : le test de taille tombe. Rétablir. Vérifier qu'aucun `msedge` à profil `capture-` ne reste.

- [ ] **Step 5 : commit**

```bash
git add tools/capture.mjs tools/vignette.mjs tests/vignette.test.mjs
git commit -m "Outil de vignettes : recadrage 16:10 et WebP de 150 Ko au plus par Edge"
```

---

### Task 2 : vignettes AITHAN, Battle of Roles, FEMED et Tout Night

**Files :**
- Create : `assets/img/aithan.webp`, `assets/img/toutnight.webp`, `tests/projects-media.test.mjs`
- Modify (remplacés) : `assets/img/femed.webp`, `assets/img/battle-of-roles.webp`

**Interfaces :**
- Consumes : `tools/vignette.mjs`, `tools/capture.mjs`.
- Produces : quatre images que les tâches 3 et 4 référencent par ces chemins exacts.

- [ ] **Step 1 : écrire le test**

`tests/projects-media.test.mjs` :

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ROOT } from './helpers/html.mjs';
import { webpSize } from './helpers/webp.mjs';

// Vignettes (spec 4.4) : WebP, 16:10, 150 Ko au plus. La tâche 6 ajoute Sniper.
export const VIGNETTES = {
    aithan: 'assets/img/aithan.webp',
    femed: 'assets/img/femed.webp',
    battle: 'assets/img/battle-of-roles.webp',
    toutnight: 'assets/img/toutnight.webp'
};

export function problemesVignette(buf) {
    const p = [];
    let t;
    try { t = webpSize(buf); } catch (e) { return [e.message]; }
    if (Math.abs(t.width / t.height - 1.6) > 0.01) p.push(`${t.width}x${t.height} n'est pas en 16:10`);
    if (buf.length > 150 * 1024) p.push(`${buf.length} octets (> 150 Ko)`);
    if (t.width < 640) p.push(`${t.width} px de large, trop petit`);
    return p;
}

test('témoin : une image 2:1 ou trop lourde est refusée', () => {
    const faux = Buffer.alloc(30);
    faux.write('RIFF', 0); faux.write('WEBP', 8); faux.write('VP8X', 12);
    faux.writeUIntLE(1899, 24, 3); faux.writeUIntLE(940, 27, 3);
    assert.match(problemesVignette(faux).join(), /16:10/);
    assert.match(problemesVignette(readFileSync(new URL('assets/img/site-vitrine.webp', ROOT))).join(), /16:10|150 Ko/);
});

for (const [id, chemin] of Object.entries(VIGNETTES)) {
    test(`vignette ${id} : WebP 16:10 de 150 Ko au plus`, () => {
        assert.deepEqual(problemesVignette(readFileSync(new URL(chemin, ROOT))), []);
    });
}
```

(Le témoin lit `site-vitrine.webp`, qui existe encore ; la tâche 3 le supprime et remplace cette ligne du témoin par un tampon fabriqué de 160 Ko, voir tâche 3, step 6.)

- [ ] **Step 2 : lancer, constater l'échec**

Run : `node --test tests/projects-media.test.mjs`
Expected : FAIL sur `aithan` et `toutnight` (fichiers absents), `femed` et `battle` (pas en 16:10). Le témoin passe.

- [ ] **Step 3 : AITHAN (repli, sans texte)**

```bash
node tools/vignette.mjs .superpowers/sdd/lot2-sources/aithan-1088x680.png assets/img/aithan.webp
```

Expected : `1088x680`, moins de 150 Ko. Ouvrir l'image (`Read`) : la sphère seule, aucun texte, aucun panneau.

- [ ] **Step 4 : Battle of Roles (recadrage de l'image actuelle)**

```bash
node tools/vignette.mjs assets/img/battle-of-roles.webp assets/img/battle-of-roles.webp
```

(La source est lue en entier avant l'écriture.) Ouvrir le résultat : le titre « Battle of Roles » et les trois cartes doivent rester entiers. Si le recadrage centré coupe le titre, recommencer depuis la version d'origine (`git show HEAD:assets/img/battle-of-roles.webp > .superpowers/sdd/lot2-sources/battle-origine.webp`) avec un `--rect` 16:10 explicite qui garde le titre (l'image d'origine fait 1900×941 ; hauteur 941 → largeur 1505).

- [ ] **Step 5 : FEMED (la carte D3 des membres, sans visage)**

Capturer l'accueil du site en ligne écran par écran à 1440 px :

```bash
node tools/capture.mjs https://disparitions-euromed.org/ .superpowers/sdd/lot2-sources/femed.png 1440
```

Ouvrir les écrans produits (`femed-1.png`, `femed-2.png`…, la sortie de l'outil les liste) et choisir celui où la carte des associations membres apparaît en entier. Recadrer en 16:10 autour de la carte, sans photo de personne et sans texte coupé (exemple, à ajuster aux coordonnées réelles de l'écran choisi) :

```bash
node tools/vignette.mjs .superpowers/sdd/lot2-sources/femed-2.png assets/img/femed.webp --rect 80,50,1280,800
```

Ouvrir le résultat et le décrire dans le rapport (carte visible, points des membres, aucun visage, aucun mot coupé).

- [ ] **Step 6 : Tout Night (version publiée, lancée sur ce poste sans rien télécharger)**

Règles : ne rien écrire dans `C:\Users\shark\Tout-Night-` (ni fichier, ni base, ni `git`) ; travailler sur une copie extraite du dernier commit ; n'utiliser que les comptes de test de `populate_data.py` si une connexion est nécessaire (aucune ne l'est pour `/events`).

1. Copie du dernier commit et des fichiers locaux nécessaires :

```bash
TN=C:/Users/shark/Tout-Night-
W="$(cygpath -m "$TEMP")/toutnight-capture"
rm -rf "$W" && mkdir -p "$W" && git -C "$TN" archive HEAD | tar -x -C "$W"
cp "$TN/backend/db.sqlite3" "$W/backend/db.sqlite3"
cp "$TN/backend/.env" "$W/backend/.env" 2>/dev/null || true
cp "$TN/frontend/.env" "$W/frontend/.env" 2>/dev/null || true
cmd //c mklink /J "$(cygpath -w "$W/frontend/node_modules")" "$(cygpath -w "$TN/frontend/node_modules")"
```

2. Dans la copie seulement, ajouter `http://localhost:5174` et `http://127.0.0.1:5174` aux origines CORS de `backend/config/settings.py` (variable `CORS_ALLOWED_ORIGINS`), pour que le front tourne sur 5174 (le port 5173 peut être pris par une autre session).
3. Si les événements de `/events` affichent des dates passées, les décaler dans la base copiée uniquement : lire les noms du modèle et du champ de date dans `populate_data.py`, puis `"$TN/backend/venv/Scripts/python.exe" manage.py shell -c "<mise à jour : date + N jours pour tous les événements>"` lancé depuis `$W/backend`.
4. Lancer l'API puis le front, en arrière-plan, et noter leurs PID :

```bash
cd "$W/backend" && PYTHONUTF8=1 PYTHONDONTWRITEBYTECODE=1 "$TN/backend/venv/Scripts/python.exe" -B manage.py runserver 127.0.0.1:8000 --noreload
cd "$W/frontend" && ./node_modules/.bin/vite --port 5174 --strictPort --host 127.0.0.1
```

5. Capturer la liste publique des événements au format ordinateur, puis encoder :

```bash
node tools/capture.mjs http://127.0.0.1:5174/events .superpowers/sdd/lot2-sources/toutnight.png 1440
node tools/vignette.mjs .superpowers/sdd/lot2-sources/toutnight-1.png assets/img/toutnight.webp
```

Ouvrir le résultat : titre de la page et cartes d'événements lisibles, aucune donnée personnelle, aucune faute visible (« L'Application qui ne dors jamais » est sur l'accueil `/`, pas sur `/events`).
6. Arrêter Django et Vite (par leur PID, avec leurs enfants), **retirer la jonction avant toute suppression** (`cmd //c rmdir "$(cygpath -w "$W/frontend/node_modules")"`, sinon la suppression suivrait la jonction dans le vrai dépôt), puis supprimer `$W` (la base copiée contient des adresses et des hachages de mots de passe). Vérifier que `C:\Users\shark\Tout-Night-\frontend\node_modules` existe toujours et que `git -C C:/Users/shark/Tout-Night- status` est identique à avant.

- [ ] **Step 7 : lancer, constater le vert**

Run : `node --test "tests/**/*.test.mjs"`
Expected : PASS sur tout, sans avertissement.

- [ ] **Step 8 : commit**

```bash
git add assets/img/aithan.webp assets/img/toutnight.webp assets/img/femed.webp assets/img/battle-of-roles.webp tests/projects-media.test.mjs
git commit -m "Vignettes en WebP 16:10 : AITHAN, Tout Night, carte FEMED, Battle of Roles"
```

---

### Task 3 : page Projets, cinq fiches Contexte / Mon rôle / Résultat, site vitrine retiré partout

**Files :**
- Modify : `mesprojets.html` (head l. 14-18, `.page-head` l. 42-50, fiches l. 55-181), `assets/css/projets.css` (règles `.desc` remplacées), `index.html` (vignette et nœud du site vitrine retirés, rien d'autre), `proto/accueil.html` (vignette et nœud du site vitrine), `tests/anchors.test.mjs:232`, `tests/projects-media.test.mjs` (témoin)
- Delete : `assets/img/site-vitrine.webp`
- Create : `tests/projects-page.test.mjs`

**Interfaces :**
- Consumes : `aithan.webp`, `femed.webp`, `battle-of-roles.webp`, `toutnight.webp` (tâche 2).
- Produces : `article.project-section#{sniper,aithan,femed,battle,toutnight}` avec `dl.project-facts` ; `.page-head .page-intro`. La tâche 4 relie l'accueil à ces identifiants.

- [ ] **Step 1 : écrire le test**

`tests/projects-page.test.mjs` :

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, byClass, byTag, byId, all, text, norm, parseHTML, fileExists, readText } from './helpers/html.mjs';
import { loadCSS, rulesFor } from './helpers/css.mjs';

export const FICHES = ['sniper', 'aithan', 'femed', 'battle', 'toutnight'];
const LIBELLES = ['Contexte', 'Mon rôle', 'Résultat'];
const INTRO = 'Projets conçus et menés seul, avec un développement assisté par IA (Claude Code).';

// Textes validés par Rayan le 09/10, mot pour mot.
const TEXTES = {
    sniper: ['Projet personnel : un jeu de tir 3D qui tourne dans le navigateur, écrit en Three.js sans moteur de jeu.',
             'Conception, histoire et code : rendu 3D, PNJ qui fuient, son synthétisé, briefings animés, mode 1v1 et relais WebSocket Node.js.',
             "Une campagne de 6 missions et un 1v1 en bêta : 54 invités placés à l'identique chez les deux joueurs grâce à une graine partagée."],
    aithan: ["Fork de Mark-XLIX (FatihMakes, CC BY-NC 4.0), un assistant vocal qui pense via l'API Gemini Live. Je voulais le faire tourner en local.",
             "J'ai remplacé le cerveau cloud par une pile vocale locale (Ollama, Whisper), puis ajouté mémoire, RAG, interface Cosmos et 279 tests.",
             'Cerveau, transcription et mémoire tournent sur ma machine, sans quota. Au micro, il appelle ses outils et répond sur mes documents.'],
    femed: ['Stage de mars à mai 2026 à la FEMED, fédération de 29 associations dans 13 pays, dont le site reposait sur un page builder.',
            'Refonte complète : thème WordPress sur mesure écrit en PHP, sans page builder. Carte D3 des membres, aperçus PDF.js, anti-spam.',
            'Le thème est en ligne depuis le printemps 2026 et tourne toujours, après le passage de WordPress 6.9 à 7.1.'],
    battle: ["Jeu de cartes à deux, façon pierre-feuille-ciseaux : Mage, Chevalier et Loup se battent en cycle, le Bouffon l'inverse pour une manche.",
             'Back-end Flask, base MySQL via SQLAlchemy (comptes, parties, manches), appariement automatique des joueurs et mode invité.',
             'Jouable en local dans deux navigateurs : premier à 3 manches gagnées, état relu toutes les 2 s, historique, classement et espace admin.'],
    toutnight: ["Une plateforme d'événements : on cherche un concert ou une conférence, on réserve ses billets et on discute dans le chat de l'événement.",
                'API Django avec authentification JWT, serveur Node.js et Socket.IO pour le chat, front React, puis une version Docker.',
                'Le serveur Node.js vérifie le jeton JWT émis par Django. Une version Docker Compose réunit MySQL, Gunicorn, Node.js et Nginx.']
};

const page = () => loadPage('mesprojets.html');
const entrees = fiche => {
    const dl = byClass(fiche, 'project-facts')[0];
    if (!dl) return null;
    return { dt: byTag(dl, 'dt').map(n => norm(text(n))), dd: byTag(dl, 'dd').map(n => norm(text(n))) };
};
export function problemesFiche(fiche) {
    const p = [];
    const e = entrees(fiche);
    if (!e) return ['pas de dl.project-facts'];
    if (JSON.stringify(e.dt) !== JSON.stringify(LIBELLES)) p.push(`libellés ${e.dt.join(' / ')}`);
    for (const d of e.dd) if ([...d].length > 140 || !d) p.push(`entrée de ${[...d].length} caractères`);
    if (!byClass(fiche, 'project-kicker').length || !byTag(fiche, 'h2').length) p.push('sur-titre ou titre absent');
    return p;
}

test('témoin : une fiche à pavé ou trop longue est refusée', () => {
    assert.deepEqual(problemesFiche(parseHTML('<article><p class="project-kicker">A</p><h2>B</h2><p class="desc">…</p></article>')), ['pas de dl.project-facts']);
    const long = 'x'.repeat(141);
    const doc = parseHTML(`<article><p class="project-kicker">A</p><h2>B</h2><dl class="project-facts"><dt>Contexte</dt><dd>${long}</dd><dt>Mon rôle</dt><dd>a</dd><dt>Résultat</dt><dd>b</dd></dl></article>`);
    assert.match(problemesFiche(doc).join(), /141 caractères/);
});

test('cinq fiches dans l\'ordre, Sniper en tête sans reveal', () => {
    const fiches = byClass(page(), 'project-section');
    assert.deepEqual(fiches.map(f => f.attrs.id), FICHES);
    assert.ok(!(fiches[0].attrs.class ?? '').includes('reveal'));
});

for (const id of FICHES) {
    test(`fiche ${id} : format et textes validés`, () => {
        const fiche = byId(page(), id);
        assert.deepEqual(problemesFiche(fiche), []);
        assert.deepEqual(entrees(fiche).dd, TEXTES[id]);
        assert.ok(byClass(fiche, 'pills')[0] && byTag(byClass(fiche, 'pills')[0], 'span').length >= 5, 'pastilles');
        assert.ok(all(fiche, n => n.tag === 'a' && /^https:/.test(n.attrs.href ?? '')).length >= 1, 'lien externe');
    });
}

test('Tout Night : lien vers la version Docker', () => {
    const liens = byTag(byId(page(), 'toutnight'), 'a').map(a => a.attrs.href);
    assert.ok(liens.includes('https://github.com/Rayan-Madi/Tout-Night-'));
    assert.ok(liens.includes('https://github.com/Rayan-Madi/Tout-Night-Version-Docker-'));
});

test('phrase sur l\'IA sous le titre, dans le premier écran', () => {
    const intro = byClass(byClass(page(), 'page-head')[0], 'page-intro');
    assert.equal(norm(text(intro[0] ?? { tag: '#text', text: '' })), INTRO);
});

test('aucun tiret cadratin dans les fiches ni les balises meta', () => {
    const doc = page();
    const morceaux = [
        ...byClass(doc, 'project-section').map(text),
        ...all(doc, n => n.attrs['data-title'] || n.attrs.alt || n.attrs['aria-label']).map(n => `${n.attrs['data-title'] ?? ''} ${n.attrs.alt ?? ''} ${n.attrs['aria-label'] ?? ''}`),
        ...byTag(doc, 'meta').map(m => m.attrs.content ?? '')
    ];
    assert.deepEqual(morceaux.filter(s => s.includes('—')), []);
});

// Taille en px d'une règle, lue dans font-size ou dans le raccourci font
// (« 600 11px/1.9 … » : la graisse 600 n'est pas une taille).
const taillePx = decls => Number((decls['font-size'] ?? decls.font ?? '').match(/(\d+(?:\.\d+)?)px/)?.[1] ?? NaN);

test('témoin : la graisse du raccourci font n\'est pas prise pour une taille', () => {
    assert.equal(taillePx({ font: '600 9.5px/1 var(--mono)' }), 9.5);
    assert.ok(!(taillePx({ font: '600 9.5px/1 var(--mono)' }) >= 11));
});

test('CSS : libellés à 11 px au moins, entrées sans retrait', () => {
    const r = loadCSS('assets/css/projets.css');
    const dt = rulesFor(r, '.project-facts dt', { media: null })[0];
    assert.ok(dt, 'règle .project-facts dt absente');
    assert.ok(taillePx(dt.decls) >= 11, `libellé à ${taillePx(dt.decls)} px`);
    assert.equal(rulesFor(r, '.project-facts dd', { media: null })[0]?.decls.margin, '0');
});

test('plus aucune trace du site vitrine', () => {
    assert.equal(fileExists('assets/img/site-vitrine.webp'), false);
    for (const f of ['index.html', 'mesprojets.html', 'proto/accueil.html']) assert.doesNotMatch(readText(f), /vitrine/i, f);
});
```

- [ ] **Step 2 : lancer, constater l'échec**

Run : `node --test tests/projects-page.test.mjs` → FAIL partout sauf les deux témoins.

- [ ] **Step 3 : en-tête et méta de la page**

Dans `mesprojets.html` :
- `meta name="description"` : `Les projets de Rayan Madi : un jeu de tir 3D en Three.js avec mode multijoueur, un assistant vocal IA local, le site d'une ONG présente dans 13 pays, un jeu de cartes en ligne et une plateforme d'événements en temps réel.`
- `og:title` : `Projets | Rayan Madi` ; `og:description` : `Jeu 3D Three.js, assistant vocal IA local, site d'ONG en production, jeu de cartes multijoueur, plateforme d'événements.`
- Dans `.page-head-inner`, entre le `h1` et la ligne de comptage :

```html
                    <p class="page-intro">Projets conçus et menés seul, avec un développement assisté par IA (Claude Code).</p>
```

- Ligne de comptage : `5 PROJETS · 2 DÉMOS VIDÉO · 1 EN PRODUCTION`.

- [ ] **Step 4 : les cinq fiches**

Remplacer les quatre `article` actuels (l. 55-181, commentaires compris) par :

```html
            <!-- ═══ Sniper ════════════════════════════════ -->
            <article class="project-section" id="sniper">
                <div class="project-media">
                    <button type="button" class="play-demo"
                            data-video="assets/video/sniper.mp4"
                            data-poster="assets/img/sniper-poster.webp"
                            data-title="Sniper, gameplay"
                            aria-label="Voir la démo vidéo de Sniper">
                        <svg class="icon" aria-hidden="true"><use href="assets/img/icons.svg#i-play"></use></svg>
                        DÉMO VIDÉO
                    </button>
                    <img src="assets/img/sniper.jpg" alt="Sniper, jeu de tir 3D en Three.js" loading="lazy">
                </div>
                <div class="project-body">
                    <p class="project-kicker">JEU 3D · CAMPAGNE ET MULTIJOUEUR 1V1</p>
                    <h2>Sniper</h2>
                    <dl class="project-facts">
                        <dt>Contexte</dt>
                        <dd>Projet personnel : un jeu de tir 3D qui tourne dans le navigateur, écrit en Three.js sans moteur de jeu.</dd>
                        <dt>Mon rôle</dt>
                        <dd>Conception, histoire et code : rendu 3D, PNJ qui fuient, son synthétisé, briefings animés, mode 1v1 et relais WebSocket Node.js.</dd>
                        <dt>Résultat</dt>
                        <dd>Une campagne de 6 missions et un 1v1 en bêta : 54 invités placés à l'identique chez les deux joueurs grâce à une graine partagée.</dd>
                    </dl>
                    <div class="pills">
                        <span>Three.js</span><span>WebGL</span><span>JavaScript</span>
                        <span>Web Audio API</span><span>Node.js</span><span>WebSocket</span><span>Vite</span>
                    </div>
                    <div class="project-links">
                        <a href="https://github.com/Rayan-Madi/Sniper-Game" target="_blank" rel="noopener">
                            <svg class="icon" aria-hidden="true"><use href="assets/img/icons.svg#i-github"></use></svg>
                            VOIR SUR GITHUB
                        </a>
                    </div>
                </div>
            </article>

            <!-- ═══ AITHAN ════════════════════════════════ -->
            <article class="project-section reveal" id="aithan">
                <div class="project-media">
                    <img src="assets/img/aithan.webp" alt="AITHAN, interface de l'assistant vocal" loading="lazy">
                </div>
                <div class="project-body">
                    <p class="project-kicker">ASSISTANT VOCAL · FORK DE MARK-XLIX</p>
                    <h2>AITHAN</h2>
                    <dl class="project-facts">
                        <dt>Contexte</dt>
                        <dd>Fork de Mark-XLIX (FatihMakes, CC BY-NC 4.0), un assistant vocal qui pense via l'API Gemini Live. Je voulais le faire tourner en local.</dd>
                        <dt>Mon rôle</dt>
                        <dd>J'ai remplacé le cerveau cloud par une pile vocale locale (Ollama, Whisper), puis ajouté mémoire, RAG, interface Cosmos et 279 tests.</dd>
                        <dt>Résultat</dt>
                        <dd>Cerveau, transcription et mémoire tournent sur ma machine, sans quota. Au micro, il appelle ses outils et répond sur mes documents.</dd>
                    </dl>
                    <div class="pills">
                        <span>Python</span><span>Ollama</span><span>faster-whisper</span>
                        <span>PyQt6</span><span>RAG</span><span>pytest</span>
                    </div>
                    <div class="project-links">
                        <a href="https://github.com/Rayan-Madi/AITHAN" target="_blank" rel="noopener">
                            <svg class="icon" aria-hidden="true"><use href="assets/img/icons.svg#i-github"></use></svg>
                            VOIR SUR GITHUB
                        </a>
                    </div>
                </div>
            </article>

            <!-- ═══ FEMED ═════════════════════════════════ -->
            <article class="project-section reveal" id="femed">
                <div class="project-media">
                    <span class="badge-live">
                        <svg class="icon" aria-hidden="true"><use href="assets/img/icons.svg#i-live"></use></svg>
                        EN LIGNE
                    </span>
                    <img src="assets/img/femed.webp" alt="FEMED, carte des associations membres" loading="lazy">
                </div>
                <div class="project-body">
                    <p class="project-kicker">STAGE · ONG INTERNATIONALE · EN PRODUCTION</p>
                    <h2>FEMED</h2>
                    <dl class="project-facts">
                        <dt>Contexte</dt>
                        <dd>Stage de mars à mai 2026 à la FEMED, fédération de 29 associations dans 13 pays, dont le site reposait sur un page builder.</dd>
                        <dt>Mon rôle</dt>
                        <dd>Refonte complète : thème WordPress sur mesure écrit en PHP, sans page builder. Carte D3 des membres, aperçus PDF.js, anti-spam.</dd>
                        <dt>Résultat</dt>
                        <dd>Le thème est en ligne depuis le printemps 2026 et tourne toujours, après le passage de WordPress 6.9 à 7.1.</dd>
                    </dl>
                    <div class="pills">
                        <span>PHP</span><span>WordPress</span><span>JavaScript</span>
                        <span>PDF.js</span><span>D3.js</span><span>GTranslate</span>
                    </div>
                    <div class="project-links">
                        <a href="https://disparitions-euromed.org/" target="_blank" rel="noopener">
                            <svg class="icon" aria-hidden="true"><use href="assets/img/icons.svg#i-external"></use></svg>
                            VOIR LE SITE EN LIGNE
                        </a>
                    </div>
                </div>
            </article>

            <!-- ═══ Battle of Roles ═══════════════════════ -->
            <article class="project-section reveal" id="battle">
                <div class="project-media">
                    <button type="button" class="play-demo"
                            data-video="assets/video/battle-of-roles.mp4"
                            data-poster="assets/img/battle-poster.webp"
                            data-title="Battle of Roles, partie en ligne"
                            aria-label="Voir la démo vidéo de Battle of Roles">
                        <svg class="icon" aria-hidden="true"><use href="assets/img/icons.svg#i-play"></use></svg>
                        DÉMO VIDÉO
                    </button>
                    <img src="assets/img/battle-of-roles.webp" alt="Battle of Roles, jeu de cartes multijoueur" loading="lazy">
                </div>
                <div class="project-body">
                    <p class="project-kicker">JEU MULTIJOUEUR · BASE DE DONNÉES</p>
                    <h2>Battle of Roles</h2>
                    <dl class="project-facts">
                        <dt>Contexte</dt>
                        <dd>Jeu de cartes à deux, façon pierre-feuille-ciseaux : Mage, Chevalier et Loup se battent en cycle, le Bouffon l'inverse pour une manche.</dd>
                        <dt>Mon rôle</dt>
                        <dd>Back-end Flask, base MySQL via SQLAlchemy (comptes, parties, manches), appariement automatique des joueurs et mode invité.</dd>
                        <dt>Résultat</dt>
                        <dd>Jouable en local dans deux navigateurs : premier à 3 manches gagnées, état relu toutes les 2 s, historique, classement et espace admin.</dd>
                    </dl>
                    <div class="pills">
                        <span>Python</span><span>Flask</span><span>SQLAlchemy</span>
                        <span>MySQL</span><span>Flask-Login</span><span>JavaScript</span>
                    </div>
                    <div class="project-links">
                        <a href="https://github.com/Rayan-Madi/Battle-Of-Roles" target="_blank" rel="noopener">
                            <svg class="icon" aria-hidden="true"><use href="assets/img/icons.svg#i-github"></use></svg>
                            VOIR SUR GITHUB
                        </a>
                    </div>
                </div>
            </article>

            <!-- ═══ Tout Night ════════════════════════════ -->
            <article class="project-section reveal" id="toutnight">
                <div class="project-media">
                    <img src="assets/img/toutnight.webp" alt="Tout Night, liste des événements" loading="lazy">
                </div>
                <div class="project-body">
                    <p class="project-kicker">PLATEFORME TEMPS RÉEL · PROJET SOLO</p>
                    <h2>Tout Night</h2>
                    <dl class="project-facts">
                        <dt>Contexte</dt>
                        <dd>Une plateforme d'événements : on cherche un concert ou une conférence, on réserve ses billets et on discute dans le chat de l'événement.</dd>
                        <dt>Mon rôle</dt>
                        <dd>API Django avec authentification JWT, serveur Node.js et Socket.IO pour le chat, front React, puis une version Docker.</dd>
                        <dt>Résultat</dt>
                        <dd>Le serveur Node.js vérifie le jeton JWT émis par Django. Une version Docker Compose réunit MySQL, Gunicorn, Node.js et Nginx.</dd>
                    </dl>
                    <div class="pills">
                        <span>Django</span><span>React</span><span>Node.js</span><span>Socket.IO</span>
                        <span>JWT</span><span>MySQL</span><span>Docker</span>
                    </div>
                    <div class="project-links">
                        <a href="https://github.com/Rayan-Madi/Tout-Night-" target="_blank" rel="noopener">
                            <svg class="icon" aria-hidden="true"><use href="assets/img/icons.svg#i-github"></use></svg>
                            VOIR SUR GITHUB
                        </a>
                        <a href="https://github.com/Rayan-Madi/Tout-Night-Version-Docker-" target="_blank" rel="noopener">
                            <svg class="icon" aria-hidden="true"><use href="assets/img/icons.svg#i-github"></use></svg>
                            VERSION DOCKER
                        </a>
                    </div>
                </div>
            </article>
```

- [ ] **Step 5 : CSS**

Dans `assets/css/projets.css`, remplacer les règles `.project-body .desc` et `.project-body .desc strong` (vérifier d'abord avec `grep -rn "desc" *.html assets/css` que la classe ne sert nulle part ailleurs) par :

```css
/* Fiche lisible en diagonale : trois entrées courtes, libellé à gauche */
.project-facts {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
    gap: 8px 16px;
    margin: 0 0 16px;
}
.project-facts dt {
    font: 600 11px/1.9 var(--mono);
    letter-spacing: .1em;
    text-transform: uppercase;
    color: var(--muted);
}
.project-facts dd {
    margin: 0;
    font-size: 13.5px;
    line-height: 1.65;
    color: #a8b2c0;
}

.page-head .page-intro {
    margin: 0 0 10px;
    max-width: 60ch;
    font-size: 13.5px;
    line-height: 1.6;
    color: #a8b2c0;
}
```

et, dans le bloc `@media (max-width: 820px)` existant :

```css
    .project-facts { grid-template-columns: 1fr; gap: 2px; }
    .project-facts dd { margin-bottom: 10px; }
```

- [ ] **Step 6 : site vitrine retiré partout**

```bash
git rm assets/img/site-vitrine.webp
```

- `index.html` : retirer seulement la vignette du site vitrine (le `<a class="project-card …" href="mesprojets.html#vitrine">` entier) et l'entrée `SITE VITRINE` du tableau `nodes`. Le reste de l'accueil change à la tâche 4.
- `proto/accueil.html` : retirer la vignette dont l'image est `../assets/img/site-vitrine.webp` et l'entrée `SITE VITRINE` des données de nœuds.
- `tests/anchors.test.mjs:232` : la liste attendue des cibles `.reveal` devient `['femed', 'battle']` (la tâche 4 y ajoutera `aithan` en tête).
- Témoin de `tests/projects-media.test.mjs` : remplacer la ligne qui lit `site-vitrine.webp` par un tampon WebP fabriqué de 160 Ko :

```js
    const lourd = Buffer.alloc(160 * 1024);
    lourd.write('RIFF', 0); lourd.write('WEBP', 8); lourd.write('VP8X', 12);
    lourd.writeUIntLE(1279, 24, 3); lourd.writeUIntLE(799, 27, 3);
    assert.match(problemesVignette(lourd).join(), /150 Ko/);
```

- [ ] **Step 7 : lancer, constater le vert, casser exprès**

Run : `node --test "tests/**/*.test.mjs"` → PASS sur tout, sans avertissement (les tests du lot 1 sur le premier écran, les ancres et la lightbox doivent rester verts).
Casser exprès : ajouter un mot à une entrée de FEMED : « fiche femed » tombe. Rétablir.

- [ ] **Step 8 : vérification dans le navigateur**

Page Projets à 1440, 1024, 768 et 375 px : cinq fiches alternées à gauche et à droite au-dessus de 820 px (AITHAN et Battle image à droite), une colonne en dessous ; les libellés Contexte / Mon rôle / Résultat alignés sur ordinateur et au-dessus du texte sur téléphone ; phrase sur l'IA sous le titre ; les deux démos vidéo s'ouvrent ; lien « VERSION DOCKER » présent ; pas de défilement horizontal, aucune erreur console. `#aithan` et `#toutnight` s'arrêtent sous la barre.

- [ ] **Step 9 : commit**

```bash
git add mesprojets.html assets/css/projets.css index.html proto/accueil.html tests/projects-page.test.mjs tests/anchors.test.mjs tests/projects-media.test.mjs
git commit -m "Page Projets : cinq fiches Contexte, Mon rôle, Résultat, phrase sur l'IA ; site vitrine retiré"
```

---

### Task 4 : accueil, AITHAN, vignettes et galaxie reliées par identifiant

**Files :**
- Modify : `index.html` (grille des vignettes, nœuds et survol), `assets/js/scene.js:22` (JSDoc) et `:166` (`aria-label`), `tests/anchors.test.mjs:232`
- Create : `tests/projects-home.test.mjs`

**Interfaces :**
- Consumes : `aithan.webp`, `femed.webp`, `battle-of-roles.webp` (tâche 2) ; fiches `#sniper`, `#aithan`, `#femed`, `#battle` de `mesprojets.html` (tâche 3) ; le site vitrine est déjà retiré (tâche 3).
- Produces : identifiants `sniper`, `aithan`, `femed`, `battle` sur `.project-card[data-project]` et `nodes[].id`, réutilisés au lot 4 (Dédale, transitions).

- [ ] **Step 1 : écrire le test**

`tests/projects-home.test.mjs` :

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { loadPage, byClass, byTag, text, readText, idsIn } from './helpers/html.mjs';

export const ACCUEIL = ['sniper', 'aithan', 'femed', 'battle'];
const COULEURS = { sniper: '#35d6e8', aithan: '#9a58eb', femed: '#f5436f', battle: '#35d6e8' };
const SCENE_IMPORT = /import \{ initScene \} from '\.\/assets\/js\/scene\.js';/;

const moduleAccueil = () => byTag(loadPage('index.html'), 'script').filter(s => s.attrs.type === 'module').map(text).join('\n');

// Exécute le module de l'accueil avec une scène et des vignettes factices.
function executerAccueil(objs, cartes, src = moduleAccueil()) {
    const corps = src.replace(SCENE_IMPORT, '');
    if (corps === src) throw new Error('import de initScene introuvable');
    const appels = [];
    runInNewContext(`'use strict';\n${corps}`, {
        initScene: o => { appels.push(o); return objs ? { objs } : null; },
        document: { getElementById: id => ({ id }), querySelectorAll: () => cartes }
    });
    return appels;
}

function carte(id) {
    const ecouteurs = {};
    return { dataset: { project: id }, addEventListener: (ev, fn) => { (ecouteurs[ev] ??= []).push(fn); }, declencher: ev => (ecouteurs[ev] ?? []).forEach(f => f()) };
}

test('vignettes : quatre projets dans l\'ordre, data-project et lien vers la fiche', () => {
    const cartes = byClass(loadPage('index.html'), 'project-card');
    assert.deepEqual(cartes.map(c => c.attrs['data-project']), ACCUEIL);
    assert.deepEqual(cartes.map(c => c.attrs.href), ACCUEIL.map(id => `mesprojets.html#${id}`));
});

test('nœuds de galaxie : mêmes identifiants, liens vers les fiches, couleur par catégorie', () => {
    const [appel] = executerAccueil(null, []);
    assert.deepEqual(appel.nodes.map(n => n.id), ACCUEIL);
    const fiches = idsIn(readText('mesprojets.html'));
    for (const n of appel.nodes) {
        assert.equal(n.url, `mesprojets.html#${n.id}`);
        assert.ok(fiches.has(n.id), `fiche #${n.id} absente`);
        assert.equal(n.color, COULEURS[n.id], n.id);
        assert.doesNotMatch(`${n.name} ${n.stack}`, /—/);
    }
});

test('survol d\'une vignette : allume le nœud de même identifiant, quel que soit l\'ordre', () => {
    const objs = [...ACCUEIL].reverse().map(id => ({ d: { id }, hot: false }));
    const cartes = ACCUEIL.map(carte);
    executerAccueil(objs, cartes);
    const etat = () => Object.fromEntries(objs.map(o => [o.d.id, o.hot]));
    cartes[1].declencher('mouseenter');
    assert.deepEqual(etat(), { battle: false, femed: false, aithan: true, sniper: false });
    cartes[1].declencher('mouseleave');
    cartes[3].declencher('focus');
    assert.deepEqual(etat(), { battle: true, femed: false, aithan: false, sniper: false });
});

test('témoin : un lien par position allumerait le mauvais nœud', () => {
    const parIndex = moduleAccueil().replace(/galaxy\.objs\.find\([^;]+;/, 'galaxy.objs[[...document.querySelectorAll()].indexOf(card)];');
    const objs = [...ACCUEIL].reverse().map(id => ({ d: { id }, hot: false }));
    const cartes = ACCUEIL.map(carte);
    executerAccueil(objs, cartes, parIndex);
    cartes[1].declencher('mouseenter');
    assert.equal(objs.find(o => o.d.id === 'aithan').hot, false);
});

test('étiquette d\'un nœud : sans tiret cadratin', () => {
    assert.doesNotMatch(readText('assets/js/scene.js'), /\$\{d\.name\} — \$\{d\.stack\}/);
});
```

- [ ] **Step 2 : lancer, constater l'échec**

Run : `node --test tests/projects-home.test.mjs`
Expected : FAIL sur l'ordre, les identifiants, le survol et l'étiquette. Le témoin peut échouer aussi tant que `galaxy.objs.find` n'existe pas (son motif ne s'applique pas) : c'est attendu, il passera avec le code de l'étape 4.

- [ ] **Step 3 : vignettes de l'accueil**

Dans `index.html`, remplacer tout le bloc `<div class="project-grid">…</div>` (l. 115-164) par :

```html
                <div class="project-grid">
                    <a class="project-card reveal" href="mesprojets.html#sniper" data-project="sniper">
                        <div class="project-cover">
                            <span class="badge">
                                <svg class="icon" aria-hidden="true"><use href="assets/img/icons.svg#i-play"></use></svg>
                                DÉMO
                            </span>
                            <img src="assets/img/sniper.jpg" alt="Sniper, jeu de tir 3D en Three.js" loading="lazy">
                            <div class="project-title">
                                <h3>Sniper</h3>
                                <p>THREE.JS · WEBGL</p>
                            </div>
                        </div>
                    </a>
                    <a class="project-card reveal" href="mesprojets.html#aithan" data-project="aithan">
                        <div class="project-cover">
                            <img src="assets/img/aithan.webp" alt="AITHAN, interface de l'assistant vocal" loading="lazy">
                            <div class="project-title">
                                <h3>AITHAN</h3>
                                <p>PYTHON · OLLAMA</p>
                            </div>
                        </div>
                    </a>
                    <a class="project-card reveal" href="mesprojets.html#femed" data-project="femed">
                        <div class="project-cover">
                            <span class="badge live">
                                <svg class="icon" aria-hidden="true"><use href="assets/img/icons.svg#i-live"></use></svg>
                                EN LIGNE
                            </span>
                            <img src="assets/img/femed.webp" alt="FEMED, carte des associations membres" loading="lazy">
                            <div class="project-title">
                                <h3>FEMED</h3>
                                <p>PHP · WORDPRESS</p>
                            </div>
                        </div>
                    </a>
                    <a class="project-card reveal" href="mesprojets.html#battle" data-project="battle">
                        <div class="project-cover">
                            <span class="badge">
                                <svg class="icon" aria-hidden="true"><use href="assets/img/icons.svg#i-play"></use></svg>
                                DÉMO
                            </span>
                            <img src="assets/img/battle-of-roles.webp" alt="Battle of Roles, jeu de cartes multijoueur" loading="lazy">
                            <div class="project-title">
                                <h3>Battle of Roles</h3>
                                <p>PYTHON · FLASK</p>
                            </div>
                        </div>
                    </a>
                </div>
```

- [ ] **Step 4 : galaxie et survol par identifiant**

Dans `index.html`, remplacer le tableau `nodes` par :

```js
            nodes: [
                { id: 'sniper', name: 'SNIPER',          stack: 'Three.js, WebGL, multijoueur', url: 'mesprojets.html#sniper', color: '#35d6e8', x: -235, z: -25, h: 48, m: 46 },
                { id: 'aithan', name: 'AITHAN',          stack: 'Python, Ollama, IA locale',    url: 'mesprojets.html#aithan', color: '#9a58eb', x:  150, z:  95, h: 40, m: 40 },
                { id: 'femed',  name: 'FEMED',           stack: 'PHP, WordPress, en ligne',     url: 'mesprojets.html#femed',  color: '#f5436f', x:  -80, z:  85, h: 30, m: 40 },
                { id: 'battle', name: 'BATTLE OF ROLES', stack: 'Python, Flask, MySQL',         url: 'mesprojets.html#battle', color: '#35d6e8', x:   95, z: -50, h: 38, m: 34 }
            ]
```

et le bloc du survol par (la première ligne de commentaire reste identique : un témoin de `tests/scene.test.mjs` s'y ancre) :

```js
        // Survoler une vignette allume son nœud : la scène réagit au contenu réel
        // Le lien passe par l'identifiant (data-project = id du nœud), jamais par l'ordre.
        if (galaxy) {
            document.querySelectorAll('.project-card[data-project]').forEach(card => {
                const node = galaxy.objs.find(it => it.d.id === card.dataset.project);
                if (!node) return;
                ['mouseenter', 'focus'].forEach(ev => card.addEventListener(ev, () => node.hot = true));
                ['mouseleave', 'blur'].forEach(ev => card.addEventListener(ev, () => node.hot = false));
            });
        }
```

Dans `assets/js/scene.js`, JSDoc l. 22 : `nodes     projets : { id, name, stack, url, color, x, z, h, m, hidden }`, et l. 166 : `` a.setAttribute('aria-label', `${d.name}, ${d.stack}`); ``.

- [ ] **Step 5 : cibles d'ancres**

Dans `tests/anchors.test.mjs:232`, la liste attendue des cibles `.reveal` (dans l'ordre des liens de l'accueil) passe de `['femed', 'battle']` (fin de la tâche 3) à `['aithan', 'femed', 'battle']`.

- [ ] **Step 6 : lancer, constater le vert, casser exprès**

Run : `node --test "tests/**/*.test.mjs"` → PASS sur tout, sans avertissement.
Casser exprès : remettre `galaxy.objs[i]` dans le survol : « survol d'une vignette » doit tomber. Rétablir.

- [ ] **Step 7 : vérification dans le navigateur**

Accueil à 1440 et 375 px : quatre vignettes (Sniper, AITHAN, FEMED, Battle of Roles) sur une ligne à 1440 ; dans la galaxie, quatre étiquettes, nœud AITHAN violet ; `galaxy` n'est pas exposé, donc vérifier le survol par la couleur du nœud ou `document.querySelectorAll('.node-link').length === 4`. Aucune erreur console, pas de défilement horizontal.

- [ ] **Step 8 : commit**

```bash
git add index.html assets/js/scene.js tests/projects-home.test.mjs tests/anchors.test.mjs
git commit -m "Accueil : AITHAN entre, vignettes et nœuds reliés par identifiant"
```

---

### Task 5 : cohérence, badge Démo, ligne de comptage et vidéos

**Files :**
- Create : `tests/projects-coherence.test.mjs`

**Interfaces :**
- Consumes : pages des tâches 3 et 4.

- [ ] **Step 1 : écrire le test**

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { ROOT, loadPage, parseHTML, byClass, hasClass, all, text, norm } from './helpers/html.mjs';

const aUneDemo = fiche => all(fiche, n => hasClass(n, 'play-demo') && !!n.attrs['data-video']).length > 0;
const enLigne = fiche => byClass(fiche, 'badge-live').length > 0;

// Spec 4.4 : data-video de la fiche est la seule source de vérité.
export function ecartsBadges(accueil, projets) {
    const fiches = Object.fromEntries(byClass(projets, 'project-section').map(f => [f.attrs.id, f]));
    const ecarts = [];
    for (const carte of byClass(accueil, 'project-card')) {
        const id = carte.attrs['data-project'];
        const fiche = fiches[id];
        if (!fiche) { ecarts.push(`${id} : pas de fiche`); continue; }
        const badges = byClass(carte, 'badge');
        if (badges.some(b => !hasClass(b, 'live')) !== aUneDemo(fiche)) ecarts.push(`${id} : badge DÉMO ≠ data-video`);
        if (badges.some(b => hasClass(b, 'live')) !== enLigne(fiche)) ecarts.push(`${id} : badge EN LIGNE ≠ fiche`);
    }
    return ecarts;
}

export function ligneAttendue(projets) {
    const fiches = byClass(projets, 'project-section');
    const d = fiches.filter(aUneDemo).length;
    return `${fiches.length} PROJETS · ${d} DÉMO${d > 1 ? 'S' : ''} VIDÉO · ${fiches.filter(enLigne).length} EN PRODUCTION`;
}

test('témoin : une vidéo ajoutée sans badge est détectée, la ligne suit les fiches', () => {
    const accueil = parseHTML('<a class="project-card" data-project="x"><div class="project-cover"></div></a>');
    const projets = parseHTML('<article class="project-section" id="x"><button class="play-demo" data-video="v.mp4"></button></article>');
    assert.deepEqual(ecartsBadges(accueil, projets), ['x : badge DÉMO ≠ data-video']);
    assert.equal(ligneAttendue(projets), '1 PROJETS · 1 DÉMO VIDÉO · 0 EN PRODUCTION');
});

test('badges des vignettes = démos et sites en ligne des fiches', () => {
    assert.deepEqual(ecartsBadges(loadPage('index.html'), loadPage('mesprojets.html')), []);
});

test('ligne de comptage calculée depuis les fiches', () => {
    const projets = loadPage('mesprojets.html');
    assert.equal(norm(text(byClass(projets, 'count')[0])), ligneAttendue(projets));
});

test('vidéos de démo : mp4 de 2 Mo au plus', () => {
    for (const b of all(loadPage('mesprojets.html'), n => hasClass(n, 'play-demo'))) {
        const v = b.attrs['data-video'];
        assert.match(v, /\.mp4$/);
        assert.ok(statSync(new URL(v, ROOT)).size <= 2 * 1024 * 1024, v);
    }
});
```

(Fichier `tests/projects-coherence.test.mjs`.)

- [ ] **Step 2 : lancer**

Run : `node --test tests/projects-coherence.test.mjs`
Expected : PASS si les tâches 3 et 4 sont justes ; sinon corriger la page, pas le test. Témoin : retirer le badge DÉMO de Battle dans `index.html`, constater l'échec, rétablir.

- [ ] **Step 3 : commit**

```bash
git add tests/projects-coherence.test.mjs
git commit -m "Tests : badge Démo et ligne de comptage tirés des fiches, vidéos de 2 Mo au plus"
```

---

### Task 6 : médias reçus le 24/11, démos AITHAN et Sniper, vignettes Sniper et AITHAN

Contexte (spec 4.4, décisions du 24/11 en section 2) : les médias sont déjà montés et vérifiés par le contrôleur, dans `.superpowers/sdd/lot2/medias/` (dossier ignoré par git). Cette tâche les met en place, les branche dans les pages et ajoute les tests. Ne refaire aucun montage.

| Fichier préparé | Ce que c'est |
|---|---|
| `aithan-demo.mp4` | Démo AITHAN, 27,0 s, 1280×720, H.264 + AAC mono (son gardé), 1 910 118 octets |
| `aithan-poster.webp` | Affiche de la démo AITHAN, 1280×720 |
| `aithan.webp` | Nouvelle vignette AITHAN, 1152×720 (16:10), tirée du même enregistrement |
| `sniper-demo.mp4` | Démo Sniper muette, 21,2 s, 1280×720, H.264 sans piste audio, 1 546 222 octets (plans refilmés le 25/11 sur le jeu du lot 3) |
| `sniper-poster.webp` | Affiche de la démo Sniper, 1280×720 |
| `sniper.webp` | Vignette Sniper, 1280×800 (16:10) |
| `aithan-demo.sh`, `sniper-demo.sh` | Scripts de montage (provenance, NE PAS committer : chemins locaux) |

**Files :**
- Create : `assets/video/aithan.mp4`, `assets/img/aithan-poster.webp`, `assets/img/sniper.webp`, `tests/projects-videos.test.mjs`
- Modify (fichiers remplacés) : `assets/video/sniper.mp4`, `assets/img/sniper-poster.webp`, `assets/img/aithan.webp`
- Modify : `tests/helpers/mp4.mjs` (deux exports), `index.html` (vignette Sniper, badge DÉMO sur AITHAN), `mesprojets.html` (image et titre de la démo Sniper, bouton de démo AITHAN, ligne de comptage), `proto/accueil.html` (`sniper.jpg` → `sniper.webp`), `tests/projects-media.test.mjs` (Sniper dans `VIGNETTES`), `tests/projects-page.test.mjs` (`COMPTAGE`, et tout ce qui fige l'ancienne image ou l'absence de démo AITHAN)
- Delete : `assets/img/sniper.jpg`

- [ ] **Step 1 : helpers MP4, test d'abord**

Ajouter à `tests/helpers/mp4.mjs` (même style, mêmes `boxes()` et `CONTAINERS` ; `mdia` doit rejoindre `CONTAINERS` pour descendre jusqu'à `hdlr`, ce qui ne change rien pour `mp4Size`, qui ne lit que `tkhd`) :

```js
// Types de pistes (« vide », « soun »…), lus dans la boîte hdlr de chaque piste.
export function mp4Pistes(buf) {
    const types = [];
    const walk = (start, end) => {
        for (const box of boxes(buf, start, end)) {
            if (box.type === 'hdlr') types.push(buf.toString('latin1', box.start + 8, box.start + 12));
            else if (CONTAINERS.has(box.type)) walk(box.start, box.end);
        }
    };
    walk(0, buf.length);
    return types;
}

// Durée en secondes, lue dans la boîte mvhd (versions 0 et 1).
export function mp4Duree(buf) {
    for (const box of boxes(buf, 0, buf.length)) {
        if (box.type !== 'moov') continue;
        for (const b of boxes(buf, box.start, box.end)) {
            if (b.type !== 'mvhd') continue;
            const v1 = buf[b.start] === 1;
            const echelle = buf.readUInt32BE(b.start + (v1 ? 20 : 12));
            const duree = v1 ? Number(buf.readBigUInt64BE(b.start + 24)) : buf.readUInt32BE(b.start + 16);
            return duree / echelle;
        }
    }
    throw new Error('aucune boîte mvhd dans ce MP4');
}
```

`tests/projects-videos.test.mjs` :

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ROOT, loadPage, all, hasClass } from './helpers/html.mjs';
import { mp4Size, mp4Pistes, mp4Duree } from './helpers/mp4.mjs';

// Spec 4.4 : démos en 720p, 20 à 40 s, sans son ; exception AITHAN (assistant
// vocal), dont la démo garde le son. Battle of Roles garde sa vidéo d'avant
// (14 s, 999×890), hors de ces règles par décision du lot 2.
const NOUVELLES = { 'assets/video/sniper.mp4': { son: false }, 'assets/video/aithan.mp4': { son: true } };
const lire = chemin => readFileSync(new URL(chemin, ROOT));

test('témoin : pistes et durée lues dans un vrai MP4 du dépôt', () => {
    const battle = lire('assets/video/battle-of-roles.mp4');
    assert.deepEqual(mp4Pistes(battle), ['vide']);
    assert.ok(mp4Duree(battle) > 13 && mp4Duree(battle) < 15);
});

for (const [chemin, { son }] of Object.entries(NOUVELLES)) {
    test(`${chemin} : 1280x720, 20 à 40 s, ${son ? 'avec' : 'sans'} son`, () => {
        const buf = lire(chemin);
        assert.deepEqual(mp4Size(buf), { width: 1280, height: 720 });
        const d = mp4Duree(buf);
        assert.ok(d >= 20 && d <= 40, `${d} s`);
        assert.deepEqual(mp4Pistes(buf).sort(), son ? ['soun', 'vide'] : ['vide']);
    });
}

test('fiches Sniper et AITHAN : bouton de démo branché sur ces vidéos et leurs affiches', () => {
    const boutons = Object.fromEntries(all(loadPage('mesprojets.html'), n => hasClass(n, 'play-demo'))
        .map(b => [b.attrs['data-video'], b.attrs]));
    assert.equal(boutons['assets/video/sniper.mp4']?.['data-poster'], 'assets/img/sniper-poster.webp');
    assert.equal(boutons['assets/video/aithan.mp4']?.['data-poster'], 'assets/img/aithan-poster.webp');
    assert.equal(boutons['assets/video/sniper.mp4']['data-title'], 'Sniper, plans filmés dans le moteur du jeu');
    assert.equal(boutons['assets/video/aithan.mp4']['data-title'], 'AITHAN, deux questions et ses réponses (avec le son)');
});
```

Run : `node --test tests/projects-videos.test.mjs` → FAIL (exports absents, puis fichiers et boutons absents). Le témoin doit passer dès que les helpers existent.

- [ ] **Step 2 : mettre les fichiers en place**

```bash
S=.superpowers/sdd/lot2/medias
cp "$S/aithan-demo.mp4" assets/video/aithan.mp4
cp "$S/sniper-demo.mp4" assets/video/sniper.mp4
cp "$S/aithan-poster.webp" assets/img/aithan-poster.webp
cp "$S/sniper-poster.webp" assets/img/sniper-poster.webp
cp "$S/aithan.webp" assets/img/aithan.webp
cp "$S/sniper.webp" assets/img/sniper.webp
git rm assets/img/sniper.jpg
```

- [ ] **Step 3 : pages**

- `index.html`, vignette Sniper : `src="assets/img/sniper.jpg"` devient `src="assets/img/sniper.webp"` (le `alt` ne change pas).
- `index.html`, vignette AITHAN : ajouter le badge, au même endroit et sous la même forme que celui de Sniper (premier enfant de `.project-cover`) :

```html
                            <span class="badge">
                                <svg class="icon" aria-hidden="true"><use href="assets/img/icons.svg#i-play"></use></svg>
                                DÉMO
                            </span>
```

- `mesprojets.html`, fiche Sniper : image `assets/img/sniper.webp` ; sur le bouton de démo, `data-title="Sniper, plans filmés dans le moteur du jeu"`.
- `mesprojets.html`, fiche AITHAN : dans `.project-media`, avant l'image, le bouton :

```html
                    <button type="button" class="play-demo"
                            data-video="assets/video/aithan.mp4"
                            data-poster="assets/img/aithan-poster.webp"
                            data-title="AITHAN, deux questions et ses réponses (avec le son)"
                            aria-label="Voir la démo vidéo d'AITHAN">
                        <svg class="icon" aria-hidden="true"><use href="assets/img/icons.svg#i-play"></use></svg>
                        DÉMO VIDÉO
                    </button>
```

- `mesprojets.html`, ligne de comptage : `5 PROJETS · 3 DÉMOS VIDÉO · 1 EN PRODUCTION`.
- `proto/accueil.html` : `../assets/img/sniper.jpg` devient `../assets/img/sniper.webp`.

- [ ] **Step 4 : tests existants**

- `tests/projects-media.test.mjs` : ajouter `sniper: 'assets/img/sniper.webp',` en tête de `VIGNETTES`, et ce test :

```js
test('vignette Sniper : capture d\'au moins 1280 px de large', () => {
    assert.ok(webpSize(readFileSync(new URL(VIGNETTES.sniper, ROOT))).width >= 1280);
});
```

- `tests/projects-page.test.mjs` : `COMPTAGE` devient `'5 PROJETS · 3 DÉMOS VIDÉO · 1 EN PRODUCTION'` ; adapter tout ce qui fige l'ancienne image de Sniper (`sniper.jpg`) ou l'absence de démo sur AITHAN, sans affaiblir ce que ces tests vérifient (même nombre d'assertions, mêmes témoins).
- Si `tests/projects-coherence.test.mjs` existe (tâche 5), il doit passer sans modification : le badge DÉMO d'AITHAN suit le nouveau `data-video`.

- [ ] **Step 5 : vert, casser exprès**

Run : `node --test "tests/**/*.test.mjs"` → PASS sur tout, sortie sans avertissement.
Casser exprès, puis rétablir : remettre l'ancienne `sniper.mp4` (`git show HEAD:assets/video/sniper.mp4 > assets/video/sniper.mp4`) : le test 1280x720 / 20-40 s tombe ; retirer le badge DÉMO d'AITHAN dans `index.html` : le test de cohérence (s'il existe) tombe ; remettre `2 DÉMOS` dans la ligne de comptage : le test de la page tombe.

- [ ] **Step 6 : vérification dans le navigateur (faite par le vérificateur)**

Accueil : vignettes Sniper (homme en costume sous un auvent, repère rouge de cible, de jour) et AITHAN (sphère, outil `recall_memory`) affichées, badge DÉMO sur les deux. Projets : la démo Sniper s'ouvre, muette, 21,2 s ; la démo AITHAN s'ouvre avec son affiche et a une piste audio (`video.duration` ≈ 27 s) ; la ligne indique 3 démos ; aucune erreur console.

- [ ] **Step 7 : commit**

```bash
git add assets/video/aithan.mp4 assets/video/sniper.mp4 assets/img/aithan-poster.webp assets/img/sniper-poster.webp assets/img/aithan.webp assets/img/sniper.webp index.html mesprojets.html proto/accueil.html tests/helpers/mp4.mjs tests/projects-videos.test.mjs tests/projects-media.test.mjs tests/projects-page.test.mjs
git commit -m "Démos AITHAN et Sniper, vignettes Sniper et AITHAN tirées des nouveaux médias"
```

(Le `git rm` du step 2 est déjà indexé.)

---

### Task 7 : vérification complète et validation par Rayan

- [ ] **Step 1 :** suite complète, verte, sans avertissement ; `git log` : aucun trailer, aucune réécriture (`git merge-base --is-ancestor <HEAD avant le lot 2> HEAD`).
- [ ] **Step 2 :** navigateur, accueil, Projets et Contact à 375, 768, 1024 et 1440 : pas de défilement horizontal, aucune erreur console ; parcours clavier des vignettes et des fiches ; lightbox des deux démos.
- [ ] **Step 3 :** revue finale de la branche depuis le début du lot 2, multi-angles, avec contre-vérification de chaque point avant correction (comme au lot 1).
- [ ] **Step 4 :** captures après : `node tools/capture.mjs --serie http://127.0.0.1:4173/ .captures/apres-lot2`, puis planches avant/après de l'accueil et de la page Projets en 375 et 1440 envoyées à Rayan, avec ce qui a changé.
- [ ] **Step 5 :** bilan et une seule question : mise en ligne des lots 1 et 2 (avance rapide sur `main`), ou changements.
