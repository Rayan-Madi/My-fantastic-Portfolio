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
    mkdirSync(join(dir, '.secret'));
    writeFileSync(join(dir, '.secret', 'x.txt'), 'cache');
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

test('fichiers cachés (segment commençant par un point) refusés comme un fichier absent', async () => {
    for (const chemin of ['/.secret/x.txt', '/%2esecret/x.txt', '/docs/..%2f.secret/x.txt', '/%5C.secret%5Cx.txt']) {
        const r = await fetch(`${base}${chemin}`);
        assert.equal(r.status, 404, chemin);
        const corps = await r.text();
        assert.doesNotMatch(corps, /cache/, chemin);
        assert.match(corps, /introuvable/, `${chemin} : la page 404 habituelle`);
    }
});

test('Accept-Ranges: bytes sur une réponse de fichier, Cache-Control no-store conservé', async () => {
    const r = await fetch(`${base}/nouveau.pdf`);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('accept-ranges'), 'bytes');
    assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.equal(await r.text(), 'pdf');
});

const partiel = (plage, chemin = '/nouveau.pdf') => fetch(`${base}${chemin}`, { headers: { Range: plage } });

test('Range bytes=0-1 : 206 avec exactement ces octets', async () => {
    const r = await partiel('bytes=0-1');
    assert.equal(r.status, 206);
    assert.equal(r.headers.get('content-range'), 'bytes 0-1/3');
    assert.equal(r.headers.get('content-length'), '2');
    assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.equal(await r.text(), 'pd');
});

test('Range bytes=1- (fin omise) et fin au-delà de la taille : jusqu\'au dernier octet', async () => {
    for (const plage of ['bytes=1-', 'bytes=1-99']) {
        const r = await partiel(plage);
        assert.equal(r.status, 206, plage);
        assert.equal(r.headers.get('content-range'), 'bytes 1-2/3', plage);
        assert.equal(await r.text(), 'df', plage);
    }
});

test('Range bytes=-1 (suffixe) : le dernier octet', async () => {
    const r = await partiel('bytes=-1');
    assert.equal(r.status, 206);
    assert.equal(r.headers.get('content-range'), 'bytes 2-2/3');
    assert.equal(await r.text(), 'f');
});

test('plage insatisfaisable : 416 avec Content-Range bytes */taille', async () => {
    for (const plage of ['bytes=5-9', 'bytes=3-', 'bytes=-0']) {
        const r = await partiel(plage);
        assert.equal(r.status, 416, plage);
        assert.equal(r.headers.get('content-range'), 'bytes */3', plage);
        assert.equal(r.headers.get('cache-control'), 'no-store', plage);
        await r.text();
    }
});

test('plages multiples ou illisibles : réponse 200 complète', async () => {
    for (const plage of ['bytes=0-0,2-2', 'bytes=abc', 'bytes=-', 'bytes=2-1', 'items=0-1']) {
        const r = await partiel(plage);
        assert.equal(r.status, 200, plage);
        assert.equal(await r.text(), 'pdf', plage);
    }
});

test('plage ignorée sur une page 404 et sur une page réécrite par ?nojs', async () => {
    const absent = await partiel('bytes=0-1', '/nimporte');
    assert.equal(absent.status, 404);
    assert.match(await absent.text(), /introuvable/);
    const sansScript = await partiel('bytes=0-1', '/?nojs');
    assert.equal(sansScript.status, 200);
    assert.match(await sansScript.text(), /accueil/);
});

test('--lent retarde les fichiers du préfixe donné', async () => {
    const t0 = performance.now();
    await (await fetch(`${base}/lent/x.js`)).text();
    assert.ok(performance.now() - t0 >= 280, 'réponse trop rapide');
});
