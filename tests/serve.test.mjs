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
