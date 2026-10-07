# Lot 1 : bugs et hygiène, plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** livrer le lot 1 de la spec `docs/superpowers/specs/2026-10-07-refonte-portfolio-design.md` (sections 3.1 à 3.8), testé, vérifié dans le navigateur aux quatre largeurs, puis montré à Rayan en avant/après avant toute mise en ligne.

**Architecture :** site statique sans build. Chaque correctif touche les pages HTML, une feuille CSS ou un script existant ; deux petits modules nouveaux seulement (`assets/js/drag.js` pour le glisser de la galaxie, testable sous Node, et `404.html`). L'outillage de développement vit dans `tools/` (serveur local, captures) et `tests/` (Node seul, sans paquet npm), tous deux exclus de la publication.

**Tech Stack :** HTML, CSS, JavaScript (modules ES), Three.js r169 ; Node 22 ou plus (`node:test`, `node:http`, `fetch`, `WebSocket` globaux) ; Edge sans interface piloté par le protocole DevTools pour les captures ; navigateur intégré (outils `mcp__Claude_Browser__*`) pour les vérifications interactives.

## Global Constraints

- 100 % gratuit : aucune API payante, aucun service tiers nouveau.
- Site statique sans étape de build ; aucune dépendance d'exécution nouvelle ; outils de développement en Node seul, sans paquet npm.
- Rien ne bloque la lecture : le premier écran (`.hero` sur l'accueil, `.page-head` et la première `.project-section` sur Projets, `.contact-inner` sur Contact) est visible au premier rendu, avec ou sans JavaScript.
- Accessibilité : clavier, contraste AA d'au moins 4,5:1 sans arrondi, `prefers-reduced-motion` respecté partout.
- URL officielles en forme courte : `https://madirayanportfolio.netlify.app/`, `/mesprojets`, `/contact`.
- Tests : `node --test "tests/**/*.test.mjs"`, fichiers nommés `*.test.mjs`. Ce poste a Node 22.16 (la spec dit Node 24) : tout le code doit tourner sur Node 22.
- Raccourcis clavier : `e.code`, jamais `e.key` (Rayan est en AZERTY).
- Textes : français, vouvoiement envers le visiteur, aucun tiret cadratin (« — ») dans les textes nouveaux ni dans le README.
- Git : commits sur `refonte-2026-10` seulement, messages en français comme l'historique, aucun trailer `Co-Authored-By`. Jamais de push sur `main` ni de mise en ligne sans l'accord explicite de Rayan ; jamais de force-push.
- Téléchargement : `three.module.min.js` r169 seulement après l'accord explicite de Rayan (tâche 13). Rien d'autre ne se télécharge.
- Ancienne copie `C:\Users\shark\My-fantastic-Portfolio` : ne rien y toucher (modifs non commitées et ancien spec conservés).
- Leçon « tests qui mentent » : chaque test doit être vu rouge avant d'être vert. Pour les comportements clés, un témoin rejoue la vérification sur le défaut et exige l'échec, et une étape « casser exprès » confirme que le test tombe.

## Préalables d'exécution

1. Basculer la session sur le worktree `C:\Users\shark\My-fantastic-Portfolio-refonte` (outil `mcp__ccd_directory__change_directory`), pour que `preview_start` lise la `.claude/launch.json` du worktree et pas celle de l'ancienne copie.
2. Pièges connus de ce dépôt (mémoire `project-portfolio-preview-capture`) :
   - panneau Browser masqué : `requestAnimationFrame` tourne à 0 image par seconde, les transitions CSS n'avancent pas, WebGL ne rend rien. Test décisif avant tout diagnostic d'animation : `let n=0; const b=()=>{n++;requestAnimationFrame(b)}; requestAnimationFrame(b); await new Promise(r=>setTimeout(r,1000)); n` (0 = environnement gelé) ;
   - `scroll-behavior: smooth` : utiliser `scrollTo({ top, behavior: 'instant' })` ;
   - cache tenace : le serveur envoie `no-store`, et en cas de doute passer de `localhost` à `127.0.0.1`.

## Structure des fichiers

| Fichier | Rôle | Tâche |
|---|---|---|
| `tests/helpers/html.mjs` | Analyse HTML minimale (arbre, requêtes, liens locaux) | 1 |
| `tests/helpers/css.mjs` | Analyse CSS minimale (règles, `@media`) | 1 |
| `tests/helpers.test.mjs` | Témoins des deux analyseurs | 1 |
| `tools/serve.mjs` | Serveur local : formes courtes, `_redirects`, 404, `?nojs`, `--lent` | 1 |
| `tests/serve.test.mjs` | Tests du serveur sur un site factice | 1 |
| `tests/links.test.mjs` | Tout lien local, fragment et import JS pointe vers quelque chose qui existe | 1 |
| `.claude/launch.json` (non versionné) | Configurations `preview_start` | 1 |
| `tools/capture.mjs` | Captures pleine page par Edge sans interface | 2 |
| `tests/first-screen.test.mjs` | 3.1 | 3 |
| `tests/nav.test.mjs` | 3.2 | 4 |
| `tests/contact.test.mjs` | 3.3 et 3.4 | 5 |
| `tests/narrow-layout.test.mjs` | 3.5 | 6 |
| `assets/js/drag.js`, `tests/drag.test.mjs`, `tests/scene.test.mjs` | 3.6 et mouvement réduit | 7 |
| `tests/lightbox.test.mjs` | 3.7 | 8 |
| `tests/head.test.mjs` | Polices, canonical, `og:url` | 9 |
| `tests/anchors.test.mjs` | `--header-h` et `scroll-padding-top` | 10 |
| `tests/helpers/webp.mjs`, `tests/avatar.test.mjs` | Avatar | 11 |
| `_redirects`, `_config.yml`, `404.html`, `tests/publish.test.mjs` | Publication | 12 |
| `assets/vendor/three.module.min.js` | Three.js minifié | 13 |
| `README.md`, `tests/readme.test.mjs` | README | 14 |

---

### Task 1 : outils de test et serveur local

**Files :**
- Create : `tests/helpers/html.mjs`, `tests/helpers/css.mjs`, `tests/helpers.test.mjs`, `tools/serve.mjs`, `tests/serve.test.mjs`, `tests/links.test.mjs`, `.claude/launch.json`
- Modify : `.gitignore`

**Interfaces :**
- Consumes : rien.
- Produces :
  - `tests/helpers/html.mjs` : `ROOT: URL`, `PAGES: string[]` (`['index.html', 'mesprojets.html', 'contact.html']`), `parseHTML(src: string): Node`, `descendants(node): Generator<Node>`, `all(node, pred): Node[]`, `hasClass(node, cls): boolean`, `byClass(node, cls): Node[]`, `byTag(node, tag): Node[]`, `byId(node, id): Node | null`, `text(node): string`, `norm(s): string`, `readText(rel): string`, `loadPage(rel): Node`, `fileExists(rel): boolean`, `localRefs(doc): {tag, attr, value}[]`, `brokenRefs(page, doc, exists?, idsOf?): string[]`, `idsInFile(rel): Set<string>`. Un `Node` vaut `{ tag, attrs, children, parent }` (`tag` en minuscules ; les nœuds texte ont `tag: '#text'` et `text`).
  - `tests/helpers/css.mjs` : `parseCSS(src): Rule[]`, `loadCSS(rel): Rule[]`, `rulesFor(rules, selector, { media }?): Rule[]` avec `Rule = { selectors: string[], decls: Record<string,string>, at: string[] }`. `media` absent : toutes les règles ; `media: null` : hors de tout bloc `@` ; chaîne : un bloc `@` qui la contient.
  - `tools/serve.mjs` : `createSiteServer({ root?, slow? }): http.Server`, `parseRedirects(text): {from, to, status, force}[]`, `matchRule(rules, pathname)`, `stripScripts(html): string`. En ligne de commande : `node tools/serve.mjs [--lent=<préfixe>]`, variables `PORT` (4173 par défaut) et `HOST` (`127.0.0.1` par défaut).

- [ ] **Step 1 : écrire les témoins des analyseurs**

`tests/helpers.test.mjs` :

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML, byClass, byTag, byId, text, norm, localRefs, brokenRefs } from './helpers/html.mjs';
import { parseCSS, rulesFor } from './helpers/css.mjs';

test('HTML : imbrication, éléments vides et contenu de script', () => {
    const doc = parseHTML(`<div class="a"><img src="x.png"><p class="b">un <em>deux</em></p>
        <script>const s = '<div class="faux">';</script></div><p class="c">trois</p>`);
    const [a] = byClass(doc, 'a');
    assert.equal(byClass(doc, 'b')[0].parent, a, 'le <p> est un enfant direct de .a, pas du <img>');
    assert.equal(byTag(doc, 'img')[0].children.length, 0, '<img> est un élément vide');
    assert.equal(byClass(a, 'c').length, 0, '.c est hors de .a');
    assert.equal(byClass(doc, 'faux').length, 0, 'le contenu de <script> n\'est pas du HTML');
    assert.equal(norm(text(byClass(doc, 'b')[0])), 'un deux');
    assert.equal(byTag(doc, 'img')[0].attrs.src, 'x.png');
});

test('HTML : attributs booléens, apostrophes et entités', () => {
    const doc = parseHTML(`<a id="l" href='a.pdf' download data-x="1&amp;2">x</a>`);
    const a = byId(doc, 'l');
    assert.equal(a.attrs.download, '');
    assert.equal(a.attrs.href, 'a.pdf');
    assert.equal(a.attrs['data-x'], '1&2');
});

test('liens locaux : externes ignorés, fichiers et fragments absents détectés', () => {
    const doc = parseHTML(`<a href="https://x.org">x</a><a href="mailto:a@b.c">m</a>
        <img src="data:image/png;base64,AA"><a href="absent.html">a</a>
        <a href="page.html#ici">ok</a><a href="page.html#ailleurs">ko</a>`);
    assert.deepEqual(localRefs(doc).map(r => r.value), ['absent.html', 'page.html#ici', 'page.html#ailleurs']);
    const exists = f => f === 'page.html';
    const idsOf = () => new Set(['ici']);
    assert.deepEqual(brokenRefs('index.html', doc, exists, idsOf), ['absent.html', 'page.html#ailleurs']);
});

test('CSS : règles, @media imbriqué, @import et @keyframes', () => {
    const rules = parseCSS(`@import url('x.css');
        :root { --a: 1px; }
        /* commentaire { } */
        .x, .y .z { opacity: 0; color: red }
        @keyframes k { 0% { opacity: 0 } }
        @media (max-width: 720px) { .x { font-size: 16px; } }`);
    assert.equal(rulesFor(rules, ':root')[0].decls['--a'], '1px');
    assert.equal(rulesFor(rules, '.y .z')[0].decls.opacity, '0');
    assert.deepEqual(rulesFor(rules, '.x', { media: null }).map(r => r.decls.opacity), ['0']);
    assert.equal(rulesFor(rules, '.x', { media: '(max-width: 720px)' })[0].decls['font-size'], '16px');
    assert.ok(rulesFor(rules, '0%')[0].at[0].startsWith('@keyframes'));
});
```

- [ ] **Step 2 : lancer, constater l'échec**

Run : `node --test "tests/**/*.test.mjs"`
Expected : FAIL, `Cannot find module` sur `./helpers/html.mjs`.

- [ ] **Step 3 : écrire `tests/helpers/html.mjs`**

```js
// Analyse HTML minimale pour les tests : suffisante pour les pages du
// site, pas un parseur conforme. Aucune dépendance.
import { existsSync, readFileSync } from 'node:fs';

export const ROOT = new URL('../../', import.meta.url);
export const PAGES = ['index.html', 'mesprojets.html', 'contact.html'];

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const RAW = new Set(['script', 'style']);
const TAG = /<!--[\s\S]*?-->|<![^>]*>|<\/([a-zA-Z][\w-]*)\s*>|<([a-zA-Z][\w-]*)((?:\s+[^\s"'>\/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?)*)\s*(\/?)>/g;
const ATTR = /([^\s"'>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
const EXTERNAL = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;

const decode = s => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

function parseAttrs(src) {
    const attrs = {};
    for (const m of src.matchAll(ATTR)) attrs[m[1].toLowerCase()] = decode(m[2] ?? m[3] ?? m[4] ?? '');
    return attrs;
}

export function parseHTML(src) {
    const root = { tag: '#root', attrs: {}, children: [], parent: null };
    const re = new RegExp(TAG.source, 'g');
    let cur = root, last = 0, m;
    while ((m = re.exec(src))) {
        if (m.index > last) cur.children.push({ tag: '#text', text: src.slice(last, m.index), parent: cur });
        last = re.lastIndex;
        if (m[1]) {
            const name = m[1].toLowerCase();
            let n = cur;
            while (n !== root && n.tag !== name) n = n.parent;
            if (n !== root) cur = n.parent;
            continue;
        }
        if (!m[2]) continue;
        const el = { tag: m[2].toLowerCase(), attrs: parseAttrs(m[3] || ''), children: [], parent: cur };
        cur.children.push(el);
        if (RAW.has(el.tag)) {
            const end = src.toLowerCase().indexOf(`</${el.tag}`, last);
            const stop = end === -1 ? src.length : end;
            el.children.push({ tag: '#text', text: src.slice(last, stop), parent: el });
            const close = src.indexOf('>', stop);
            last = re.lastIndex = close === -1 ? src.length : close + 1;
        } else if (!VOID.has(el.tag) && !m[4]) {
            cur = el;
        }
    }
    if (last < src.length) cur.children.push({ tag: '#text', text: src.slice(last), parent: cur });
    return root;
}

export function* descendants(node) {
    for (const c of node.children) {
        if (c.tag === '#text') continue;
        yield c;
        yield* descendants(c);
    }
}

export const all = (node, pred) => [...descendants(node)].filter(pred);
export const hasClass = (n, cls) => (n.attrs.class || '').split(/\s+/).includes(cls);
export const byClass = (node, cls) => all(node, n => hasClass(n, cls));
export const byTag = (node, tag) => all(node, n => n.tag === tag);
export const byId = (node, id) => all(node, n => n.attrs.id === id)[0] ?? null;
export const text = node => node.tag === '#text' ? node.text : node.children.map(text).join('');
export const norm = s => s.replace(/\s+/g, ' ').trim();

export const readText = rel => readFileSync(new URL(rel, ROOT), 'utf8');
export const loadPage = rel => parseHTML(readText(rel));
export const fileExists = rel => existsSync(new URL(rel.replace(/^\//, ''), ROOT));
export const idsInFile = rel => new Set([...readText(rel).matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));

/** Références locales d'une page : href, src, poster, data-video, data-poster. */
export function localRefs(doc) {
    const refs = [];
    for (const el of descendants(doc)) {
        for (const attr of ['href', 'src', 'poster', 'data-video', 'data-poster']) {
            const value = el.attrs[attr];
            if (!value || EXTERNAL.test(value)) continue;
            refs.push({ tag: el.tag, attr, value });
        }
    }
    return refs;
}

/** Références qui ne mènent à rien : fichier absent, ou fragment sans id correspondant. */
export function brokenRefs(page, doc, exists = fileExists, idsOf = idsInFile) {
    const broken = [];
    for (const { value } of localRefs(doc)) {
        const [path, frag] = value.split('#');
        const file = path === '' ? page : path.replace(/^\//, '');
        if (!exists(file)) { broken.push(value); continue; }
        if (frag && !idsOf(file).has(frag)) broken.push(value);
    }
    return broken;
}
```

- [ ] **Step 4 : écrire `tests/helpers/css.mjs`**

```js
// Analyse CSS minimale pour les tests : règles et blocs @ englobants.
import { readText } from './html.mjs';

function parseDecls(src) {
    const decls = {};
    for (const part of src.split(';')) {
        const i = part.indexOf(':');
        if (i > 0) decls[part.slice(0, i).trim().toLowerCase()] = part.slice(i + 1).trim().replace(/\s+/g, ' ');
    }
    return decls;
}

export function parseCSS(src) {
    const rules = [], stack = [];
    let buf = '';
    const inStyleRule = () => stack.length > 0 && !stack[stack.length - 1].startsWith('@');
    for (const ch of src.replace(/\/\*[\s\S]*?\*\//g, '')) {
        if (ch === '{') {
            stack.push(buf.trim().replace(/\s+/g, ' '));
            buf = '';
        } else if (ch === '}') {
            const prelude = stack.pop();
            if (prelude !== undefined && !prelude.startsWith('@')) {
                rules.push({
                    selectors: prelude.split(',').map(s => s.trim()),
                    decls: parseDecls(buf),
                    at: stack.filter(p => p.startsWith('@'))
                });
            }
            buf = '';
        } else if (ch === ';' && !inStyleRule()) {
            buf = '';   // instruction hors règle (@import…) : ignorée
        } else {
            buf += ch;
        }
    }
    return rules;
}

export const loadCSS = rel => parseCSS(readText(rel));

export function rulesFor(rules, selector, { media } = {}) {
    return rules.filter(r => r.selectors.includes(selector) && (
        media === undefined ? true
            : media === null ? r.at.length === 0
                : r.at.some(a => a.includes(media))));
}
```

- [ ] **Step 5 : lancer, constater le vert**

Run : `node --test "tests/**/*.test.mjs"`
Expected : PASS, 4 tests.

- [ ] **Step 6 : casser exprès pour vérifier les témoins**

Dans `html.mjs`, retirer `'img'` de `VOID` : le premier test doit tomber (« le <p> est un enfant direct de .a, pas du <img> »). Retirer la branche `RAW` : il doit tomber sur `.faux`. Rétablir, relancer, tout vert.

- [ ] **Step 7 : écrire les tests du serveur**

`tests/serve.test.mjs` :

```js
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSiteServer, parseRedirects, matchRule, stripScripts } from '../tools/serve.mjs';

let outer, dir, server, base;

before(async () => {
    // Le site est un sous-dossier : un fichier existe juste au-dessus, hors
    // du site, pour que le test de remontée échoue vraiment sans la garde.
    outer = mkdtempSync(join(tmpdir(), 'site-'));
    dir = join(outer, 'site');
    mkdirSync(dir);
    writeFileSync(join(outer, 'hors-site.txt'), 'dehors');
    writeFileSync(join(dir, 'index.html'), '<h1>accueil</h1><script>boom()</script>');
    writeFileSync(join(dir, 'page.html'), '<h1>page</h1>');
    writeFileSync(join(dir, '404.html'), '<h1>introuvable</h1>');
    writeFileSync(join(dir, 'nouveau.pdf'), 'pdf');
    mkdirSync(join(dir, 'docs'));
    writeFileSync(join(dir, 'docs', 'secret.md'), 'secret');
    mkdirSync(join(dir, 'lent'));
    writeFileSync(join(dir, 'lent', 'x.js'), '1');
    writeFileSync(join(dir, '_redirects'),
        '# fichiers de travail\n/docs/*  /404.html  404!\n/ancien%20nom.pdf  /nouveau.pdf  301!\n');
    server = createSiteServer({ root: dir, slow: { prefix: '/lent/', ms: 300 } });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    base = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
    server.closeAllConnections();
    server.close();
    rmSync(outer, { recursive: true, force: true });
});

test('règles de _redirects lues avec leur code et leur forçage', () => {
    const rules = parseRedirects('# c\n/a/*  /404.html  404!\n/b  /c\n');
    assert.deepEqual(rules, [
        { from: '/a/*', to: '/404.html', status: 404, force: true },
        { from: '/b', to: '/c', status: 301, force: false }
    ]);
    assert.equal(matchRule(rules, '/a/x/y.md').from, '/a/*');
    assert.equal(matchRule(rules, '/ab'), null);
});

test('accueil sur / et pages en forme courte', async () => {
    assert.match(await (await fetch(`${base}/`)).text(), /accueil/);
    const r = await fetch(`${base}/page`);
    assert.equal(r.status, 200);
    assert.match(await r.text(), /page/);
});

test('fichier inconnu : 404 avec la page 404', async () => {
    const r = await fetch(`${base}/nimporte`);
    assert.equal(r.status, 404);
    assert.match(await r.text(), /introuvable/);
});

test('règle forcée : un fichier existant de docs/ répond 404', async () => {
    const r = await fetch(`${base}/docs/secret.md`);
    assert.equal(r.status, 404);
    assert.doesNotMatch(await r.text(), /secret/);
});

test('redirection 301 d\'un ancien chemin encodé', async () => {
    const r = await fetch(`${base}/ancien%20nom.pdf`, { redirect: 'manual' });
    assert.equal(r.status, 301);
    assert.equal(r.headers.get('location'), '/nouveau.pdf');
});

test('?nojs sert la page sans aucun script', async () => {
    const html = await (await fetch(`${base}/?nojs`)).text();
    assert.match(html, /accueil/);
    assert.doesNotMatch(html, /<script/i);
    assert.equal(stripScripts('a<script type="module">x</script>b<SCRIPT src="y"></SCRIPT>c'), 'abc');
});

test('aucun cache', async () => {
    assert.equal((await fetch(`${base}/`)).headers.get('cache-control'), 'no-store');
});

test('remontée hors du site refusée', async () => {
    const r = await fetch(`${base}/..%2fhors-site.txt`);
    assert.equal(r.status, 404);
    assert.doesNotMatch(await r.text(), /dehors/);
});

test('--lent retarde les fichiers du préfixe donné', async () => {
    const t0 = performance.now();
    await (await fetch(`${base}/lent/x.js`)).text();
    assert.ok(performance.now() - t0 >= 280, 'réponse trop rapide');
});
```

- [ ] **Step 8 : lancer, constater l'échec**

Run : `node --test "tests/**/*.test.mjs"`
Expected : FAIL, `Cannot find module` sur `../tools/serve.mjs`.

- [ ] **Step 9 : écrire `tools/serve.mjs`**

```js
// Serveur statique de développement : sert le site comme Netlify le
// servirait (adresses courtes, règles de _redirects, page 404), sans
// cache. Aucune dépendance.
//
//   node tools/serve.mjs                  http://127.0.0.1:4173/
//   node tools/serve.mjs --lent=/assets/vendor/   retarde ce dossier de 5 s
//   HOST=0.0.0.0 node tools/serve.mjs     ouvert au réseau local (téléphone)
//
// Ajouter ?nojs à une adresse sert la page sans aucun script.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = fileURLToPath(new URL('..', import.meta.url));

const TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.ico': 'image/x-icon',
    '.mp4': 'video/mp4',
    '.pdf': 'application/pdf',
    '.md': 'text/markdown; charset=utf-8',
    '.yml': 'text/yaml; charset=utf-8',
    '.txt': 'text/plain; charset=utf-8'
};

/** Règles de _redirects : « origine destination code », « ! » pour forcer. */
export function parseRedirects(text) {
    return text.split(/\r?\n/)
        .map(line => line.trim())
        .filter(line => line && !line.startsWith('#'))
        .map(line => {
            const [from, to, code = '301'] = line.split(/\s+/);
            return { from, to, status: Number.parseInt(code, 10), force: code.endsWith('!') };
        });
}

/** Première règle qui couvre le chemin ; « /dossier/* » couvre tout le dossier. */
export function matchRule(rules, pathname) {
    return rules.find(r => r.from.endsWith('/*')
        ? pathname.startsWith(r.from.slice(0, -1))
        : pathname === r.from) ?? null;
}

/** Retire tous les scripts : la page se comporte comme sans JavaScript. */
export function stripScripts(html) {
    return html.replace(/<script\b[\s\S]*?<\/script\s*>/gi, '');
}

async function resolveFile(base, pathname) {
    let path;
    try { path = decodeURIComponent(pathname); } catch { return null; }
    const candidates = path.endsWith('/') ? [path + 'index.html'] : [path, path + '.html'];
    for (const candidate of candidates) {
        const full = normalize(join(base, candidate));
        if (!full.startsWith(base)) return null;
        try {
            if ((await stat(full)).isFile()) return full;
        } catch { /* candidat suivant */ }
    }
    return null;
}

async function send(res, file, status, nojs) {
    const headers = { 'Cache-Control': 'no-store' };
    if (!file) {
        res.writeHead(status, { ...headers, 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end(String(status));
    }
    const type = TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream';
    let body = await readFile(file);
    if (nojs && type.startsWith('text/html')) body = Buffer.from(stripScripts(body.toString('utf8')));
    res.writeHead(status, { ...headers, 'Content-Type': type });
    res.end(body);
}

export function createSiteServer({ root = SITE, slow = null } = {}) {
    const base = normalize(root.endsWith(sep) ? root : root + sep);
    return createServer(async (req, res) => {
        try {
            const url = new URL(req.url, 'http://localhost');
            if (slow && url.pathname.startsWith(slow.prefix)) await new Promise(r => setTimeout(r, slow.ms));
            const nojs = url.searchParams.has('nojs');
            const redirects = await readFile(join(base, '_redirects'), 'utf8').catch(() => '');
            const file = await resolveFile(base, url.pathname);
            const rule = matchRule(parseRedirects(redirects), url.pathname);
            if (rule && (rule.force || !file)) {
                if (rule.status >= 300 && rule.status < 400) {
                    res.writeHead(rule.status, { Location: rule.to, 'Cache-Control': 'no-store' });
                    return res.end();
                }
                return send(res, await resolveFile(base, rule.to), rule.status, nojs);
            }
            if (file) return send(res, file, 200, nojs);
            return send(res, await resolveFile(base, '/404.html'), 404, nojs);
        } catch (err) {
            res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end(String(err));
        }
    });
}

const isMain = process.argv[1]
    && normalize(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();

if (isMain) {
    const arg = name => process.argv.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3);
    const port = Number(arg('port') ?? process.env.PORT ?? 4173);
    const host = process.env.HOST ?? '127.0.0.1';
    const lent = arg('lent');
    const server = createSiteServer({ slow: lent ? { prefix: lent, ms: 5000 } : null });
    server.listen(port, host, () => {
        console.log(`Portfolio servi sur http://${host}:${port}/${lent ? `  (retard de 5 s sur ${lent})` : ''}`);
    });
}
```

- [ ] **Step 10 : lancer, constater le vert**

Run : `node --test "tests/**/*.test.mjs"`
Expected : PASS, 13 tests.

- [ ] **Step 11 : casser exprès**

Dans `serve.mjs`, remplacer `rule.force || !file` par `!file` : « règle forcée : un fichier existant de docs/ répond 404 » doit tomber. Rétablir. Puis commenter `if (!full.startsWith(base)) return null;` : « remontée hors du site refusée » doit tomber (200, « dehors »). Rétablir, tout vert.

- [ ] **Step 12 : test de non-régression des liens**

`tests/links.test.mjs` (garde-fou : il passe dès maintenant, puis protège chaque tâche) :

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { PAGES, ROOT, loadPage, brokenRefs, byTag, text, readText, fileExists } from './helpers/html.mjs';

const pages = [...PAGES, ...(fileExists('404.html') ? ['404.html'] : [])];

for (const page of pages) {
    test(`${page} : chaque lien local, fragment et média existe`, () => {
        assert.deepEqual(brokenRefs(page, loadPage(page)), []);
    });
    test(`${page} : chaque import des scripts module existe`, () => {
        for (const s of byTag(loadPage(page), 'script').filter(s => s.attrs.type === 'module')) {
            for (const [, path] of text(s).matchAll(/from\s+'\.\/([^']+)'/g)) assert.ok(fileExists(path), path);
        }
    });
}

test('assets/js : chaque import relatif existe', () => {
    for (const file of readdirSync(new URL('assets/js/', ROOT)).filter(f => f.endsWith('.js'))) {
        for (const [, path] of readText(`assets/js/${file}`).matchAll(/from\s+'(\.{1,2}\/[^']+)'/g)) {
            const target = new URL(path, new URL(`assets/js/${file}`, ROOT));
            assert.ok(fileExists(target.href.slice(ROOT.href.length)), `${file} → ${path}`);
        }
    }
});
```

Run : `node --test "tests/**/*.test.mjs"`
Expected : PASS (les liens actuels existent tous). Témoin : renommer temporairement `href="mesprojets.html#sniper"` en `#sniperx` dans `index.html`, constater l'échec, rétablir.

- [ ] **Step 13 : configuration locale et `.gitignore`**

`.claude/launch.json` (non versionné, `.claude/` est déjà ignoré) :

```json
{
  "version": "0.0.1",
  "configurations": [
    { "name": "portfolio", "runtimeExecutable": "node", "runtimeArgs": ["tools/serve.mjs"], "port": 4173 },
    { "name": "portfolio-lent", "runtimeExecutable": "node", "runtimeArgs": ["tools/serve.mjs", "--port=4174", "--lent=/assets/vendor/"], "port": 4174 }
  ]
}
```

Ajouter à `.gitignore` la ligne `.captures/`.

Vérifier : `preview_start` avec `{ name: "portfolio" }`, puis `get_page_text` : la page d'accueil actuelle s'affiche. `navigate` vers `http://localhost:4173/mesprojets` : la page Projets s'affiche (forme courte).

- [ ] **Step 14 : commit**

```bash
git add tests/ tools/serve.mjs .gitignore
git commit -m "Outils de test et serveur local sans dépendance"
```

---

### Task 2 : outil de capture et captures « avant »

La spec (8.3) exige des captures avant/après en téléphone et en ordinateur. Edge sans interface impose une largeur minimale de fenêtre : `--window-size=375,…` met la page en page plus large puis la rogne (constaté le 07/10, faux débordement). L'outil passe donc par le protocole DevTools : `Emulation.setDeviceMetricsOverride` donne une vraie largeur de 375 px avec émulation mobile, et SwiftShader rend la galaxie WebGL. Pas de test unitaire : c'est un outil dont chaque sortie est regardée ; il signale lui-même tout débordement horizontal.

**Files :**
- Create : `tools/capture.mjs`
- Modify : `docs/superpowers/specs/2026-10-07-refonte-portfolio-design.md` (3.8 Outils, 8.3)

**Interfaces :**
- Consumes : `tools/serve.mjs` pour les captures « après » (tâche 15).
- Produces : `node tools/capture.mjs --serie <url-de-base> <dossier>` écrit `<dossier>/{accueil,projets,contact}-{375,768,1024,1440}.png` ; `node tools/capture.mjs <url> <fichier.png> <largeur>` pour une seule capture. Variable `EDGE` pour un autre chemin d'Edge.

- [ ] **Step 1 : écrire `tools/capture.mjs`**

```js
// Captures pleine page avec Edge sans interface, piloté par le protocole
// DevTools : vraie émulation mobile sous 768 px, WebGL logiciel pour que
// la galaxie apparaisse. Aucune dépendance.
//
//   node tools/capture.mjs <url> <fichier.png> <largeur>
//   node tools/capture.mjs --serie <url-de-base> <dossier>
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const EDGE = process.env.EDGE ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PAGES = [['accueil', ''], ['projets', 'mesprojets'], ['contact', 'contact']];
const WIDTHS = [375, 768, 1024, 1440];
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Fait défiler toute la page pour déclencher les apparitions au scroll,
// revient en haut, puis rend la mesure de débordement horizontal.
const SCROLL_THROUGH = `(async () => {
    const h = document.documentElement.scrollHeight;
    for (let y = 0; y < h; y += innerHeight / 2) {
        scrollTo({ top: y, behavior: 'instant' });
        await new Promise(r => setTimeout(r, 150));
    }
    scrollTo({ top: 0, behavior: 'instant' });
    await new Promise(r => setTimeout(r, 900));
    const el = document.documentElement;
    return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
})()`;

function connect(wsUrl) {
    const ws = new WebSocket(wsUrl);
    const pending = new Map(), waits = [];
    let id = 0;
    ws.onmessage = ev => {
        const m = JSON.parse(ev.data);
        if (m.id) {
            const p = pending.get(m.id);
            pending.delete(m.id);
            if (m.error) p.rej(new Error(m.error.message)); else p.res(m.result);
        } else {
            waits.filter(w => w.method === m.method).forEach(w => w.res(m.params));
        }
    };
    return {
        ready: new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; }),
        send: (method, params = {}) => new Promise((res, rej) => {
            const i = ++id;
            pending.set(i, { res, rej });
            ws.send(JSON.stringify({ id: i, method, params }));
        }),
        once: method => new Promise(res => waits.push({ method, res }))
    };
}

async function launch() {
    const port = 9300 + Math.floor(Math.random() * 600);
    const profile = mkdtempSync(join(tmpdir(), 'capture-'));
    spawn(EDGE, [
        '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
        '--no-first-run', '--hide-scrollbars', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
        'about:blank'
    ], { stdio: 'ignore' });
    const json = async path => {
        for (let i = 0; i < 100; i++) {
            try {
                const r = await fetch(`http://127.0.0.1:${port}${path}`);
                if (r.ok) return r.json();
            } catch { /* Edge démarre encore */ }
            await sleep(100);
        }
        throw new Error('Edge ne répond pas');
    };
    const browser = connect((await json('/json/version')).webSocketDebuggerUrl);
    const page = connect((await json('/json/list')).find(t => t.type === 'page').webSocketDebuggerUrl);
    await Promise.all([browser.ready, page.ready]);
    await page.send('Page.enable');
    return {
        page,
        async close() {
            await browser.send('Browser.close').catch(() => {});
            await sleep(500);
            rmSync(profile, { recursive: true, force: true });
        }
    };
}

async function capture(page, url, out, width) {
    const mobile = width < 768;
    await page.send('Emulation.setDeviceMetricsOverride',
        { width, height: mobile ? 812 : 900, deviceScaleFactor: mobile ? 2 : 1, mobile });
    await page.send('Emulation.setTouchEmulationEnabled', mobile ? { enabled: true, maxTouchPoints: 5 } : { enabled: false });
    const loaded = page.once('Page.loadEventFired');
    await page.send('Page.navigate', { url });
    await loaded;
    await sleep(2000);
    const { result } = await page.send('Runtime.evaluate', { expression: SCROLL_THROUGH, awaitPromise: true, returnByValue: true });
    const { cssContentSize } = await page.send('Page.getLayoutMetrics');
    const shot = await page.send('Page.captureScreenshot', {
        format: 'png', captureBeyondViewport: true,
        clip: { x: 0, y: 0, width, height: Math.ceil(cssContentSize.height), scale: 1 }
    });
    writeFileSync(out, Buffer.from(shot.data, 'base64'));
    const m = result.value;
    console.log(`${out}  ${m.scrollWidth > m.clientWidth ? `DÉBORDEMENT HORIZONTAL (${m.scrollWidth} > ${m.clientWidth})` : 'ok'}`);
}

const args = process.argv.slice(2);
const edge = await launch();
try {
    if (args[0] === '--serie') {
        const [, base, dir] = args;
        mkdirSync(dir, { recursive: true });
        for (const [name, path] of PAGES) {
            for (const width of WIDTHS) await capture(edge.page, new URL(path, base).href, join(dir, `${name}-${width}.png`), width);
        }
    } else {
        const [url, out, width = '1440'] = args;
        await capture(edge.page, url, out, Number(width));
    }
} finally {
    await edge.close();
}
```

- [ ] **Step 2 : captures « avant » du site en ligne**

Run : `node tools/capture.mjs --serie https://madirayanportfolio.netlify.app/ .captures/avant`
Expected : 12 lignes `… ok`, 12 fichiers PNG dans `.captures/avant/`.

Ouvrir (`Read`) `accueil-375.png` et `accueil-1440.png` : page entière, galaxie visible, aucun texte coupé à droite. Si la galaxie est vide, relancer : SwiftShader peut échouer au premier démarrage.

- [ ] **Step 3 : documenter l'outil dans la spec**

Dans la spec, section 3.8, puce **Outils**, remplacer le texte par :

```markdown
- **Outils** : `tools/serve.mjs`, serveur statique local en Node sans
  dépendance, pour les vérifications de la section 8.2 (formes courtes,
  règles de `_redirects`, page 404, `?nojs` pour servir une page sans script,
  `--lent=<préfixe>` pour simuler un réseau lent) ; `tools/capture.mjs`,
  captures pleine page par Edge sans interface (émulation mobile réelle,
  WebGL logiciel) pour la section 8.3.
```

Dans 8.3, première puce, après « servie par `tools/serve.mjs` », ajouter « et capturée par `tools/capture.mjs --serie` ».

- [ ] **Step 4 : commit**

```bash
git add tools/capture.mjs docs/superpowers/specs/2026-10-07-refonte-portfolio-design.md
git commit -m "Outil de captures pleine page et captures avant le lot 1"
```

(Les PNG restent dans `.captures/`, ignoré par git.)

---

### Task 3 : contenu visible sans attendre Three.js (spec 3.1)

**Files :**
- Create : `tests/first-screen.test.mjs`
- Modify : `index.html`, `mesprojets.html`, `contact.html`, `assets/css/base.css:98-116`, `assets/js/ui.js`, `assets/js/contact.js`

**Interfaces :**
- Consumes : `tests/helpers/html.mjs`, `tests/helpers/css.mjs`.
- Produces : la classe `js` sur `<html>`, posée par un script classique en ligne dans `<head>` (la tâche 7 du lot 4 y ajoutera l'écouteur `pagereveal`) ; `ui.js` et `contact.js` en fonctions immédiates.

- [ ] **Step 1 : écrire le test**

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAGES, parseHTML, loadPage, byClass, byTag, descendants, hasClass, text, readText } from './helpers/html.mjs';
import { loadCSS, rulesFor } from './helpers/css.mjs';

const FIRST_SCREEN = {
    'index.html': doc => byClass(doc, 'hero'),
    'mesprojets.html': doc => [...byClass(doc, 'page-head'), byClass(doc, 'project-section')[0]].filter(Boolean),
    'contact.html': doc => byClass(doc, 'contact-inner')
};

// Le conteneur lui-même compte : la première fiche Projets est un conteneur.
const revealed = containers => containers.flatMap(c => [c, ...descendants(c)]).filter(n => hasClass(n, 'reveal'));

test('témoin : un .reveal dans le premier écran est détecté', () => {
    const doc = parseHTML('<div class="hero"><div><h1 class="reveal">x</h1></div></div><p class="reveal">hors</p>');
    assert.equal(revealed(FIRST_SCREEN['index.html'](doc)).length, 1);
});

for (const page of PAGES) {
    test(`${page} : aucun .reveal dans le premier écran`, () => {
        const containers = FIRST_SCREEN[page](loadPage(page));
        assert.ok(containers.length > 0, 'conteneurs du premier écran introuvables');
        assert.deepEqual(revealed(containers).map(n => `${n.tag}.${n.attrs.class}`), []);
    });

    test(`${page} : classe js posée dans <head> par un script classique`, () => {
        const head = byTag(loadPage(page), 'head')[0];
        const inline = byTag(head, 'script').filter(s => !s.attrs.src && !s.attrs.type);
        assert.ok(inline.some(s => /document\.documentElement\.classList\.add\(\s*'js'\s*\)/.test(text(s))));
    });
}

test('base.css : .js .reveal masque, .reveal seule jamais', () => {
    const rules = loadCSS('assets/css/base.css');
    const hides = r => r.decls.opacity === '0';
    assert.ok(rulesFor(rules, '.js .reveal', { media: null }).some(hides), '.js .reveal { opacity: 0 } manquante');
    assert.deepEqual(rules.filter(r => r.selectors.includes('.reveal') && hides(r)).map(r => r.selectors.join(', ')), []);
});

test('base.css : en mouvement réduit, .js .reveal reste visible', () => {
    const rules = loadCSS('assets/css/base.css');
    assert.ok(rulesFor(rules, '.js .reveal', { media: 'prefers-reduced-motion: reduce' }).some(r => r.decls.opacity === '1'));
});

test('ui.js et contact.js n\'attendent pas DOMContentLoaded', () => {
    for (const file of ['assets/js/ui.js', 'assets/js/contact.js']) assert.doesNotMatch(readText(file), /DOMContentLoaded/, file);
});
```

- [ ] **Step 2 : lancer, constater l'échec**

Run : `node --test tests/first-screen.test.mjs`
Expected : FAIL sur les trois pages (`h1.reveal`, `p.lead reveal`…), sur la classe `js`, sur `.js .reveal` et sur `DOMContentLoaded`. Le témoin passe.

- [ ] **Step 3 : poser la classe `js`**

Dans chacune des trois pages, juste après `<meta name="viewport" …>` :

```html
    <script>document.documentElement.classList.add('js');</script>
```

- [ ] **Step 4 : retirer `reveal` du premier écran**

- `index.html` : `h1` (l. 42), `p.lead` (l. 43), `div.hero-actions` (l. 47), `div.hero-social` (l. 57), `div.profile-card` (l. 67). Par exemple `<h1 class="reveal">` devient `<h1>` et `<div class="hero-social reveal social-links">` devient `<div class="hero-social social-links">`.
- `mesprojets.html` : `h1` (l. 41), `p.count` (l. 42), `article#sniper` (l. 50, devient `<article class="project-section" id="sniper">`).
- `contact.html` : `div.contact-form-card` (l. 42) et les trois `div.side-card` (l. 68, 75, 93).

- [ ] **Step 5 : CSS**

Dans `assets/css/base.css`, remplacer le bloc « Mouvement » (l. 98-116) par :

```css
/* ─── Mouvement ───────────────────────────────────────────
   Une seule règle d'apparition : à l'entrée dans le viewport,
   une fois. Elle ne s'applique qu'avec JavaScript (classe js
   posée dans <head>) : sans JS, tout reste visible. Le premier
   écran n'en porte jamais, pour ne pas attendre Three.js.   */
.js .reveal { opacity: 0; transform: translateY(9px); }
.reveal.in {
    opacity: 1;
    transform: none;
    transition: opacity .5s var(--ease), transform .5s var(--ease);
}

@media (prefers-reduced-motion: reduce) {
    html { scroll-behavior: auto; }
    .js .reveal, .reveal.in { opacity: 1; transform: none; transition: none; }
    *, *::before, *::after {
        animation-duration: .001ms !important;
        transition-duration: .001ms !important;
    }
}
```

(`.reveal.in` reste déclarée après `.js .reveal`, à spécificité égale : c'est elle qui gagne.)

- [ ] **Step 6 : `ui.js` immédiat**

Remplacer `assets/js/ui.js` en entier par :

```js
/* ═══════════════════════════════════════════════════════
   Interface commune aux trois pages : menu, apparition au
   scroll, liseré de la barre de navigation.
   Exécuté tout de suite : le script est en fin de <body>, le
   DOM est prêt. Attendre la fin de l'analyse du document
   revenait à attendre le téléchargement de Three.js, car les
   scripts module passent avant.
   ═══════════════════════════════════════════════════════ */

(() => {
    // ─── Menu mobile ──────────────────────────────────────
    const burger = document.getElementById('hamburger-icon');
    const links = document.querySelector('.nav-links');

    if (burger && links) {
        const setOpen = (open) => {
            links.classList.toggle('open', open);
            burger.setAttribute('aria-expanded', String(open));
            burger.querySelector('use')
                .setAttribute('href', `assets/img/icons.svg#${open ? 'i-close' : 'i-menu'}`);
        };

        burger.addEventListener('click', (e) => {
            e.stopPropagation();
            setOpen(!links.classList.contains('open'));
        });

        links.querySelectorAll('a').forEach(a => a.addEventListener('click', () => setOpen(false)));

        document.addEventListener('click', (e) => {
            if (links.classList.contains('open') && !e.target.closest('header')) setOpen(false);
        });

        document.addEventListener('keydown', (e) => {
            if (e.code === 'Escape' && links.classList.contains('open')) setOpen(false);
        });
    }

    // ─── Apparition au scroll ─────────────────────────────
    // Une fois par élément, avec un léger décalage entre
    // voisins. Rien ne dépend d'un setTimeout au chargement.
    const io = new IntersectionObserver((entries, obs) => {
        entries.forEach(e => {
            if (!e.isIntersecting) return;
            const sibs = [...e.target.parentElement.children]
                .filter(n => n.classList.contains('reveal'));
            e.target.style.transitionDelay = `${Math.min(sibs.indexOf(e.target), 4) * 55}ms`;
            e.target.classList.add('in');
            obs.unobserve(e.target);
        });
    }, { threshold: .15, rootMargin: '0px 0px -40px' });

    document.querySelectorAll('.reveal').forEach(el => io.observe(el));

    // ─── Liseré sous la barre au décollement ──────────────
    const header = document.querySelector('header');
    if (header) {
        const onScroll = () => header.classList.toggle('stuck', scrollY > 8);
        addEventListener('scroll', onScroll, { passive: true });
        onScroll();
    }
})();
```

(Seul changement de comportement en plus : `e.key === 'Escape'` devient `e.code === 'Escape'`, règle AZERTY du dépôt.)

- [ ] **Step 7 : `contact.js` immédiat**

Dans `assets/js/contact.js`, remplacer `document.addEventListener('DOMContentLoaded', () => {` par `(() => {` et la dernière ligne `});` par `})();`. Le `return` de `if (!form) return;` reste valide dans la fonction fléchée.

- [ ] **Step 8 : lancer, constater le vert**

Run : `node --test "tests/**/*.test.mjs"`
Expected : PASS sur tout.

- [ ] **Step 9 : vérification dans le navigateur (critères 3.1)**

1. `preview_start { name: "portfolio-lent" }` (Three.js retardé de 5 s), puis dans la seconde qui suit l'ouverture, `javascript_tool` :

```js
[...document.querySelectorAll('.hero h1, .hero .lead, .hero-actions, .profile-card')]
  .map(el => getComputedStyle(el).opacity)
```

Expected : `["1","1","1","1"]` alors que `performance.getEntriesByType('resource').some(e => e.name.includes('three.module'))` vaut encore `false`.

2. Sur le même serveur, `navigate` vers `http://localhost:4174/?nojs`, puis `/mesprojets?nojs` et `/contact?nojs`, et sur chacune :

```js
[...document.querySelectorAll('.reveal')].filter(el => getComputedStyle(el).opacity !== '1').length
```

Expected : `0` sur les trois pages.

- [ ] **Step 10 : commit**

```bash
git add index.html mesprojets.html contact.html assets/css/base.css assets/js/ui.js assets/js/contact.js tests/first-screen.test.mjs
git commit -m "Premier écran visible sans attendre Three.js, contenu intact sans JS"
```

---

### Task 4 : menu mobile (spec 3.2)

**Files :**
- Create : `tests/nav.test.mjs`
- Modify : `assets/css/base.css:244-261`

**Interfaces :**
- Consumes : classe `js` (tâche 3), helpers.
- Produces : rien de nouveau.

- [ ] **Step 1 : écrire le test**

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadCSS, rulesFor } from './helpers/css.mjs';

const rules = loadCSS('assets/css/base.css');
const M = '(max-width: 720px)';

test('menu replié seulement avec JS, panneau pleine largeur', () => {
    assert.ok(rulesFor(rules, '.js .nav-links', { media: M })
        .some(r => r.decls.display === 'none' && r.decls['justify-self'] === 'stretch'));
    assert.ok(rulesFor(rules, '.js .nav-links.open', { media: M }).some(r => r.decls.display === 'flex'));
    assert.deepEqual(rulesFor(rules, '.nav-links', { media: M }).filter(r => r.decls.display === 'none'), [],
        'sans JS, .nav-links ne doit jamais être masquée');
});

test('hamburger affiché seulement avec JS', () => {
    assert.ok(rulesFor(rules, '.js .hamburger', { media: M }).some(r => r.decls.display === 'block'));
    assert.deepEqual(rulesFor(rules, '.hamburger', { media: M }).filter(r => r.decls.display === 'block'), []);
});

test('liens du menu mobile en 16 px', () => {
    assert.ok(rulesFor(rules, '.nav-links a', { media: M }).some(r => r.decls['font-size'] === '16px'));
});

test('sans JS, les liens passent sous le logo s\'ils ne tiennent pas', () => {
    assert.ok(rulesFor(rules, 'html:not(.js) .navbar', { media: M }).some(r => r.decls['flex-wrap'] === 'wrap'));
});
```

- [ ] **Step 2 : lancer, constater l'échec**

Run : `node --test tests/nav.test.mjs`
Expected : FAIL sur les quatre tests.

- [ ] **Step 3 : CSS**

Dans `assets/css/base.css`, remplacer le bloc `@media (max-width: 720px) { … }` (l. 244-261) par :

```css
@media (max-width: 720px) {
    .navbar { grid-template-columns: 1fr auto; }
    .nav-links a { padding: 13px 0; font-size: 16px; }

    /* Avec JS : menu replié derrière le hamburger, en panneau
       pleine largeur sous la barre */
    .js .hamburger { display: block; justify-self: end; }
    .js .nav-links {
        position: absolute;
        top: 100%; left: 0; right: 0;
        justify-self: stretch;
        flex-direction: column;
        gap: 0;
        background: rgba(20, 23, 28, .96);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        border-bottom: 1px solid var(--line);
        padding: 8px var(--gut) 18px;
        display: none;
    }
    .js .nav-links.open { display: flex; }

    /* Sans JS : pas de hamburger (il ne s'ouvrirait pas), les trois
       liens restent dans la barre et passent sous le logo au besoin */
    html:not(.js) .navbar {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        align-items: center;
        row-gap: 4px;
    }
    html:not(.js) .nav-links { gap: 22px; }
    html:not(.js) .nav-links a { padding: 8px 0; }
}
```

- [ ] **Step 4 : lancer, constater le vert**

Run : `node --test "tests/**/*.test.mjs"`
Expected : PASS sur tout.

- [ ] **Step 5 : vérification dans le navigateur**

`resize_window { width: 375, height: 812 }`, page `http://localhost:4173/` :
1. Cliquer sur le hamburger, puis : `(() => { const r = document.querySelector('.nav-links').getBoundingClientRect(); return [r.left, r.width, innerWidth, getComputedStyle(document.querySelector('.nav-links a')).fontSize]; })()`. Expected : `[0, 375, 375, "16px"]`. Capture d'écran du menu ouvert.
2. `navigate` vers `/?nojs`, puis : `[[...document.querySelectorAll('.nav-links a')].map(a => a.getBoundingClientRect().width > 0), document.documentElement.scrollWidth <= document.documentElement.clientWidth]`. Expected : `[[true,true,true], true]`. Cliquer « Projets » : la page Projets s'ouvre.
3. `resize_window { preset: "desktop" }`.

- [ ] **Step 6 : commit**

```bash
git add assets/css/base.css tests/nav.test.mjs
git commit -m "Menu mobile pleine largeur en 16 px, navigable sans JS"
```

---

### Task 5 : formulaire et lien LinkedIn (spec 3.3 et 3.4)

**Files :**
- Create : `tests/contact.test.mjs`
- Modify : `contact.html:55-58` et `:84`, `assets/js/contact.js:36-38`

**Interfaces :**
- Consumes : helpers.
- Produces : champs `message`, `subject` (caché), `_gotcha` dans `#contact-form`.

- [ ] **Step 1 : écrire le test**

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAGES, parseHTML, loadPage, all, byId, byTag, text, norm, readText } from './helpers/html.mjs';

const form = byId(loadPage('contact.html'), 'contact-form');
const named = name => all(form, n => ['input', 'textarea', 'select'].includes(n.tag) && n.attrs.name === name);

test('le message part dans un champ "message" étiqueté', () => {
    const [field] = named('message');
    assert.equal(field?.tag, 'textarea');
    assert.equal(field.attrs.id, 'message');
    assert.ok(byTag(form, 'label').some(l => l.attrs.for === 'message'));
});

test('objet fixe dans un champ caché "subject"', () => {
    const fields = named('subject');
    assert.equal(fields.length, 1);
    assert.equal(fields[0].tag, 'input');
    assert.equal(fields[0].attrs.type, 'hidden');
    assert.equal(fields[0].attrs.value, 'Nouveau message depuis le portfolio');
});

test('champ piège _gotcha invisible et hors tabulation', () => {
    const [field] = named('_gotcha');
    assert.equal(field?.attrs.type, 'text');
    assert.equal(field.attrs.tabindex, '-1');
    assert.equal(field.attrs.autocomplete, 'off');
    assert.match(field.attrs.style ?? '', /display:\s*none/);
});

test('message d\'erreur au vouvoiement', () => {
    const js = readText('assets/js/contact.js');
    assert.match(js, /Écrivez-moi directement à/);
    assert.doesNotMatch(js, /Écris-moi/);
});

// 3.4 : le texte affiché d'un lien LinkedIn est son adresse sans schéma, www. ni barre finale
const linkedinMismatch = doc => byTag(doc, 'a')
    .filter(a => /linkedin\.com/.test(a.attrs.href ?? '') && /linkedin\.com/.test(text(a)))
    .filter(a => norm(text(a)) !== a.attrs.href.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, ''));

test('témoin : texte LinkedIn tronqué détecté', () => {
    const doc = parseHTML('<a href="https://www.linkedin.com/in/rayan-madi-/">linkedin.com/in/rayan-madi</a>');
    assert.equal(linkedinMismatch(doc).length, 1);
});

for (const page of PAGES) {
    test(`${page} : texte LinkedIn identique au lien`, () => {
        assert.deepEqual(linkedinMismatch(loadPage(page)).map(a => norm(text(a))), []);
    });
}
```

- [ ] **Step 2 : lancer, constater l'échec**

Run : `node --test tests/contact.test.mjs`
Expected : FAIL sur les champs, le vouvoiement et `contact.html : texte LinkedIn`. Le témoin passe.

- [ ] **Step 3 : HTML du formulaire**

Dans `contact.html`, remplacer le groupe du message (l. 55-58) par :

```html
                            <div class="form-group">
                                <label for="message">MESSAGE</label>
                                <textarea id="message" name="message" rows="5" required placeholder="Décrivez votre projet…"></textarea>
                            </div>
                            <input type="hidden" name="subject" value="Nouveau message depuis le portfolio">
                            <input type="text" name="_gotcha" tabindex="-1" autocomplete="off" style="display:none">
```

Ligne 84 : `linkedin.com/in/rayan-madi` devient `linkedin.com/in/rayan-madi-`.

- [ ] **Step 4 : vouvoiement**

Dans `assets/js/contact.js`, `'L\'envoi a échoué. Écris-moi directement à ' +` devient `'L\'envoi a échoué. Écrivez-moi directement à ' +`.

- [ ] **Step 5 : lancer, constater le vert**

Run : `node --test "tests/**/*.test.mjs"`
Expected : PASS sur tout.

- [ ] **Step 6 : vérification sans rien envoyer**

Page `http://localhost:4173/contact`, `javascript_tool` : `[...new FormData(document.getElementById('contact-form')).keys()]`. Expected : `["name","email","message","subject","_gotcha"]`. Ne pas soumettre le formulaire.

- [ ] **Step 7 : commit**

```bash
git add contact.html assets/js/contact.js tests/contact.test.mjs
git commit -m "Formulaire : message dans son champ, objet fixe, champ piège ; LinkedIn affiché juste"
```

---

### Task 6 : Contact et Projets centrés entre 410 et 820 px (spec 3.5)

**Files :**
- Create : `tests/narrow-layout.test.mjs`
- Modify : `assets/css/contact.css:114-127`, `assets/css/projets.css:219-229`

- [ ] **Step 1 : écrire le test**

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadCSS, rulesFor } from './helpers/css.mjs';

const M = '(max-width: 820px)';
const CASES = [
    ['assets/css/contact.css', '.contact-page .wrap', '16px'],
    ['assets/css/projets.css', '.page-head .wrap', '14px']
];

for (const [file, wrap, top] of CASES) {
    const rules = loadCSS(file);
    test(`${file} : colonne de contenu pleine largeur sous 820 px`, () => {
        assert.ok(rulesFor(rules, wrap, { media: M }).some(r => r.decls.width === '100%'));
    });
    test(`${file} : canevas centré sur la gouttière commune`, () => {
        assert.ok(rulesFor(rules, '#scene', { media: M }).some(r =>
            r.decls.margin === `${top} var(--gut) 0` && r.decls.width === 'calc(100% - 2 * var(--gut))'));
    });
}
```

- [ ] **Step 2 : lancer, constater l'échec**

Run : `node --test tests/narrow-layout.test.mjs`
Expected : FAIL sur les quatre tests.

- [ ] **Step 3 : CSS**

`assets/css/contact.css`, dans `@media (max-width: 820px)`, remplacer les lignes `margin: 16px 22px 0;` et `width: calc(100% - 44px);` de `#scene` par :

```css
        margin: 16px var(--gut) 0;
        width: calc(100% - 2 * var(--gut));
```

et ajouter juste après la règle `.contact-page { display: flex; flex-direction: column; }` :

```css
    /* En flex colonne, margin: 0 auto ramenait .wrap à la largeur
       de son contenu : le formulaire se décentrait */
    .contact-page .wrap { width: 100%; }
```

`assets/css/projets.css`, même chose : `#scene` passe à `margin: 14px var(--gut) 0;` et `width: calc(100% - 2 * var(--gut));`, et après `.page-head { display: flex; flex-direction: column-reverse; }` :

```css
    .page-head .wrap { width: 100%; }
```

- [ ] **Step 4 : lancer, constater le vert**

Run : `node --test "tests/**/*.test.mjs"`
Expected : PASS sur tout.

- [ ] **Step 5 : vérification à 768 px**

`resize_window { width: 768, height: 1024 }`. Sur `/contact` puis `/mesprojets` :

```js
(() => {
  const c = document.getElementById('scene').getBoundingClientRect();
  const w = document.querySelector('main .wrap').getBoundingClientRect();
  return { gaucheCanvas: Math.round(c.left), droiteCanvas: Math.round(innerWidth - c.right), largeurWrap: Math.round(w.width), page: document.documentElement.clientWidth };
})()
```

Expected : `gaucheCanvas === droiteCanvas`, `largeurWrap === page`. Puis `resize_window { preset: "desktop" }`.

- [ ] **Step 6 : commit**

```bash
git add assets/css/contact.css assets/css/projets.css tests/narrow-layout.test.mjs
git commit -m "Contact et Projets centrés sur tablette, canevas sur la gouttière commune"
```

---

### Task 7 : galaxie au toucher et plongée en mouvement réduit (spec 3.6, 3.8)

**Files :**
- Create : `assets/js/drag.js`, `tests/drag.test.mjs`, `tests/scene.test.mjs`
- Modify : `assets/js/scene.js:10-28`, `:174-185`, `:220`, `index.html:225`, `assets/css/accueil.css:19-24`

**Interfaces :**
- Consumes : helpers.
- Produces : `attachDrag(target: EventTarget, win: EventTarget, onDrag: (dx: number) => void): { readonly dragging: boolean }` dans `assets/js/drag.js` ; option `drag: boolean` de `initScene`.

- [ ] **Step 1 : écrire les tests du glisser**

`tests/drag.test.mjs` :

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attachDrag } from '../assets/js/drag.js';

function setup() {
    const target = new EventTarget(), win = new EventTarget(), deltas = [];
    const drag = attachDrag(target, win, dx => deltas.push(dx));
    const fire = (where, type, clientX = 0, isPrimary = true) =>
        where.dispatchEvent(Object.assign(new Event(type), { clientX, isPrimary }));
    return { target, win, deltas, drag, fire };
}

test('glissé horizontal du pointeur principal : écarts transmis', () => {
    const { target, win, deltas, fire } = setup();
    fire(target, 'pointerdown', 100);
    fire(win, 'pointermove', 130);
    fire(win, 'pointermove', 110);
    assert.deepEqual(deltas, [30, -20]);
});

test('pointercancel (défilement repris par le navigateur) arrête le glissé', () => {
    const { target, win, deltas, drag, fire } = setup();
    fire(target, 'pointerdown', 100);
    fire(win, 'pointercancel', 100);
    fire(win, 'pointermove', 400);
    assert.deepEqual(deltas, []);
    assert.equal(drag.dragging, false);
});

test('pointerup arrête le glissé', () => {
    const { target, win, deltas, fire } = setup();
    fire(target, 'pointerdown', 100);
    fire(win, 'pointerup', 100);
    fire(win, 'pointermove', 150);
    assert.deepEqual(deltas, []);
});

test('pointeurs non principaux ignorés (second doigt)', () => {
    const { target, win, deltas, fire } = setup();
    fire(target, 'pointerdown', 100, false);
    fire(win, 'pointermove', 150, false);
    assert.deepEqual(deltas, []);
    fire(target, 'pointerdown', 100);
    fire(win, 'pointermove', 300, false);
    fire(win, 'pointercancel', 300, false);
    fire(win, 'pointermove', 120);
    assert.deepEqual(deltas, [20]);
});

test('pas de glissé sans pointerdown sur la cible', () => {
    const { win, deltas, fire } = setup();
    fire(win, 'pointerdown', 100);
    fire(win, 'pointermove', 150);
    assert.deepEqual(deltas, []);
});
```

- [ ] **Step 2 : lancer, constater l'échec**

Run : `node --test tests/drag.test.mjs`
Expected : FAIL, `Cannot find module '../assets/js/drag.js'`.

- [ ] **Step 3 : écrire `assets/js/drag.js`**

```js
/* Glisser horizontal pour faire tourner la galaxie.

   pointercancel compte autant que pointerup : quand un geste vertical
   devient un défilement de page, le navigateur annule le pointeur sans
   pointerup, et sans cette écoute la caméra sautait au geste suivant.
   Les pointeurs non principaux (second doigt) sont ignorés. */
export function attachDrag(target, win, onDrag) {
    let dragging = false, lastX = 0;

    target.addEventListener('pointerdown', e => {
        if (!e.isPrimary) return;
        dragging = true;
        lastX = e.clientX;
    });

    const stop = e => { if (e.isPrimary) dragging = false; };
    win.addEventListener('pointerup', stop);
    win.addEventListener('pointercancel', stop);

    win.addEventListener('pointermove', e => {
        if (!dragging || !e.isPrimary) return;
        onDrag(e.clientX - lastX);
        lastX = e.clientX;
    });

    return { get dragging() { return dragging; } };
}
```

- [ ] **Step 4 : lancer, constater le vert, puis casser exprès**

Run : `node --test tests/drag.test.mjs` → PASS, 5 tests.
Commenter `win.addEventListener('pointercancel', stop);` : « pointercancel … arrête le glissé » doit tomber. Rétablir.

- [ ] **Step 5 : écrire les tests de branchement**

`tests/scene.test.mjs` :

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, byTag, text, readText } from './helpers/html.mjs';
import { loadCSS, rulesFor } from './helpers/css.mjs';

const moduleScript = page => byTag(loadPage(page), 'script').filter(s => s.attrs.type === 'module').map(text).join('\n');

test('accueil : glisser activé', () => {
    assert.match(moduleScript('index.html'), /drag:\s*true/);
});

test('Projets et Contact : scène décorative, sans glisser', () => {
    for (const page of ['mesprojets.html', 'contact.html']) assert.doesNotMatch(moduleScript(page), /drag:/, page);
});

test('scene.js délègue le glisser à drag.js', () => {
    const js = readText('assets/js/scene.js');
    assert.match(js, /import \{ attachDrag \} from '\.\/drag\.js';/);
    assert.match(js, /if \(o\.drag\) attachDrag\(o\.host, window,/);
    assert.doesNotMatch(js, /addEventListener\('pointerdown'/);
});

test('plongée de caméra coupée en mouvement réduit', () => {
    assert.match(readText('assets/js/scene.js'), /if \(o\.dive && !reduceMotion\)/);
});

test('bande de galaxie : défilement vertical et zoom laissés au navigateur', () => {
    assert.ok(rulesFor(loadCSS('assets/css/accueil.css'), '.scene-band', { media: null })
        .some(r => r.decls['touch-action'] === 'pan-y pinch-zoom'));
});
```

Run : `node --test tests/scene.test.mjs`
Expected : FAIL sur les cinq tests sauf « Projets et Contact » (déjà vrai).

- [ ] **Step 6 : brancher `scene.js`**

Après `import * as THREE from '../vendor/three.module.js';` ajouter :

```js
import { attachDrag } from './drag.js';
```

Dans le JSDoc de `initScene`, après la ligne `o.dive`, ajouter :

```js
 * @param {boolean}           o.drag      glisser horizontalement fait tourner la scène (accueil)
```

Remplacer les lignes 177-185 (`let angle = 0, drag = 0, dragging = false, lastX = 0, dive = 0;` jusqu'à la fin de l'écouteur `pointermove`) par :

```js
    let angle = 0, drag = 0, dive = 0;

    // Glisser pour tourner : accueil seulement. Sur Projets et Contact,
    // l'hôte englobe le haut de page (formulaire compris) : la scène y
    // reste décorative et ne capte aucun geste.
    if (o.drag) attachDrag(o.host, window, dx => { drag += dx * .006; });
```

Dans la boucle `frame`, la ligne `if (o.dive) {` devient `if (o.dive && !reduceMotion) {`.

`index.html`, dans l'appel `initScene`, après `dive: true,` ajouter `drag: true,`.

`assets/css/accueil.css`, dans `.scene-band`, ajouter :

```css
    /* Le navigateur garde le défilement vertical et le zoom ; le
       glisser horizontal reste à la scène */
    touch-action: pan-y pinch-zoom;
```

- [ ] **Step 7 : lancer, constater le vert**

Run : `node --test "tests/**/*.test.mjs"`
Expected : PASS sur tout (y compris `links.test.mjs` : `./drag.js` existe).

- [ ] **Step 8 : vérification dans le navigateur**

Accueil, panneau visible (vérifier `requestAnimationFrame` avec le test décisif des préalables) :
1. `getComputedStyle(document.getElementById('scene-band')).touchAction` vaut `"pan-y pinch-zoom"`.
2. Glisser horizontalement sur la galaxie à la souris (`left_click_drag` de 400 px) : la scène tourne (deux captures avant/après le geste). Aucune erreur console.
3. Sur `/contact`, glisser sur le canevas puis cliquer dans le champ « Nom » : le champ prend le focus, rien ne tourne.
Le vrai test tactile se fait sur téléphone à la tâche 15.

- [ ] **Step 9 : commit**

```bash
git add assets/js/drag.js assets/js/scene.js index.html assets/css/accueil.css tests/drag.test.mjs tests/scene.test.mjs
git commit -m "Galaxie : glisser réservé à l'accueil, pointercancel géré, plongée coupée en mouvement réduit"
```

---

### Task 8 : lightbox vidéo en `<dialog>` (spec 3.7)

**Files :**
- Create : `tests/lightbox.test.mjs`
- Modify : `mesprojets.html:196-206`, `assets/css/projets.css:161-171`, `assets/js/video-lightbox.js`

- [ ] **Step 1 : écrire le test**

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, byId, byClass, readText } from './helpers/html.mjs';
import { loadCSS, rulesFor } from './helpers/css.mjs';

test('lightbox = <dialog> nommé par son titre, sans ARIA superflu', () => {
    const dialog = byId(loadPage('mesprojets.html'), 'video-lightbox');
    assert.equal(dialog?.tag, 'dialog');
    assert.equal(dialog.attrs['aria-labelledby'], 'video-lightbox-title');
    for (const attr of ['role', 'aria-modal', 'aria-hidden']) assert.equal(dialog.attrs[attr], undefined, attr);
    assert.ok(byClass(dialog, 'video-lightbox-backdrop').some(n => 'data-close' in n.attrs), 'fond cliquable');
    assert.ok(byId(dialog, 'video-lightbox-title'));
});

test('video-lightbox.js : showModal, nettoyage à close, Échap laissé au navigateur', () => {
    const js = readText('assets/js/video-lightbox.js');
    assert.match(js, /\.showModal\(\)/);
    assert.match(js, /addEventListener\('close'/);
    assert.doesNotMatch(js, /keydown|Escape/);
    assert.doesNotMatch(js, /classList\.(add|remove)\('open'\)/);
});

test('projets.css : dialog neutralisé, ouvert en flex, fond du top layer transparent', () => {
    const rules = loadCSS('assets/css/projets.css');
    const base = rulesFor(rules, '.video-lightbox', { media: null });
    assert.ok(base.some(r => r.decls['max-width'] === 'none' && r.decls.margin === '0' && r.decls.border === '0'));
    assert.deepEqual(base.filter(r => r.decls.display === 'none'), []);
    assert.ok(rulesFor(rules, '.video-lightbox[open]').some(r => r.decls.display === 'flex'));
    assert.ok(rulesFor(rules, '.video-lightbox::backdrop').some(r => r.decls.background === 'transparent'));
});
```

- [ ] **Step 2 : lancer, constater l'échec**

Run : `node --test tests/lightbox.test.mjs`
Expected : FAIL sur les trois tests.

- [ ] **Step 3 : HTML**

Dans `mesprojets.html`, remplacer le bloc lightbox (l. 196-206) par :

```html
    <!-- Lightbox vidéo -->
    <dialog class="video-lightbox" id="video-lightbox" aria-labelledby="video-lightbox-title">
        <div class="video-lightbox-backdrop" data-close></div>
        <div class="video-lightbox-inner">
            <button type="button" class="video-lightbox-close" data-close aria-label="Fermer la vidéo">
                <svg class="icon" aria-hidden="true"><use href="assets/img/icons.svg#i-close"></use></svg>
            </button>
            <p class="video-lightbox-title" id="video-lightbox-title"></p>
            <video id="video-lightbox-player" controls playsinline preload="none"></video>
        </div>
    </dialog>
```

- [ ] **Step 4 : CSS**

Dans `assets/css/projets.css`, remplacer les règles `.video-lightbox` et `.video-lightbox.open` (l. 162-171) par :

```css
/* <dialog> ouvert par showModal() : le navigateur gère le focus,
   Échap et le top layer. On neutralise ses styles par défaut. */
.video-lightbox {
    position: fixed;
    inset: 0;
    width: 100%;
    height: 100%;
    max-width: none;
    max-height: none;
    margin: 0;
    padding: 22px;
    border: 0;
    background: transparent;
    color: inherit;
    overflow: hidden;
}
.video-lightbox[open] {
    display: flex;
    align-items: center;
    justify-content: center;
}
.video-lightbox::backdrop { background: transparent; }
```

(Le voile reste `.video-lightbox-backdrop`, qui porte aussi le clic extérieur.)

- [ ] **Step 5 : JS**

Remplacer `assets/js/video-lightbox.js` en entier par :

```js
// Lightbox vidéo : un <dialog> ouvert par showModal(). Le navigateur
// garde le focus dedans et ferme sur Échap ; tout le nettoyage passe
// par l'événement close, quelle que soit la cause de fermeture.
(function () {
    const lightbox = document.getElementById('video-lightbox');
    if (!lightbox) return;

    const player = document.getElementById('video-lightbox-player');
    const titleEl = document.getElementById('video-lightbox-title');
    let lastTrigger = null;

    function open(src, title, trigger, poster) {
        lastTrigger = trigger || null;
        titleEl.textContent = title || '';
        if (poster) { player.poster = poster; } else { player.removeAttribute('poster'); }
        player.src = src;
        document.body.style.overflow = 'hidden';
        lightbox.showModal();
        player.play().catch(function () { /* lecture bloquée : le visiteur cliquera play */ });
    }

    lightbox.addEventListener('close', function () {
        player.pause();
        player.removeAttribute('src');
        player.load(); // libère le buffer
        document.body.style.overflow = '';
        if (lastTrigger) lastTrigger.focus();
    });

    document.querySelectorAll('.play-demo').forEach(function (btn) {
        btn.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            open(btn.dataset.video, btn.dataset.title, btn, btn.dataset.poster);
        });
    });

    lightbox.querySelectorAll('[data-close]').forEach(function (el) {
        el.addEventListener('click', function () { lightbox.close(); });
    });
})();
```

- [ ] **Step 6 : lancer, constater le vert**

Run : `node --test "tests/**/*.test.mjs"`
Expected : PASS sur tout.

- [ ] **Step 7 : vérification au clavier (critères 3.7)**

Page `/mesprojets` :
1. Mettre le focus sur le bouton « DÉMO VIDÉO » de Sniper (`find` puis `left_click` n'est pas le clavier : utiliser `javascript_tool` `document.querySelector('#sniper .play-demo').focus()`), puis `key Enter`. Vérifier `document.getElementById('video-lightbox').open === true` et `document.getElementById('video-lightbox').contains(document.activeElement)`.
2. `key Tab` huit fois en vérifiant après chaque appui que `activeElement` reste dans le dialog.
3. `key Escape` : `open === false`, `player.getAttribute('src') === null`, `document.body.style.overflow === ''`, `document.activeElement === document.querySelector('#sniper .play-demo')`.
4. Rouvrir, cliquer sur ×, mêmes vérifications. Rouvrir, cliquer sur le fond (coin haut gauche du dialog), mêmes vérifications.
5. Capture d'écran lightbox ouverte. Aucune erreur console.

- [ ] **Step 8 : commit**

```bash
git add mesprojets.html assets/css/projets.css assets/js/video-lightbox.js tests/lightbox.test.mjs
git commit -m "Lightbox vidéo en dialog modal : focus gardé, nettoyage à la fermeture"
```

---

### Task 9 : en-têtes de page, polices, canonical et og:url (spec 3.8)

**Files :**
- Create : `tests/head.test.mjs`
- Modify : `index.html`, `mesprojets.html`, `contact.html` (head), `assets/css/base.css:7`

- [ ] **Step 1 : écrire le test**

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAGES, loadPage, byTag, readText } from './helpers/html.mjs';

const CANON = {
    'index.html': 'https://madirayanportfolio.netlify.app/',
    'mesprojets.html': 'https://madirayanportfolio.netlify.app/mesprojets',
    'contact.html': 'https://madirayanportfolio.netlify.app/contact'
};
const FONT = 'https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;700&display=swap';

for (const page of PAGES) {
    const head = byTag(loadPage(page), 'head')[0];
    const links = byTag(head, 'link');

    test(`${page} : canonical et og:url en forme courte`, () => {
        assert.deepEqual(links.filter(l => l.attrs.rel === 'canonical').map(l => l.attrs.href), [CANON[page]]);
        assert.equal(byTag(head, 'meta').find(m => m.attrs.property === 'og:url')?.attrs.content, CANON[page]);
    });

    test(`${page} : police par <link>, après les deux preconnect`, () => {
        const a = links.findIndex(l => l.attrs.rel === 'preconnect' && l.attrs.href === 'https://fonts.googleapis.com');
        const b = links.findIndex(l => l.attrs.rel === 'preconnect' && l.attrs.href === 'https://fonts.gstatic.com' && 'crossorigin' in l.attrs);
        const c = links.findIndex(l => l.attrs.rel === 'stylesheet' && l.attrs.href === FONT);
        assert.ok(a >= 0 && b > a && c > b, `ordre ${a}, ${b}, ${c}`);
    });
}

test('base.css sans @import', () => {
    assert.doesNotMatch(readText('assets/css/base.css'), /@import/);
});
```

- [ ] **Step 2 : lancer, constater l'échec**

Run : `node --test tests/head.test.mjs`
Expected : FAIL sur les sept tests.

- [ ] **Step 3 : modifier les `<head>`**

Dans chaque page, juste avant `<link rel="stylesheet" href="assets/css/base.css">` :

```html
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;700&display=swap">
```

Juste après `<meta name="description" …>`, la canonical de la page :

```html
    <link rel="canonical" href="https://madirayanportfolio.netlify.app/">
```

(`/mesprojets` pour `mesprojets.html`, `/contact` pour `contact.html`.) Et `og:url` prend la même valeur : `https://madirayanportfolio.netlify.app/mesprojets` (au lieu de `…/mesprojets.html`) et `https://madirayanportfolio.netlify.app/contact` (au lieu de `…/contact.html`) ; l'accueil est déjà juste.

Supprimer la ligne 7 de `base.css` (`@import url(…)`) et la ligne vide qui suit.

- [ ] **Step 4 : lancer, constater le vert**

Run : `node --test "tests/**/*.test.mjs"`
Expected : PASS sur tout.

- [ ] **Step 5 : vérification**

Sur les trois pages : `getComputedStyle(document.querySelector('h1')).fontFamily` commence par `"Space Grotesk"` et `document.fonts.check('700 20px "Space Grotesk"')` vaut `true` après `await document.fonts.ready`. `read_network_requests` : la feuille Google Fonts est demandée par la page, pas par `base.css`.

- [ ] **Step 6 : commit**

```bash
git add index.html mesprojets.html contact.html assets/css/base.css tests/head.test.mjs
git commit -m "Polices en link avec preconnect, canonical et og:url en forme courte"
```

---

### Task 10 : ancres et focus sous la barre (spec 3.8)

**Files :**
- Create : `tests/anchors.test.mjs`
- Modify : `assets/css/base.css` (`:root` et `html`), `assets/js/ui.js` (bloc « Liseré »)

- [ ] **Step 1 : écrire le test**

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readText } from './helpers/html.mjs';
import { loadCSS, rulesFor } from './helpers/css.mjs';

test('base.css : hauteur de barre par défaut et marge de défilement', () => {
    const rules = loadCSS('assets/css/base.css');
    assert.ok(rulesFor(rules, ':root', { media: null }).some(r => r.decls['--header-h'] === '64px'));
    assert.ok(rulesFor(rules, 'html', { media: null }).some(r => r.decls['scroll-padding-top'] === 'calc(var(--header-h) + 12px)'));
});

test('ui.js publie la hauteur réelle de la barre', () => {
    const js = readText('assets/js/ui.js');
    assert.match(js, /new ResizeObserver\(/);
    assert.match(js, /setProperty\('--header-h'/);
});
```

- [ ] **Step 2 : lancer, constater l'échec**

Run : `node --test tests/anchors.test.mjs`
Expected : FAIL sur les deux tests.

- [ ] **Step 3 : CSS**

Dans `:root`, après `--ease: …;`, ajouter :

```css
    --header-h: 64px;   /* mesurée et mise à jour par ui.js */
```

Remplacer `html { scroll-behavior: smooth; }` par :

```css
/* Ancres, focus clavier et défilements de Dédale s'arrêtent sous la barre collante */
html { scroll-behavior: smooth; scroll-padding-top: calc(var(--header-h) + 12px); }
```

- [ ] **Step 4 : JS**

Dans `assets/js/ui.js`, remplacer le bloc « Liseré sous la barre au décollement » par :

```js
    // ─── Barre : liseré au décollement, hauteur publiée ───
    const header = document.querySelector('header');
    if (header) {
        const onScroll = () => header.classList.toggle('stuck', scrollY > 8);
        addEventListener('scroll', onScroll, { passive: true });
        onScroll();

        // --header-h sert à scroll-padding-top : la hauteur change
        // avec la largeur (barre sur deux lignes sans JS, polices).
        const publish = () => document.documentElement.style
            .setProperty('--header-h', `${Math.round(header.getBoundingClientRect().height)}px`);
        new ResizeObserver(publish).observe(header);
        publish();
    }
```

- [ ] **Step 5 : lancer, constater le vert**

Run : `node --test "tests/**/*.test.mjs"`
Expected : PASS sur tout.

- [ ] **Step 6 : vérification**

`navigate` vers `http://localhost:4173/mesprojets#battle`, puis :

```js
(() => {
  const h = document.querySelector('header').getBoundingClientRect().height;
  const top = document.getElementById('battle').getBoundingClientRect().top;
  return { h, varH: getComputedStyle(document.documentElement).getPropertyValue('--header-h'), top };
})()
```

Expected : `varH` vaut `${Math.round(h)}px` et `top` vaut environ `h + 12` (à 2 px près). Même contrôle à 375 px de large.

- [ ] **Step 7 : commit**

```bash
git add assets/css/base.css assets/js/ui.js tests/anchors.test.mjs
git commit -m "Ancres et focus arrêtés sous la barre, hauteur mesurée"
```

---

### Task 11 : avatar en WebP 84×84 (spec 3.8)

Aucun encodeur WebP sous Node ni dans Windows : la conversion passe par le canevas du navigateur intégré, qui rend le résultat en base64, écrit ensuite par Node. Rien n'est téléchargé.

**Files :**
- Create : `tests/helpers/webp.mjs`, `tests/avatar.test.mjs`, `assets/img/avatar.webp`
- Modify : `index.html:69`
- Delete : `assets/img/bien recadré.PNG`

**Interfaces :**
- Produces : `webpSize(buf: Buffer): { width, height }` (blocs `VP8 `, `VP8L`, `VP8X`), réutilisé au lot 2 pour les vignettes.

- [ ] **Step 1 : écrire le test**

`tests/helpers/webp.mjs` :

```js
// Dimensions d'un WebP, lues dans l'en-tête (lossy, lossless, étendu).
export function webpSize(buf) {
    if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') throw new Error('pas un WebP');
    const chunk = buf.toString('ascii', 12, 16);
    if (chunk === 'VP8 ') return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
    if (chunk === 'VP8L') {
        const bits = buf.readUInt32LE(21);
        return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
    if (chunk === 'VP8X') return { width: buf.readUIntLE(24, 3) + 1, height: buf.readUIntLE(27, 3) + 1 };
    throw new Error(`bloc WebP inconnu : ${chunk}`);
}
```

`tests/avatar.test.mjs` :

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ROOT, loadPage, byClass, fileExists } from './helpers/html.mjs';
import { webpSize } from './helpers/webp.mjs';

test('témoin : webpSize refuse un PNG et lit un en-tête VP8X', () => {
    assert.throws(() => webpSize(readFileSync(new URL('assets/img/og-banner.png', ROOT))), /pas un WebP/);
    const vp8x = Buffer.alloc(30);
    vp8x.write('RIFF', 0); vp8x.write('WEBP', 8); vp8x.write('VP8X', 12);
    vp8x.writeUIntLE(83, 24, 3); vp8x.writeUIntLE(83, 27, 3);
    assert.deepEqual(webpSize(vp8x), { width: 84, height: 84 });
});

test('avatar en WebP 84×84, 15 Ko au plus', () => {
    const buf = readFileSync(new URL('assets/img/avatar.webp', ROOT));
    assert.deepEqual(webpSize(buf), { width: 84, height: 84 });
    assert.ok(buf.length <= 15 * 1024, `${buf.length} octets`);
});

test('carte profil : avatar.webp affiché en 42 px', () => {
    const img = byClass(loadPage('index.html'), 'avatar')[0];
    assert.equal(img.attrs.src, 'assets/img/avatar.webp');
    assert.equal(img.attrs.width, '42');
    assert.equal(img.attrs.height, '42');
});

test('ancien PNG de 178 Ko supprimé', () => {
    assert.equal(fileExists('assets/img/bien recadré.PNG'), false);
});
```

- [ ] **Step 2 : lancer, constater l'échec**

Run : `node --test tests/avatar.test.mjs`
Expected : le témoin passe, les trois autres échouent (`ENOENT` sur `avatar.webp`).

- [ ] **Step 3 : produire l'avatar**

Serveur `portfolio` lancé, n'importe quelle page ouverte. `javascript_tool` (carré central de 360 px, comme le `object-fit: cover` actuel ; réduction en deux passes pour la netteté) :

```js
const img = new Image();
img.src = '/assets/img/' + encodeURIComponent('bien recadré.PNG');
await img.decode();
const s = Math.min(img.naturalWidth, img.naturalHeight);
const sx = (img.naturalWidth - s) / 2, sy = (img.naturalHeight - s) / 2;
const mid = new OffscreenCanvas(168, 168);
const g1 = mid.getContext('2d');
g1.imageSmoothingQuality = 'high';
g1.drawImage(img, sx, sy, s, s, 0, 0, 168, 168);
const out = new OffscreenCanvas(84, 84);
const g2 = out.getContext('2d');
g2.imageSmoothingQuality = 'high';
g2.drawImage(mid, 0, 0, 84, 84);
const bytes = new Uint8Array(await (await out.convertToBlob({ type: 'image/webp', quality: 0.9 })).arrayBuffer());
let bin = '';
for (const b of bytes) bin += String.fromCharCode(b);
btoa(bin)
```

Écrire le résultat (chaîne base64 renvoyée) dans le fichier :

```bash
node -e "require('fs').writeFileSync('assets/img/avatar.webp', Buffer.from(process.argv[1], 'base64'))" "<chaîne base64>"
```

- [ ] **Step 4 : brancher et supprimer l'ancien fichier**

`index.html:69` : `src="assets/img/bien recadré.PNG"` devient `src="assets/img/avatar.webp"`.

```bash
git rm "assets/img/bien recadré.PNG"
```

- [ ] **Step 5 : lancer, constater le vert**

Run : `node --test "tests/**/*.test.mjs"`
Expected : PASS sur tout.

- [ ] **Step 6 : vérification visuelle**

Accueil à 1440 px : `zoom` sur la carte profil, l'avatar est net et cadré comme avant ; `document.querySelector('.avatar').naturalWidth === 84`.

- [ ] **Step 7 : commit**

```bash
git add assets/img/avatar.webp index.html tests/helpers/webp.mjs tests/avatar.test.mjs
git commit -m "Avatar en WebP 84×84 au lieu d'un PNG de 178 Ko"
```

---

### Task 12 : publication, CV, `_redirects`, `_config.yml` et page 404 (spec 3.8)

**Files :**
- Create : `_redirects`, `_config.yml`, `404.html`, `tests/publish.test.mjs`
- Modify : `index.html:52`, `contact.html:96`, `proto/accueil.html` (lien CV), `.gitignore` inchangé
- Rename : `assets/cv/cv pour alternance de Rayan.pdf` → `assets/cv/Rayan-Madi-CV-alternance.pdf`
- Delete : `assets/cv/CV-Rayan-Madi.pdf`

**Interfaces :**
- Consumes : `parseRedirects`, `createSiteServer` (tâche 1), `localRefs` (tâche 1).

- [ ] **Step 1 : écrire le test**

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { PAGES, ROOT, loadPage, byTag, readText, fileExists, localRefs } from './helpers/html.mjs';
import { parseRedirects, createSiteServer } from '../tools/serve.mjs';

const CV = 'assets/cv/Rayan-Madi-CV-alternance.pdf';
const OLD_CV = ['/assets/cv/cv%20pour%20alternance%20de%20Rayan.pdf', '/assets/cv/CV-Rayan-Madi.pdf'];
const PRIVATE = ['/docs/*', '/proto/*', '/tests/*', '/tools/*', '/README.md', '/_config.yml'];

test('CV servi sous son nouveau nom, enregistré sous le même nom', () => {
    assert.ok(fileExists(CV));
    for (const page of PAGES) {
        for (const a of byTag(loadPage(page), 'a').filter(a => (a.attrs.href ?? '').startsWith('assets/cv/'))) {
            assert.equal(a.attrs.href, CV, page);
            assert.equal(a.attrs.download, '', `${page} : download sans valeur`);
        }
    }
});

test('anciens fichiers du CV supprimés', () => {
    assert.equal(fileExists('assets/cv/cv pour alternance de Rayan.pdf'), false);
    assert.equal(fileExists('assets/cv/CV-Rayan-Madi.pdf'), false);
});

test('_redirects : anciens CV en 301 forcé vers le nouveau', () => {
    const rules = parseRedirects(readText('_redirects'));
    for (const old of OLD_CV) {
        assert.ok(rules.some(r => r.from === old && r.to === `/${CV}` && r.status === 301 && r.force), old);
    }
});

test('_redirects : fichiers de travail en 404 forcé', () => {
    const rules = parseRedirects(readText('_redirects'));
    for (const path of PRIVATE) {
        assert.ok(rules.some(r => r.from === path && r.to === '/404.html' && r.status === 404 && r.force), path);
    }
});

test('_config.yml : Jekyll exclut les fichiers de travail', () => {
    // \r? : avec core.autocrlf=true, un checkout Windows peut rendre des fins de ligne CRLF
    assert.match(readText('_config.yml'), /^exclude: \[docs, proto, tests, tools, README\.md\]\r?$/m);
});

test('404.html autonome : aucune ressource locale, noindex, ni canonical ni script', () => {
    const doc = loadPage('404.html');
    assert.deepEqual(localRefs(doc), []);
    assert.ok(byTag(doc, 'meta').some(m => m.attrs.name === 'robots' && m.attrs.content === 'noindex'));
    assert.equal(byTag(doc, 'link').filter(l => l.attrs.rel === 'canonical').length, 0);
    assert.equal(byTag(doc, 'script').length, 0);
    assert.ok(byTag(doc, 'a').some(a => a.attrs.href === 'https://madirayanportfolio.netlify.app/'));
});

test('serveur local sur le dépôt réel : règles appliquées', async () => {
    const server = createSiteServer({ root: fileURLToPath(ROOT) });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${server.address().port}`;
    try {
        for (const path of ['/docs/superpowers/specs/2026-10-07-refonte-portfolio-design.md', '/proto/accueil.html',
            '/README.md', '/_config.yml', '/tests/publish.test.mjs', '/tools/serve.mjs', '/nimporte-quoi']) {
            assert.equal((await fetch(base + path)).status, 404, path);
        }
        for (const path of ['/index.html', '/assets/css/base.css', '/mesprojets', '/contact', `/${CV}`]) {
            assert.equal((await fetch(base + path)).status, 200, path);
        }
        for (const old of OLD_CV) {
            const r = await fetch(base + old, { redirect: 'manual' });
            assert.equal(r.status, 301, old);
            assert.equal(r.headers.get('location'), `/${CV}`);
        }
    } finally {
        server.closeAllConnections();
        server.close();
    }
});
```

- [ ] **Step 2 : lancer, constater l'échec**

Run : `node --test tests/publish.test.mjs`
Expected : FAIL sur les sept tests.

- [ ] **Step 3 : CV**

```bash
git mv "assets/cv/cv pour alternance de Rayan.pdf" assets/cv/Rayan-Madi-CV-alternance.pdf
git rm assets/cv/CV-Rayan-Madi.pdf
```

`index.html:52` et `contact.html:96` : `href="assets/cv/cv pour alternance de Rayan.pdf"` devient `href="assets/cv/Rayan-Madi-CV-alternance.pdf"` (`download` reste sans valeur). Dans `proto/accueil.html`, `../assets/cv/CV-Rayan-Madi.pdf` devient `../assets/cv/Rayan-Madi-CV-alternance.pdf` (lien du prototype, non publié, pour qu'il ne pointe pas dans le vide).

- [ ] **Step 4 : `_redirects`**

```text
# Fichiers de travail : jamais servis. Règles forcées (!), sinon
# Netlify sert quand même un fichier qui existe.
/docs/*        /404.html  404!
/proto/*       /404.html  404!
/tests/*       /404.html  404!
/tools/*       /404.html  404!
/README.md     /404.html  404!
/_config.yml   /404.html  404!

# Anciens chemins du CV, tous deux publics un temps
/assets/cv/cv%20pour%20alternance%20de%20Rayan.pdf  /assets/cv/Rayan-Madi-CV-alternance.pdf  301!
/assets/cv/CV-Rayan-Madi.pdf                         /assets/cv/Rayan-Madi-CV-alternance.pdf  301!
```

- [ ] **Step 5 : `_config.yml`**

```yaml
# GitHub Pages (miroir, build Jekyll) : fichiers de travail exclus.
# Les fichiers qui commencent par _ (dont _redirects) ne sont pas publiés.
exclude: [docs, proto, tests, tools, README.md]
```

- [ ] **Step 6 : `404.html`**

Autonome : servie à n'importe quelle profondeur d'URL (et le miroir est sous un sous-chemin), donc CSS en ligne, favicon en `data:`, lien absolu. Couleurs de l'identité actuelle (`#f43f6e`) ; le lot 3 la passera à `#f5436f` avec les autres couleurs codées en dur.

```html
<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="robots" content="noindex">
    <title>Page introuvable | Rayan Madi</title>
    <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%2314171c'/%3E%3Crect x='23' y='23' width='18' height='18' rx='3' fill='%23f43f6e'/%3E%3C/svg%3E">
    <style>
        *, *::before, *::after { box-sizing: border-box; }
        html { color-scheme: dark; }
        body {
            margin: 0;
            min-height: 100vh;
            display: grid;
            place-items: center;
            padding: 24px;
            background: #14171c;
            color: #e6e9ee;
            font: 15px/1.6 system-ui, -apple-system, 'Segoe UI', sans-serif;
        }
        main { max-width: 34rem; }
        .code {
            margin: 0 0 12px;
            font: 600 12px/1 ui-monospace, 'SF Mono', Menlo, Consolas, monospace;
            letter-spacing: .16em;
            color: #f43f6e;
        }
        h1 { margin: 0 0 10px; font-size: clamp(26px, 6vw, 36px); line-height: 1.15; letter-spacing: -.025em; }
        p { margin: 0 0 24px; color: #8b95a3; }
        a {
            display: inline-block;
            padding: 12px 19px;
            border-radius: 9px;
            background: #f43f6e;
            color: #14171c;
            font-weight: 600;
            text-decoration: none;
        }
        a:focus-visible { outline: 2px solid #e6e9ee; outline-offset: 2px; }
    </style>
</head>
<body>
    <main>
        <p class="code">ERREUR 404</p>
        <h1>Cette page n'existe pas.</h1>
        <p>Le lien est peut-être ancien, ou l'adresse mal recopiée.</p>
        <a href="https://madirayanportfolio.netlify.app/">Retour à l'accueil</a>
    </main>
</body>
</html>
```

- [ ] **Step 7 : lancer, constater le vert**

Run : `node --test "tests/**/*.test.mjs"`
Expected : PASS sur tout (`links.test.mjs` couvre maintenant `404.html` aussi).

- [ ] **Step 8 : vérification**

`navigate` vers `http://localhost:4173/nimporte/ou/profond` : la page 404 s'affiche, centrée, à 375 et 1440 px ; aucune requête locale dans `read_network_requests`. Cliquer « Télécharger mon CV » sur l'accueil : la requête vise `Rayan-Madi-CV-alternance.pdf` et répond 200.

- [ ] **Step 9 : commit**

```bash
git add _redirects _config.yml 404.html index.html contact.html proto/accueil.html assets/cv tests/publish.test.mjs
git commit -m "CV renommé avec redirections, fichiers de travail non publiés, page 404 autonome"
```

---

### Task 13 : Three.js minifié (spec 3.8), avec l'accord de Rayan

**Files :**
- Create : `assets/vendor/three.module.min.js`
- Modify : `assets/js/scene.js:10`, `tests/scene.test.mjs`
- Delete : `assets/vendor/three.module.js`

- [ ] **Step 1 : demander l'accord, une question**

Message à Rayan : « Je télécharge `three.module.min.js` r169, fichier officiel du paquet npm `three@0.169.0`, depuis `https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.min.js` (environ 0,7 Mo, remplace les 1,3 Mo du fichier actuel). D'accord ? » Ne rien télécharger sans un oui explicite. En cas de refus, sauter cette tâche et le noter au bilan.

- [ ] **Step 2 : écrire le test**

Ajouter à `tests/scene.test.mjs` :

```js
test('scene.js charge Three.js minifié, r169, autonome', () => {
    assert.match(readText('assets/js/scene.js'), /from '\.\.\/vendor\/three\.module\.min\.js';/);
    const lib = readText('assets/vendor/three.module.min.js');
    assert.match(lib, /REVISION\s*=\s*"169"|REVISION\s*=\s*'169'/);
    assert.doesNotMatch(lib, /\bfrom\s*["']\.\//, 'le fichier ne doit rien importer');
});
```

Run : `node --test tests/scene.test.mjs` → FAIL (`ENOENT`).

- [ ] **Step 3 : télécharger (après le oui)**

```bash
curl -fsSL -o assets/vendor/three.module.min.js https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.min.js
```

Contrôler : taille entre 500 et 900 Ko, en-tête `@license … Three.js Authors`.

- [ ] **Step 4 : brancher, supprimer l'ancien**

`assets/js/scene.js:10` : `import * as THREE from '../vendor/three.module.js';` devient `import * as THREE from '../vendor/three.module.min.js';`.

```bash
git rm assets/vendor/three.module.js
```

- [ ] **Step 5 : lancer, constater le vert**

Run : `node --test "tests/**/*.test.mjs"`
Expected : PASS sur tout (`links.test.mjs` vérifie l'import).

- [ ] **Step 6 : vérification**

Accueil, Projets, Contact : aucune erreur console, la galaxie se dessine (capture), `read_network_requests` montre `three.module.min.js` en 200.

- [ ] **Step 7 : commit**

```bash
git add assets/vendor/three.module.min.js assets/js/scene.js tests/scene.test.mjs
git commit -m "Three.js r169 minifié : 1,3 Mo en moins à télécharger"
```

---

### Task 14 : README (spec 3.8)

**Files :**
- Create : `tests/readme.test.mjs`
- Modify : `README.md`

- [ ] **Step 1 : écrire le test**

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readText } from './helpers/html.mjs';

test('README : lien du site, lancement local, commande de test, sans tiret cadratin', () => {
    const md = readText('README.md');
    assert.match(md, /https:\/\/madirayanportfolio\.netlify\.app\//);
    assert.match(md, /node tools\/serve\.mjs/);
    assert.match(md, /node --test "tests\/\*\*\/\*\.test\.mjs"/);
    assert.doesNotMatch(md, /—/);
});
```

Run : `node --test tests/readme.test.mjs` → FAIL.

- [ ] **Step 2 : réécrire `README.md`**

````markdown
# Portfolio de Rayan Madi

Site personnel : projets, parcours et contact. Développeur full-stack à Paris,
en recherche d'alternance 2026-2027.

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

## Organisation

- `index.html`, `mesprojets.html`, `contact.html`, `404.html` : les pages.
- `assets/` : styles, scripts, images, vidéos et CV.
- `tools/` : serveur de développement et captures d'écran.
- `tests/` : tests automatiques, Node seul.
- `docs/` et `proto/` : conception et prototypes, non publiés.
````

- [ ] **Step 3 : lancer, constater le vert, commit**

Run : `node --test "tests/**/*.test.mjs"` → PASS sur tout.

```bash
git add README.md tests/readme.test.mjs
git commit -m "README réécrit : stack réelle, lancement local, tests"
```

---

### Task 15 : vérification complète et validation par Rayan (spec 8.2, 8.3)

**Files :** aucun nouveau. `.captures/apres/` (ignoré par git).

- [ ] **Step 1 : suite complète**

Run : `node --test "tests/**/*.test.mjs"`
Expected : PASS, 0 échec. Copier le résumé (`# tests`, `# pass`, `# fail`).

- [ ] **Step 2 : contrôle aux quatre largeurs**

Pour chaque largeur (375, 768, 1024, 1440, avec `resize_window`) et chaque page (`/`, `/mesprojets`, `/contact`) :

```js
({ debordement: document.documentElement.scrollWidth > document.documentElement.clientWidth })
```

Expected : `false` partout. `read_console_messages { onlyErrors: true }` : vide.

- [ ] **Step 3 : critères de la spec, un par un**

Rejouer, en notant le résultat de chacun : 3.1 (tâche 3, step 9), 3.2 (tâche 4, step 5), 3.3 (tâche 5, step 6), 3.5 (tâche 6, step 5), 3.6 (tâche 7, step 8), 3.7 (tâche 8, step 7), ancres (tâche 10, step 6), avatar (tâche 11, step 6), 404 et CV (tâche 12, step 8), Three.js (tâche 13, step 6). Puis `resize_window { preset: "desktop" }`.

- [ ] **Step 4 : skills de fin**

`superpowers:verification-before-completion`, puis `superpowers:requesting-code-review` sur le diff `main...refonte-2026-10` du lot ; traiter les retours (skill `superpowers:receiving-code-review`), relancer la suite.

- [ ] **Step 5 : captures « après »**

Serveur `portfolio` lancé :

Run : `node tools/capture.mjs --serie http://127.0.0.1:4173/ .captures/apres`
Expected : 12 lignes `… ok`.

Regarder chaque paire avant/après (`Read`). Envoyer à Rayan (`SendUserFile`) au moins `accueil`, `projets` et `contact` en 375 et en 1440, avant et après, avec une légende par paire qui dit ce qui a changé et pourquoi (la plupart des changements du lot 1 sont invisibles : apparition, menu, lightbox, toucher).

- [ ] **Step 6 : essai sur son téléphone**

Proposer à Rayan d'essayer sur son vrai téléphone avant la mise en ligne : lancer le serveur ouvert au réseau local, `HOST=0.0.0.0 node tools/serve.mjs` (Windows peut demander d'autoriser Node dans le pare-feu, c'est à lui de l'accepter), et lui donner l'adresse `http://<IP du PC>:4173/` (IP lue avec `ipconfig`). Points à essayer : menu, glisser vertical sur la galaxie (la page défile), glisser horizontal (la galaxie tourne), lightbox vidéo.

- [ ] **Step 7 : bilan et demande d'accord**

Bilan à Rayan : tests (chiffres), critères vérifiés (liste), ce qui n'a pas pu l'être ici et pourquoi, commits du lot. Puis une seule question : « Je pousse le lot 1 sur `main` (mise en ligne Netlify) ? » Ne rien pousser sans un oui explicite. Après le oui : `git push origin refonte-2026-10:main` (avance rapide uniquement, jamais de force-push ; si `main` a divergé, s'arrêter et demander), puis les contrôles `curl` de la spec 8.4 une fois Netlify et GitHub Pages déployés.
