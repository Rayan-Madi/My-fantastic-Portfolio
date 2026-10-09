import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PAGES, ROOT, parseHTML, loadPage, byTag, descendants, text, readText, fileExists, localRefs } from './helpers/html.mjs';
import { parseCSS } from './helpers/css.mjs';
import { cascaded, matches } from './helpers/cascade.mjs';
import { parseRedirects, createSiteServer } from '../tools/serve.mjs';

const CV = 'assets/cv/Rayan-Madi-CV-alternance.pdf';
const OLD_CV = ['/assets/cv/cv%20pour%20alternance%20de%20Rayan.pdf', '/assets/cv/CV-Rayan-Madi.pdf'];
const PRIVATE = ['/docs/*', '/proto/*', '/tests/*', '/tools/*', '/README.md', '/_config.yml', '/package.json', '/package-lock.json'];
const PROTOS = readdirSync(new URL('proto/', ROOT)).filter(f => f.endsWith('.html')).map(f => `proto/${f}`);
const WITH_CV = ['index.html', 'contact.html'];

// Fins de ligne d'un checkout : LF, ou CRLF comme les écrit Git sous Windows
// avec core.autocrlf=true (pas de .gitattributes). Chaque témoin tourne sur
// les deux, quel que soit le checkout de la machine.
const EOL = { LF: s => s.replace(/\r\n/g, '\n'), CRLF: s => s.replace(/\r?\n/g, '\r\n') };

// Remplace l'unique occurrence de `from` dans le texte d'un fichier (témoins),
// fichier relu avec les fins de ligne `eol`. Dans un fichier en CRLF, motif et
// remplacement écrits en LF passent en CRLF : le témoin pose son défaut avec
// les fins de ligne du fichier. Un CRLF voulu dans `to` reste tel quel.
function swap(rel, from, to, eol) {
    const src = EOL[eol](readText(rel));
    const native = src.includes('\r\n') ? EOL.CRLF : s => s;
    assert.equal(src.split(native(from)).length, 2, `${rel} : motif du témoin absent ou répété`);
    return src.replace(native(from), () => native(to));
}

/* ─── CV ───────────────────────────────────────────────── */

// Liens qui mènent dans assets/cv/, résolus depuis le dossier de la page
// comme le fait le navigateur (« ./ », « ../ » et « / » compris), sur les
// pages publiées et les prototypes. Problèmes : lien absent d'une page qui
// doit l'avoir, href autre que le nouveau nom en relatif, download avec une
// valeur ou absent. `src` substitue le texte d'une page (témoins).
function cvProblems(src = {}) {
    const problems = [];
    for (const page of [...PAGES, ...PROTOS]) {
        const links = byTag(parseHTML(src[page] ?? readText(page)), 'a').filter(a => a.attrs.href !== undefined
            && new URL(a.attrs.href, `https://site.test/${page}`).pathname.startsWith('/assets/cv/'));
        if (WITH_CV.includes(page) && links.length === 0) problems.push(`${page} : lien du CV absent`);
        const expected = page.startsWith('proto/') ? `../${CV}` : CV;
        for (const a of links) {
            if (a.attrs.href !== expected) problems.push(`${page} : href="${a.attrs.href}"`);
            if (a.attrs.download !== '') problems.push(`${page} : download${a.attrs.download === undefined ? ' absent' : `="${a.attrs.download}"`}`);
        }
    }
    return problems;
}

test('CV servi sous son nouveau nom, enregistré sous le même nom', () => {
    assert.ok(fileExists(CV));
    assert.deepEqual(cvProblems(), []);
});

// Témoins : chaque défaut, posé dans le texte d'une page, est signalé.
for (const [name, page, from, to, expected] of [
    ['prototype remis sur l\'ancien CV supprimé', 'proto/accueil.html', `../${CV}`, '../assets/cv/CV-Rayan-Madi.pdf',
        ['proto/accueil.html : href="../assets/cv/CV-Rayan-Madi.pdf"']],
    ['lien du CV retiré de l\'accueil', 'index.html', `<a href="${CV}" class="btn btn-ghost" download>`, '<a href="contact.html" class="btn btn-ghost">',
        ['index.html : lien du CV absent']],
    ['lien en « ./ » avec download="cv.pdf"', 'contact.html', `<a href="${CV}" class="btn btn-ghost" download>`,
        `<a href="./${CV}" class="btn btn-ghost" download="cv.pdf">`,
        [`contact.html : href="./${CV}"`, 'contact.html : download="cv.pdf"']]
]) {
    for (const eol of Object.keys(EOL)) test(`témoin CV : ${name} (${eol}), est signalé`, () => {
        assert.deepEqual(cvProblems({ [page]: swap(page, from, to, eol) }), expected);
    });
}

test('anciens fichiers du CV supprimés', () => {
    assert.equal(fileExists('assets/cv/cv pour alternance de Rayan.pdf'), false);
    assert.equal(fileExists('assets/cv/CV-Rayan-Madi.pdf'), false);
});

/* ─── _redirects ───────────────────────────────────────── */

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

/* ─── _config.yml ──────────────────────────────────────── */

const scalar = s => /^(['"])(.*)\1$/.exec(s)?.[2] ?? s;

// _config.yml lu comme Jekyll (Psych) le voit, pour le seul sous-ensemble
// utilisé : « clé: valeur » au premier niveau, liste en ligne [a, b] ou
// items « - a » sous « clé: », commentaires #, fins de ligne CRLF. Une clé
// en double garde sa dernière valeur. Toute autre syntaxe lève une erreur.
function readYAML(src) {
    const out = {};
    let open = null;
    for (const raw of src.split(/\r?\n/)) {
        const line = raw.replace(/(^|\s)#.*$/, '').trimEnd();
        if (!line.trim()) continue;
        const item = /^\s*-\s+(.+)$/.exec(line);
        if (item && open) { out[open].push(scalar(item[1].trim())); continue; }
        const kv = /^([A-Za-z_][\w-]*):(?:\s+(.*))?$/.exec(line);
        if (!kv) throw new Error(`YAML non géré : ${raw}`);
        const [, key, value = ''] = kv;
        open = value === '' ? key : null;
        out[key] = value === '' ? []
            : /^\[.*\]$/.test(value) ? value.slice(1, -1).split(',').map(s => s.trim()).filter(Boolean).map(scalar)
                : scalar(value);
    }
    return out;
}

// Ce que Jekyll écarte : exclude, moins ce que include réintroduit
// (une entrée à la fois dans les deux est publiée).
function jekyllExcluded(src) {
    const config = readYAML(src);
    const include = [].concat(config.include ?? []);
    return [].concat(config.exclude ?? []).filter(e => !include.includes(e));
}

const EXCLUDED = ['docs', 'proto', 'tests', 'tools', 'README.md', 'package.json'];
const EXCLUDE_LINE = 'exclude: [docs, proto, tests, tools, README.md, package.json]';

test('_config.yml : Jekyll exclut les fichiers de travail', () => {
    assert.deepEqual(jekyllExcluded(readText('_config.yml')), EXCLUDED);
});

for (const [name, to, expected] of [
    ['tools retiré de exclude', 'exclude: [docs, proto, tests, README.md, package.json]', ['docs', 'proto', 'tests', 'README.md', 'package.json']],
    ['package.json retiré de exclude', 'exclude: [docs, proto, tests, tools, README.md]', ['docs', 'proto', 'tests', 'tools', 'README.md']],
    ['clé exclude répétée, vide la seconde fois', `${EXCLUDE_LINE}\nexclude: []`, []],
    ['docs réintroduit par include', `${EXCLUDE_LINE}\ninclude: [docs]`, ['proto', 'tests', 'tools', 'README.md', 'package.json']]
]) {
    for (const eol of Object.keys(EOL)) test(`témoin _config.yml : ${name} (${eol}), est signalé`, () => {
        assert.deepEqual(jekyllExcluded(swap('_config.yml', EXCLUDE_LINE, to, eol)), expected);
    });
}

// Contre-témoins : la lecture suit la valeur, pas l'écriture.
for (const [name, to] of [
    ['même liste en items « - », guillemets et CRLF', `exclude:\r\n  - docs\r\n  - 'proto'\r\n  - "tests"\r\n  - tools\r\n  - README.md\r\n  - package.json\r\n`],
    ['exclude vide en commentaire', `${EXCLUDE_LINE}\n# exclude: []`]
]) {
    for (const eol of Object.keys(EOL)) test(`contre-témoin _config.yml : ${name} (${eol}), accepté`, () => {
        assert.deepEqual(jekyllExcluded(swap('_config.yml', EXCLUDE_LINE, to, eol)), EXCLUDED);
    });
}

/* ─── 404.html ─────────────────────────────────────────── */

test('404.html autonome : aucune ressource locale, noindex, ni canonical ni script', () => {
    const doc = loadPage('404.html');
    assert.deepEqual(localRefs(doc), []);
    assert.ok(byTag(doc, 'meta').some(m => m.attrs.name === 'robots' && m.attrs.content === 'noindex'));
    assert.equal(byTag(doc, 'link').filter(l => l.attrs.rel === 'canonical').length, 0);
    assert.equal(byTag(doc, 'script').length, 0);
    assert.ok(byTag(doc, 'a').some(a => a.attrs.href === 'https://madirayanportfolio.netlify.app/'));
});

// srcset : candidats « url descripteur » séparés par des virgules ; une
// adresse data: peut elle-même contenir des virgules.
function srcsetURLs(value) {
    const urls = [];
    let expectURL = true;
    for (const tok of value.trim().split(/\s+/).filter(Boolean)) {
        if (expectURL || tok.startsWith(',')) {
            const url = tok.replace(/^,+|,+$/g, '');
            if (url) urls.push(url);
            expectURL = tok.endsWith(',') || !url;
        } else if (tok.endsWith(',')) expectURL = true;
    }
    return urls;
}

const CSS_URL = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]*))\s*\)|@import\s+(?:"([^"]*)"|'([^']*)')/gi;
const cssURLs = css => [...css.matchAll(CSS_URL)].map(m => m.slice(1).find(v => v !== undefined));

// Ce que le navigateur va chercher de lui-même pour afficher la page :
// href des <link>, src/srcset/poster des médias, data des <object>,
// url() et @import des blocs <style> et des attributs style. Les liens
// <a> ne sont pas chargés.
function loadedURLs(doc) {
    const urls = [];
    for (const el of descendants(doc)) {
        if (el.tag === 'link' && el.attrs.href !== undefined) urls.push(el.attrs.href);
        if (el.tag === 'object' && el.attrs.data !== undefined) urls.push(el.attrs.data);
        for (const attr of ['src', 'poster', 'data-video', 'data-poster']) if (el.attrs[attr] !== undefined) urls.push(el.attrs[attr]);
        for (const attr of ['srcset', 'imagesrcset']) if (el.attrs[attr] !== undefined) urls.push(...srcsetURLs(el.attrs[attr]));
        if (el.tag === 'style') urls.push(...cssURLs(text(el)));
        if (el.attrs.style !== undefined) urls.push(...cssURLs(el.attrs.style));
    }
    return urls;
}

const notInline = src => loadedURLs(parseHTML(src)).filter(u => !/^data:/i.test(u));

test('404.html autonome : tout ce que la page charge est en ligne (data:)', () => {
    assert.deepEqual(notInline(readText('404.html')), []);
});

// Contre-témoin : l'icône en data: est bien vue (le relevé n'est pas vide).
test('contre-témoin 404 : l\'icône data: est relevée et acceptée', () => {
    const urls = loadedURLs(loadPage('404.html'));
    assert.equal(urls.length, 1);
    assert.match(urls[0], /^data:image\/svg\+xml,/);
});

const FONT = 'https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;700&display=swap';
const ICON = '<link rel="icon" href="data:image/svg+xml,';
for (const [name, from, to, expected] of [
    ['feuille externe par <link>', ICON, `<link rel="stylesheet" href="${FONT}">\n    ${ICON}`, [FONT]],
    ['feuille externe par @import', '<style>\n', `<style>\n        @import url("${FONT}");\n`, [FONT]],
    ['icône en fichier local', /href="data:image\/svg\+xml,[^"]*"/.exec(readText('404.html'))[0], 'href="assets/img/favicon.svg"',
        ['assets/img/favicon.svg']],
    ['image locale par srcset', '<main>\n', '<main>\n        <img srcset="assets/img/avatar.webp 1x, data:image/png;base64,AA== 2x" alt="">\n',
        ['assets/img/avatar.webp']],
    ['url() locale dans <style>', 'main { max-width: 34rem; }', 'main { max-width: 34rem; cursor: url(assets/img/favicon.svg), auto; }',
        ['assets/img/favicon.svg']],
    ['url() locale dans un attribut style', '<main>', '<main style="background-image: url(\'assets/img/avatar.webp\')">',
        ['assets/img/avatar.webp']]
]) {
    for (const eol of Object.keys(EOL)) test(`témoin 404 : ${name} (${eol}), est signalé`, () => {
        assert.deepEqual(notInline(swap('404.html', from, to, eol)), expected);
    });
}

// Contraste WCAG 2.x, sans arrondi.
const channel = c => (c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
function luminance(color) {
    const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color);
    if (!m) throw new Error(`couleur non gérée : ${color}`);
    const n = parseInt(m[1].length === 3 ? [...m[1]].map(c => c + c).join('') : m[1], 16);
    return 0.2126 * channel(n >> 16 & 255) + 0.7152 * channel(n >> 8 & 255) + 0.0722 * channel(n & 255);
}
const contrast = (a, b) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
};

const label = el => el.tag + (el.attrs.class ? `.${el.attrs.class.trim().split(/\s+/).join('.')}` : '');

// Contrastes de la page, calculés par la cascade sur ses blocs <style> :
// chaque élément du <body> qui porte du texte (couleur héritée du premier
// ancêtre qui la fixe, sur le fond du premier ancêtre qui en pose un),
// seuil 4,5:1 ; chaque contour :focus-visible sur le fond qui l'entoure,
// seuil 3:1 (non-texte, WCAG 1.4.11).
function contrasts(src) {
    const doc = parseHTML(src);
    const rules = byTag(doc, 'style').flatMap(s => parseCSS(text(s)));
    const body = byTag(doc, 'body')[0];
    const out = [];
    for (const width of [375, 1440]) {
        const env = { width };
        const up = function* (el) { for (let n = el; n && n.tag !== '#root'; n = n.parent) yield n; };
        const color = el => {
            for (const n of up(el)) { const v = cascaded(rules, n, 'color', env); if (v !== undefined) return v; }
            throw new Error(`couleur non fixée : ${label(el)}`);
        };
        const backdrop = el => {
            for (const n of up(el)) {
                const c = cascaded(rules, n, 'background-color', env), b = cascaded(rules, n, 'background', env);
                if (c !== undefined && b !== undefined) throw new Error(`fond non géré (background et background-color) : ${label(n)}`);
                const v = c ?? b;
                if (v !== undefined && !/^(transparent|none)$/i.test(v)) return v;
            }
            throw new Error(`fond non fixé : ${label(el)}`);
        };
        for (const el of [body, ...descendants(body)].filter(n => n.children.some(c => c.tag === '#text' && c.text.trim()))) {
            out.push({ what: `${label(el)} à ${width}px`, ratio: contrast(color(el), backdrop(el)), min: 4.5 });
        }
        for (const rule of rules) {
            for (const sel of rule.selectors.filter(s => s.endsWith(':focus-visible'))) {
                const decl = rule.decls['outline-color'] ?? rule.decls.outline;
                if (decl === undefined) continue;
                const ring = decl.split(/\s+/).find(t => t.startsWith('#'));
                if (!ring) throw new Error(`contour non géré : ${sel} { outline: ${decl} }`);
                // éléments visés hors état : la partie du sélecteur avant :focus-visible
                for (const el of [body, ...descendants(body)].filter(n => matches(n, sel.slice(0, -':focus-visible'.length)))) {
                    out.push({ what: `${sel} à ${width}px`, ratio: contrast(ring, backdrop(el.parent)), min: 3 });
                }
            }
        }
    }
    return out;
}

const tooLow = src => contrasts(src).filter(c => c.ratio < c.min).map(c => c.what);

test('404.html : contrastes AA, texte 4,5:1 et contour de focus 3:1, sans arrondi', () => {
    const all = contrasts(readText('404.html'));
    assert.deepEqual([...new Set(all.map(c => c.what.replace(/ à \d+px$/, '')))], ['p.code', 'h1', 'p', 'a', 'a:focus-visible']);
    assert.deepEqual(tooLow(readText('404.html')), []);
});

for (const [name, from, to, expected] of [
    ['paragraphe en #6b7480 (3,79:1)', 'p { margin: 0 0 24px; color: #8b95a3; }', 'p { margin: 0 0 24px; color: #6b7480; }',
        ['p à 375px', 'p à 1440px']],
    ['paragraphe en #7b7f8b (4,491:1, 4,5 une fois arrondi)', 'p { margin: 0 0 24px; color: #8b95a3; }', 'p { margin: 0 0 24px; color: #7b7f8b; }',
        ['p à 375px', 'p à 1440px']],
    ['fond du bouton en #d0335c (3,69:1)', 'background: #f43f6e;', 'background: #d0335c;', ['a à 375px', 'a à 1440px']],
    ['contour de focus en #3a404a (1,72:1)', 'outline: 2px solid #e6e9ee;', 'outline: 2px solid #3a404a;',
        ['a:focus-visible à 375px', 'a:focus-visible à 1440px']]
]) {
    for (const eol of Object.keys(EOL)) test(`témoin 404 : ${name} (${eol}), est signalé`, () => {
        assert.deepEqual(tooLow(swap('404.html', from, to, eol)), expected);
    });
}

/* ─── Témoins et fins de ligne ─────────────────────────── */

// Contre-témoin : chaque variante tourne sur ses propres fins de ligne, quel
// que soit le checkout (qui peut mêler les deux : un fichier réécrit par un
// outil reste en LF, les autres suivent core.autocrlf). Les trois fichiers
// couvrent les deux cas sur un tel checkout. Un motif sur deux lignes, remis
// à l'identique, est trouvé dans
// les deux variantes ; la variante LF n'a aucun CR et garde les lignes du
// fichier, la variante CRLF est la même en CRLF partout.
for (const [rel, from] of [['404.html', '<main>\n'], ['_config.yml', `${EXCLUDE_LINE}\n`],
    ['proto/accueil.html', '<!DOCTYPE html>\n']]) {
    test(`contre-témoin fins de ligne : ${rel} relu en LF puis en CRLF`, () => {
        const lf = swap(rel, from, from, 'LF'), crlf = swap(rel, from, from, 'CRLF');
        assert.equal(lf.includes('\r'), false, 'CR dans la variante LF');
        assert.deepEqual(lf.split('\n'), readText(rel).split(/\r?\n/));
        assert.equal(crlf, lf.replaceAll('\n', '\r\n'), 'variante CRLF');
    });
}

/* ─── Serveur local ────────────────────────────────────── */

test('serveur local sur le dépôt réel : règles appliquées', async () => {
    const server = createSiteServer({ root: fileURLToPath(ROOT) });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${server.address().port}`;
    try {
        for (const path of ['/docs/superpowers/specs/2026-10-07-refonte-portfolio-design.md', '/proto/accueil.html',
            '/README.md', '/_config.yml', '/package.json', '/tests/publish.test.mjs', '/tools/serve.mjs', '/nimporte-quoi']) {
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

/* ─── package-lock.json ────────────────────────────────── */

// Absent du dépôt, écrit au déploiement : un package.json à la racine suffit
// pour que Netlify lance npm install avant de publier, même sans commande de
// build, et npm écrit package-lock.json à côté d'index.html, dans le dossier
// publié. Contenu tel que npm 10 l'écrit pour ce package.json, dans le
// dossier où Netlify construit (/opt/build/repo).
const LOCK = '{\n    "name": "repo",\n    "lockfileVersion": 3,\n    "requires": true,\n    "packages": {}\n}\n';
const LOCK_RULE = '/package-lock.json  /404.html  404!\n';

/** Statut de /package-lock.json sur un dossier publié comme celui de Netlify
    après l'installation : ces règles de _redirects, 404.html et le fichier
    écrit par npm. */
async function lockStatus(redirects) {
    const dir = mkdtempSync(join(tmpdir(), 'publish-lock-'));
    const server = createSiteServer({ root: dir });
    try {
        writeFileSync(join(dir, '_redirects'), redirects);
        copyFileSync(new URL('404.html', ROOT), join(dir, '404.html'));
        writeFileSync(join(dir, 'package-lock.json'), LOCK);
        await new Promise(r => server.listen(0, '127.0.0.1', r));
        return (await fetch(`http://127.0.0.1:${server.address().port}/package-lock.json`)).status;
    } finally {
        server.closeAllConnections();
        server.close();
        rmSync(dir, { recursive: true, force: true });
    }
}

test('package-lock.json écrit au déploiement : 404 forcé, pas servi', async () => {
    assert.equal(await lockStatus(readText('_redirects')), 404);
});

// Témoin : sans sa règle, le fichier écrit par npm est servi.
for (const eol of Object.keys(EOL)) test(`témoin package-lock.json : règle retirée de _redirects (${eol}), servi en 200`, async () => {
    assert.equal(await lockStatus(swap('_redirects', LOCK_RULE, '', eol)), 200);
});

// Un npm install local écrit le même fichier : jamais versionné, donc absent
// du miroir GitHub Pages, construit depuis le dépôt.
test('package-lock.json ignoré par git', () => {
    const lines = readText('.gitignore').split(/\r?\n/).map(l => l.trim());
    assert.ok(lines.some(l => /^\/?package-lock\.json$/.test(l)), JSON.stringify(lines));
});
