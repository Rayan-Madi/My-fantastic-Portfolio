import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { lstatSync, mkdtempSync, mkdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { spawn } from 'node:child_process';
import { createServer as createNetServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import {
    createSiteServer, parseRedirects, matchRule, stripScripts, normalizePrefix, avertissementLent, horsDuSite
} from '../tools/serve.mjs';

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
    writeFileSync(join(dir, 'piste.vtt'), 'WEBVTT\n');
    mkdirSync(join(dir, 'docs'));
    writeFileSync(join(dir, 'docs', 'secret.md'), 'secret');
    mkdirSync(join(dir, '.secret'));
    writeFileSync(join(dir, '.secret', 'x.txt'), 'cache');
    writeFileSync(join(dir, '.env'), 'TOKEN=cache');
    // Dossier caché qui mène à un dossier visible : son vrai nom n'a aucun
    // point. Une jonction ne demande aucun droit d'administrateur sous
    // Windows ; ailleurs, c'est un lien symbolique ordinaire.
    mkdirSync(join(dir, 'public'));
    writeFileSync(join(dir, 'public', 'x.txt'), 'via-lien');
    symlinkSync(join(dir, 'public'), join(dir, '.lien'), 'junction');
    // Dossier hors du site, atteint depuis le site par deux jonctions sans
    // aucun « .. » : une visible, une cachée (nom court Windows SORTIE~1).
    mkdirSync(join(outer, 'dehors'));
    writeFileSync(join(outer, 'dehors', 'x.txt'), 'DEHORS');
    symlinkSync(join(outer, 'dehors'), join(dir, 'vers-dehors'), 'junction');
    symlinkSync(join(outer, 'dehors'), join(dir, '.sortie'), 'junction');
    // Et une troisième plus bas dans le site : ni premier segment de
    // l'adresse, ni dossier parent du fichier servi.
    mkdirSync(join(outer, 'dehors', 'd'));
    writeFileSync(join(outer, 'dehors', 'd', 'x.txt'), 'DEHORS');
    symlinkSync(join(outer, 'dehors'), join(dir, 'public', 'lien-profond'), 'junction');
    mkdirSync(join(dir, 'lent'));
    writeFileSync(join(dir, 'lent', 'x.js'), '1');
    // /casse : un code invalide (faute de frappe), writeHead lèvera dans send.
    writeFileSync(join(dir, '_redirects'),
        '# fichiers de travail\n/docs/*  /404.html  404!\n/ancien%20nom.pdf  /nouveau.pdf  301!\n'
        + '/casse  /page.html  1000!\n');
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

test('code invalide dans _redirects : 500, et le serveur répond encore ensuite', async () => {
    // Témoin : la règle est bien lue avec ce code, qui n'est pas une redirection.
    assert.deepEqual(parseRedirects('/casse  /page.html  1000!'),
        [{ from: '/casse', to: '/page.html', status: 1000, force: true }]);
    // writeHead(1000) lève dans send : sans « return await send », le rejet
    // échappe au catch, la requête reste sans réponse et le vrai serveur
    // (node tools/serve.mjs) s'arrête sur ce rejet non géré.
    const r = await fetch(`${base}/casse`, { signal: AbortSignal.timeout(3000) });
    assert.equal(r.status, 500);
    assert.match(await r.text(), /ERR_HTTP_INVALID_STATUS_CODE/);
    const ensuite = await fetch(`${base}/page`, { signal: AbortSignal.timeout(3000) });
    assert.equal(ensuite.status, 200);
    assert.match(await ensuite.text(), /<h1>page<\/h1>/);
});

test('?nojs sert la page sans aucun script', async () => {
    const html = await (await fetch(`${base}/?nojs`)).text();
    assert.match(html, /accueil/);
    assert.doesNotMatch(html, /<script/i);
    assert.equal(stripScripts('a<script type="module">x</script>b<SCRIPT src="y"></SCRIPT>c'), 'abc');
});

// Sous-titres de la démo d'AITHAN : Firefox n'affiche une piste que servie en text/vtt.
test('piste de sous-titres servie en text/vtt', async () => {
    const r = await fetch(`${base}/piste.vtt`);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('content-type'), 'text/vtt; charset=utf-8');
    assert.equal(await r.text(), 'WEBVTT\n');
});

test('aucun cache', async () => {
    assert.equal((await fetch(`${base}/`)).headers.get('cache-control'), 'no-store');
});

test('remontée hors du site refusée', async () => {
    const r = await fetch(`${base}/..%2fhors-site.txt`);
    assert.equal(r.status, 404);
    assert.doesNotMatch(await r.text(), /dehors/);
});

test('« . » et « .. » laissés à la garde de remontée : un chemin qui reste dans le site est servi', async () => {
    // Contrôle positif : si la garde des fichiers cachés refusait aussi « . »
    // et « .. », le test de remontée ci-dessus resterait vert sans plus rien
    // prouver sur startsWith(base). Hors de docs/, dont la règle forcée
    // répondrait 404 de toute façon.
    for (const chemin of ['/sous/..%2fpage.html', '/.%2fpage.html', '/sous/.%2f..%2fpage.html']) {
        const r = await fetch(`${base}${chemin}`);
        assert.equal(r.status, 200, chemin);
        assert.match(await r.text(), /<h1>page<\/h1>/, chemin);
    }
});

test('fichiers cachés (segment commençant par un point) refusés comme un fichier absent', async () => {
    // « .. » décodé : hors de docs/, dont la règle forcée répondrait 404 avant
    // toute garde, et ce cas ne pourrait alors jamais échouer.
    for (const chemin of ['/.secret/x.txt', '/%2esecret/x.txt', '/sous/..%2f.secret/x.txt', '/%5C.secret%5Cx.txt']) {
        const r = await fetch(`${base}${chemin}`);
        assert.equal(r.status, 404, chemin);
        const corps = await r.text();
        assert.doesNotMatch(corps, /cache/, chemin);
        assert.match(corps, /introuvable/, `${chemin} : la page 404 habituelle`);
    }
});

test('dossier caché qui mène à un dossier visible (jonction, lien) : refusé sur le nom de l\'adresse', async () => {
    // Le vrai nom sur le disque est public/x.txt, sans point : la garde du
    // vrai nom laisse passer, seule la garde sur les segments de l'adresse
    // peut refuser ces chemins.
    // Témoin : le lien mène bien au fichier, et ce fichier est servi sous son vrai nom.
    assert.equal(readFileSync(join(dir, '.lien', 'x.txt'), 'utf8'), 'via-lien');
    const visible = await fetch(`${base}/public/x.txt`);
    assert.equal(visible.status, 200);
    assert.equal(await visible.text(), 'via-lien');
    // %5C : l'antislash décodé sépare aussi les segments sous Windows.
    for (const chemin of ['/.lien/x.txt', '/%2elien/x.txt', '/%5C.lien%5Cx.txt']) {
        const r = await fetch(`${base}${chemin}`);
        assert.equal(r.status, 404, chemin);
        const corps = await r.text();
        assert.doesNotMatch(corps, /via-lien/, chemin);
        assert.match(corps, /introuvable/, `${chemin} : la page 404 habituelle`);
    }
});

// Sous Windows, NTFS donne souvent aux fichiers cachés un nom court 8.3 sans
// point (.secret devient SECRET~1, .env devient ENV~1) : l'adresse n'a alors
// aucun segment qui commence par un point.
const NOMS_COURTS = [['SECRET~1', 'x.txt'], ['secret~1', 'x.txt'], ['ENV~1'], ['SECRET~1', 'x.txt::$DATA']];

/** Le nom court mène-t-il vraiment au fichier caché sur le disque ? */
function atteintUnCache(segments) {
    try {
        const reel = realpathSync.native(join(dir, ...segments.map(s => s.replace(/::\$DATA$/, ''))));
        return relative(realpathSync.native(dir), reel).split(sep).some(s => s.startsWith('.'))
            && readFileSync(reel, 'utf8').includes('cache');
    } catch { return false; }
}

test('fichiers cachés atteints par leur nom court Windows (8.3) refusés aussi', async t => {
    const cas = NOMS_COURTS.filter(atteintUnCache);
    if (cas.length === 0) return t.skip('pas de noms courts 8.3 sur ce volume (ou hors Windows)');
    // Témoin : sur ce disque, chaque nom court ouvre bien un fichier caché ;
    // un 404 vient donc de la garde, pas d'un nom qui n'existerait pas.
    assert.equal(cas.length, NOMS_COURTS.length, 'tous les noms courts du test existent sur ce disque');
    for (const segments of cas) {
        const chemin = '/' + segments.join('/');
        const r = await fetch(`${base}${chemin}`);
        assert.equal(r.status, 404, chemin);
        const corps = await r.text();
        assert.doesNotMatch(corps, /cache/, chemin);
        assert.match(corps, /introuvable/, `${chemin} : la page 404 habituelle`);
    }
});

/** Requête qui doit répondre la page 404 habituelle, sans rien du dossier du dehors. */
async function refuseDehors(chemin) {
    const r = await fetch(`${base}${chemin}`);
    assert.equal(r.status, 404, chemin);
    const corps = await r.text();
    assert.doesNotMatch(corps, /DEHORS/, chemin);
    assert.match(corps, /introuvable/, `${chemin} : la page 404 habituelle`);
}

test('jonction ou lien du site qui mène dehors : refusé, rien n\'est servi hors du site', async () => {
    // Aucun « .. » dans l'adresse, aucun point : seule la garde des liens,
    // sur le vrai chemin de la jonction, peut refuser.
    // Témoin : la jonction mène bien au fichier du dehors.
    assert.equal(readFileSync(join(dir, 'vers-dehors', 'x.txt'), 'utf8'), 'DEHORS');
    await refuseDehors('/vers-dehors/x.txt');
});

test('lien plus bas dans le site qui mène dehors (ni premier segment, ni dossier parent) : refusé aussi', async () => {
    // Une garde qui ne regarderait que le premier segment (public) ou que le
    // dossier parent du fichier (d) ne verrait ici que de vrais dossiers.
    // Témoin : le seul lien de l'adresse est lien-profond, et il mène bien au dehors.
    assert.equal(lstatSync(join(dir, 'public')).isSymbolicLink(), false, 'public est un vrai dossier');
    assert.equal(lstatSync(join(dir, 'public', 'lien-profond')).isSymbolicLink(), true, 'lien-profond est un lien');
    assert.equal(lstatSync(join(dir, 'public', 'lien-profond', 'd')).isSymbolicLink(), false, 'd est un vrai dossier');
    assert.equal(readFileSync(join(dir, 'public', 'lien-profond', 'd', 'x.txt'), 'utf8'), 'DEHORS');
    await refuseDehors('/public/lien-profond/d/x.txt');
});

/** SORTIE~1 est-il, sur ce disque, le nom court de la jonction cachée .sortie qui mène dehors ? */
function sortieAUnNomCourt() {
    try {
        const court = lstatSync(join(dir, 'SORTIE~1'), { bigint: true });
        return court.isSymbolicLink()
            && court.ino === lstatSync(join(dir, '.sortie'), { bigint: true }).ino
            && readFileSync(join(dir, 'SORTIE~1', 'x.txt'), 'utf8') === 'DEHORS';
    } catch { return false; }
}

test('jonction cachée qui mène dehors, atteinte par son nom court Windows (8.3) : refusée aussi', async t => {
    if (!sortieAUnNomCourt()) return t.skip('pas de nom court 8.3 pour .sortie sur ce volume (ou hors Windows)');
    // Le segment SORTIE~1 n'a aucun point, et le vrai chemin (dehors/x.txt)
    // non plus : ni la garde de l'adresse ni celle du vrai nom ne le voient.
    for (const chemin of ['/SORTIE~1/x.txt', '/sortie~1/x.txt', '/SORTIE~1/x.txt::$DATA']) await refuseDehors(chemin);
});

test('horsDuSite : parent, voisin et autre disque dehors ; un nom en « ..x » reste dedans', t => {
    assert.equal(horsDuSite(dir, join(dir, 'public', 'x.txt')), false);
    assert.equal(horsDuSite(dir, join(dir, '..x', 'y')), false, 'nom qui commence par « .. », pas une remontée');
    assert.equal(horsDuSite(dir, outer), true, 'le dossier parent');
    assert.equal(horsDuSite(dir, join(outer, 'dehors', 'x.txt')), true, 'un dossier voisin');
    if (process.platform !== 'win32') return t.skip('autre disque : seulement sous Windows');
    // relative() rend alors un chemin absolu, sans aucun « .. ».
    const autre = /^d:/i.test(dir) ? 'E:\\x' : 'D:\\x';
    assert.equal(horsDuSite(dir, autre), true, 'autre disque');
});

test('Accept-Ranges: bytes sur une réponse de fichier, Cache-Control no-store conservé', async () => {
    const r = await fetch(`${base}/nouveau.pdf`);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('accept-ranges'), 'bytes');
    assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.equal(await r.text(), 'pdf');
});

// Délai : un Content-Length plus grand que le corps envoyé ferait attendre le client sans fin.
const partiel = (plage, chemin = '/nouveau.pdf') =>
    fetch(`${base}${chemin}`, { headers: { Range: plage }, signal: AbortSignal.timeout(3000) });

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

test('Range bytes=-10 (suffixe plus long que le fichier) : tout le fichier en 206', async () => {
    const r = await partiel('bytes=-10');
    assert.equal(r.status, 206);
    assert.equal(r.headers.get('content-range'), 'bytes 0-2/3');
    assert.equal(r.headers.get('content-length'), '3');
    assert.equal(await r.text(), 'pdf');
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

test('normalizePrefix : exactement une barre initiale', () => {
    assert.equal(normalizePrefix('assets/vendor/'), '/assets/vendor/');
    assert.equal(normalizePrefix('/assets/vendor/'), '/assets/vendor/');
    assert.equal(normalizePrefix('//assets/vendor/'), '/assets/vendor/');
    // Témoin : le préfixe brut, sans barre initiale, ne couvre aucun chemin de requête.
    assert.equal('/assets/vendor/x.js'.startsWith('assets/vendor/'), false);
    assert.equal('/assets/vendor/x.js'.startsWith(normalizePrefix('assets/vendor/')), true);
});

test('avertissementLent : un préfixe réécrit en chemin Windows est signalé, un préfixe sain non', () => {
    for (const reecrit of ['C:/Program Files/Git/assets/vendor/', 'C:\\Program Files\\Git\\assets\\vendor\\', '\\assets\\vendor\\']) {
        const texte = avertissementLent(reecrit) ?? '';
        assert.match(texte, /MSYS_NO_PATHCONV=1/, reecrit);
        assert.match(texte, /--lent=assets\/vendor\//, `${reecrit} : la forme sans barre initiale est proposée`);
        assert.doesNotMatch(texte, /\u2014/, 'pas de tiret cadratin');
    }
    for (const sain of ['assets/vendor/', '/assets/vendor/']) assert.equal(avertissementLent(sain), null, sain);
});

// Le vrai serveur en ligne de commande, lancé sans shell : l'argument arrive tel quel.
const SERVE = fileURLToPath(new URL('../tools/serve.mjs', import.meta.url));

async function portLibre() {
    const s = createNetServer();
    await new Promise(r => s.listen(0, '127.0.0.1', r));
    const { port } = s.address();
    await new Promise(r => s.close(r));
    return port;
}

/** Lance node tools/serve.mjs, attend son message de démarrage ; arreter() rend les sorties. */
async function lancer(args) {
    const port = await portLibre();
    const child = spawn(process.execPath, [SERVE, `--port=${port}`, ...args],
        { env: { ...process.env, HOST: '127.0.0.1' } });
    let out = '', err = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', d => { err += d; });
    const ferme = new Promise(r => child.on('close', r));
    await new Promise((resolve, reject) => {
        child.stdout.on('data', d => { out += d; if (out.includes('Portfolio servi')) resolve(); });
        ferme.then(() => reject(new Error(`serveur arrêté avant d'écouter : ${err}`)));
    });
    return {
        base: `http://127.0.0.1:${port}`,
        arreter: async () => { child.kill(); await ferme; return { out, err }; }
    };
}

test('en ligne de commande, --lent sans barre initiale retarde bien ce préfixe', { timeout: 20000 }, async () => {
    const serveur = await lancer(['--lent=lent-test/']);
    let sorties;
    try {
        // Témoin : hors du préfixe, la réponse arrive tout de suite.
        const vite = await fetch(`${serveur.base}/`, { signal: AbortSignal.timeout(3000) });
        assert.equal(vite.status, 200);
        await vite.text();
        await assert.rejects(
            fetch(`${serveur.base}/lent-test/x.js`, { signal: AbortSignal.timeout(1000) }),
            { name: 'TimeoutError' },
            'une requête sous /lent-test/ doit attendre le retard de 5 s');
    } finally {
        sorties = await serveur.arreter();
    }
    assert.match(sorties.out, /retard de 5 s sur \/lent-test\//);
    assert.equal(sorties.err, '', 'aucun avertissement pour un préfixe sain');
});

test('en ligne de commande, un préfixe réécrit par Git Bash affiche l\'avertissement', { timeout: 20000 }, async () => {
    const serveur = await lancer(['--lent=C:/Program Files/Git/lent-test/']);
    const { err } = await serveur.arreter();
    assert.match(err, /MSYS_NO_PATHCONV=1/);
    assert.match(err, /C:\/Program Files\/Git\/lent-test\//, 'la valeur reçue est citée');
});
