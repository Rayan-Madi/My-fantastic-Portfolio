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
