import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Script, createContext } from 'node:vm';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createServer as serveurTcp } from 'node:net';
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { capture, main, connect, attendreValeur, puisFermer } from '../tools/capture.mjs';

/* ─── tools/capture.mjs, sans navigateur ───────────────────
   Les captures « après » de la spec 8.3 montrent à Rayan son rendu réel.
   Relevé le 09/10 : à partir de 768 px, l'outil prenait une seule image de
   la page entière (captureBeyondViewport) ; le fond fixe du site (halos,
   grain : body::before et ::after en position: fixed) n'y couvrait que les
   900 premiers pixels, puis venait une couleur unie, avec une couture nette
   en y = 900 qui n'existe pas sur le site. Ici capture() tourne contre une
   doublure du protocole DevTools : une page de 2600 px de haut avec une
   barre collante de 73 px, dont le script injecté par l'outil (défilement,
   mesure de la barre) s'exécute pour de vrai dans un contexte vm. À chaque
   largeur, attendu : la page capturée écran par écran à la taille de la
   fenêtre, sans rendu hors fenêtre, du haut au bas de la page, chaque écran
   reprenant ce que la barre cachait sur le précédent. */
const PAGE_H = 2600, BAND = 73;

function fakeBrowser() {
    const calls = [], shots = [];
    let view = { width: 0, height: 0 }, y = 0;
    const header = { getBoundingClientRect: () => ({ top: 0, bottom: BAND }) };
    const win = {
        get innerHeight() { return view.height; },
        get scrollY() { return y; },
        scrollTo: ({ top }) => { y = Math.max(0, Math.min(top, PAGE_H - view.height)); },
        getComputedStyle: el => ({ position: el === header ? 'sticky' : 'static' }),
        setTimeout: fn => setImmediate(fn),   // les pauses du script injecté passent tout de suite
        document: {
            documentElement: { get scrollHeight() { return PAGE_H; }, get scrollWidth() { return view.width; }, get clientWidth() { return view.width; } },
            querySelectorAll: sel => sel === 'body *' ? [header] : []
        }
    };
    const ctx = createContext(win);
    const page = {
        calls, shots,
        once: () => Promise.resolve({}),
        async send(method, params = {}) {
            calls.push({ method, params });
            switch (method) {
                case 'Emulation.setDeviceMetricsOverride': view = { width: params.width, height: params.height }; y = 0; return {};
                case 'Page.navigate': y = 0; return {};
                case 'Runtime.evaluate': {
                    const value = await new Script(params.expression).runInContext(ctx);
                    return { result: { value: JSON.parse(JSON.stringify(value ?? null)) } };
                }
                case 'Page.getLayoutMetrics': return { cssContentSize: { width: view.width, height: PAGE_H } };
                case 'Page.captureScreenshot':
                    shots.push({ y, height: view.height, params });
                    return { data: Buffer.from('png').toString('base64') };
                default: return {};
            }
        }
    };
    return page;
}

async function captureProblems(width, run = capture) {
    const dir = mkdtempSync(join(tmpdir(), 'capture-test-'));
    const out = [];
    try {
        const page = fakeBrowser();
        const files = await run(page, 'http://127.0.0.1/', join(dir, `accueil-${width}.png`), width, { wait: async () => {} });
        const written = readdirSync(dir).sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
        const where = `${width} px`;
        for (const { params } of page.shots) {
            if (params.captureBeyondViewport || params.clip) {
                out.push(`${where} : capture hors fenêtre (captureBeyondViewport ${params.captureBeyondViewport}, clip ${JSON.stringify(params.clip)}) : le fond fixe ne couvre que le premier écran`);
            }
        }
        const screens = page.shots;
        if (!screens.length) return [`${where} : aucune capture`];
        if (screens[0].y !== 0) out.push(`${where} : premier écran en y ${screens[0].y}`);
        const last = screens.at(-1);
        if (last.y + last.height < PAGE_H) out.push(`${where} : bas de la page jamais capturé (dernier écran ${last.y} à ${last.y + last.height})`);
        screens.slice(1).forEach((s, i) => {
            const prev = screens[i];
            if (s.y <= prev.y) out.push(`${where} : écran ${i + 2} en y ${s.y}, pas plus bas que le précédent (${prev.y})`);
            if (s.y + BAND > prev.y + prev.height) out.push(`${where} : bande de ${s.y + BAND - prev.y - prev.height} px jamais vue entre les écrans ${i + 1} et ${i + 2}`);
        });
        const expected = screens.map((_, k) => `accueil-${width}-${k + 1}.png`);
        if (JSON.stringify(written) !== JSON.stringify(expected)) out.push(`${where} : fichiers ${written.join(', ')}, attendu ${expected.join(', ')}`);
        if (JSON.stringify(files?.map(f => f.slice(dir.length + 1))) !== JSON.stringify(expected)) out.push(`${where} : liste rendue ${JSON.stringify(files)}`);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
    return out;
}

for (const width of [375, 768, 1024, 1440]) {
    test(`capture.mjs à ${width} px : page entière écran par écran, à la taille de la fenêtre, sans trou sous la barre`, async (t) => {
        t.mock.method(console, 'log', () => {});   // la ligne « … ok » de l'outil
        assert.deepEqual(await captureProblems(width), []);
    });
}

// Témoins : l'outil modifié, importé depuis une copie, doit être signalé.
const TOOL = new URL('../tools/capture.mjs', import.meta.url);
async function brokenTool(from, to) {
    const src = readFileSync(TOOL, 'utf8'), out = src.replace(from, to);
    assert.notEqual(out, src, 'le défaut doit modifier capture.mjs');
    const dir = mkdtempSync(join(tmpdir(), 'capture-temoin-'));
    try {
        writeFileSync(join(dir, 'capture.mjs'), out);
        return (await import(pathToFileURL(join(dir, 'capture.mjs')).href)).capture;
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
}
const TOOL_WITNESSES = [
    ['rendu hors fenêtre', "{ format: 'png' }", "{ format: 'png', captureBeyondViewport: true }", 'capture hors fenêtre'],
    ['bande de la barre non retranchée', 'at.y + at.vh - band - OVERLAP', 'at.y + at.vh - OVERLAP', 'jamais vue entre les écrans 1 et 2'],
    ['premier écran seulement', 'if (at.y + at.vh >= at.h) break;', 'break;', 'bas de la page jamais capturé']
];
for (const [name, from, to, expected] of TOOL_WITNESSES) {
    test(`témoin capture.mjs : ${name}, est signalé`, async (t) => {
        t.mock.method(console, 'log', () => {});
        const problems = await captureProblems(1440, await brokenTool(from, to));
        assert.ok(problems.some(p => p.includes(expected)), `attendu « ${expected} », obtenu ${JSON.stringify(problems)}`);
    });
}

/* main() quand close() échoue aussi : l'erreur de la capture reste celle
   rendue, celle de close() part sur stderr (même règle que l'outil de
   vignettes, relevé le 09/10 : un EBUSY y masquait l'erreur de l'outil). */
test('main() : capture en échec et close() en échec, l\'erreur de la capture est rendue, celle de close() part sur stderr', async (t) => {
    const erreurs = t.mock.method(console, 'error', () => {});
    let fermetures = 0;
    const edge = {
        page: { send: async () => { throw new Error('Emulation refusée'); }, once: () => new Promise(() => {}) },
        close: async () => { fermetures++; throw Object.assign(new Error('EBUSY: resource busy or locked'), { code: 'EBUSY' }); }
    };
    const dir = mkdtempSync(join(tmpdir(), 'capture-test-'));
    try {
        await assert.rejects(main(['http://127.0.0.1/', join(dir, 'x.png'), '1440'], { lancer: async () => edge }), /Emulation refusée/);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
    assert.equal(fermetures, 1, 'Edge pas fermé');
    assert.match(erreurs.mock.calls.map(c => c.arguments.join(' ')).join('\n'), /EBUSY/, 'erreur de close() perdue');
});

/* ─── Attentes bornées (revue finale du lot 2) ─────────────
   Une fois le point DevTools trouvé, ready, Page.enable, chaque evaluer et
   chaque attente d'événement pouvaient attendre sans fin face à un Edge
   figé. Chaque envoi, chaque attente d'événement et l'ouverture de la
   connexion ont maintenant un délai. Joué contre un point DevTools
   factice : un serveur qui accepte la connexion WebSocket (ou pas) puis ne
   répond à rien, et qui pousse au besoin un message du navigateur. */
async function devtoolsFactice({ poignee = true } = {}) {
    const sockets = new Set();
    const serveur = serveurTcp(s => {
        sockets.add(s);
        s.on('error', () => {});
        s.on('close', () => { f.fermees++; });
        s.once('data', d => {
            if (!poignee) return;   // connexion acceptée, poignée de main jamais rendue
            const cle = /Sec-WebSocket-Key: *(\S+)/i.exec(d.toString())[1];
            const accepte = createHash('sha1').update(cle + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
            s.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accepte}\r\n\r\n`);
        });
    });
    await new Promise(r => serveur.listen(0, '127.0.0.1', r));
    const f = {
        // Connexions refermées (par le client ou par fermer()).
        fermees: 0,
        url: `ws://127.0.0.1:${serveur.address().port}/devtools/page/factice`,
        // Message texte du navigateur (trame non masquée, moins de 126 octets).
        pousser: objet => {
            const b = Buffer.from(JSON.stringify(objet));
            for (const s of sockets) s.write(Buffer.concat([Buffer.from([0x81, b.length]), b]));
        },
        fermer: () => { for (const s of sockets) s.destroy(); serveur.close(); }
    };
    return f;
}
const duree = async promesse => { const t = Date.now(); await promesse; return Date.now() - t; };

test('connect : connexion jamais ouverte, ready échoue au bout de son délai', async () => {
    const f = await devtoolsFactice({ poignee: false });
    try {
        const c = connect(f.url, { delaiConnexion: 300 });
        assert.ok(await duree(assert.rejects(c.ready, /connexion DevTools sans réponse après 300 ms/)) < 3000);
        // Relecture du 26/11 : la connexion restait ouverte (en CONNECTING,
        // donc le processus en vie) après le délai. Elle est refermée.
        for (let i = 0; i < 40 && f.fermees === 0; i++) await new Promise(r => setTimeout(r, 25));
        assert.equal(f.fermees, 1, 'connexion laissée ouverte après le délai');
    } finally {
        f.fermer();
    }
});

test('connect : un envoi sans réponse échoue au bout de son délai et ne reste pas en attente', async () => {
    const f = await devtoolsFactice();
    try {
        const c = connect(f.url, { delai: 300 });
        await c.ready;
        assert.ok(await duree(assert.rejects(c.send('Page.enable'), /Edge ne répond pas : Page\.enable sans réponse après 300 ms/)) < 3000);
        assert.deepEqual(c.attentes, { reponses: 0, evenements: 0 });
        // Réponse arrivée après le délai : ignorée, sans erreur.
        f.pousser({ id: 1, result: {} });
        await new Promise(r => setTimeout(r, 100));
    } finally {
        f.fermer();
    }
});

test('connect : une attente d\'événement tenue est retirée ; jamais tenue, elle échoue au bout de son délai', async () => {
    const f = await devtoolsFactice();
    try {
        const c = connect(f.url, { delai: 300 });
        await c.ready;
        const charge = c.once('Page.loadEventFired');
        assert.deepEqual(c.attentes, { reponses: 0, evenements: 1 });
        f.pousser({ method: 'Page.loadEventFired', params: { timestamp: 1 } });
        assert.deepEqual(await charge, { timestamp: 1 });
        assert.deepEqual(c.attentes, { reponses: 0, evenements: 0 }, 'attente tenue gardée');
        assert.ok(await duree(assert.rejects(c.once('Page.frameNavigated'), /Edge ne répond pas : Page\.frameNavigated pas reçu après 300 ms/)) < 3000);
        assert.deepEqual(c.attentes, { reponses: 0, evenements: 0 });
    } finally {
        f.fermer();
    }
});

/* attendre() de launch() avalait toutes les erreurs : passé 20 s, « Edge
   ne répond pas : DevToolsActivePort absent après 20 s », sans dire
   pourquoi. La dernière erreur est maintenant dans le message. */
test('attendreValeur : délai dépassé, la dernière erreur est dans le message', async () => {
    let n = 0;
    const lire = () => { n++; throw Object.assign(new Error(`ENOENT n°${n}`), { code: 'ENOENT' }); };
    await assert.rejects(attendreValeur('DevToolsActivePort', lire, { limite: 200, arret: () => null }),
        e => /DevToolsActivePort absent après 200 ms/.test(e.message) && e.message.includes(`ENOENT n°${n}`));
    assert.ok(n > 1, 'une seule lecture');
    await assert.rejects(attendreValeur('la page', () => null, { limite: 100, arret: () => null }), /la page absent après 100 ms$/);
    assert.equal(await attendreValeur('x', () => 42, { limite: 100, arret: () => null }), 42);
    await assert.rejects(attendreValeur('x', () => null, { limite: 5000, arret: () => new Error('Edge s\'est arrêté') }), /Edge s'est arrêté/);
});

/* capture() appelait Runtime.evaluate à la main et ignorait
   exceptionDetails : une exception dans la page devenait « Cannot read
   properties of undefined ». Elle passe par evaluer, qui la rend. */
test('capture() : une exception dans la page est rendue telle quelle', async () => {
    const page = fakeBrowser(), envoi = page.send;
    page.send = async (method, params) => method === 'Runtime.evaluate'
        ? { result: { type: 'object', subtype: 'error' }, exceptionDetails: { text: 'Uncaught', exception: { description: 'ReferenceError: innerHeight is not defined' } } }
        : envoi.call(page, method, params);
    const dir = mkdtempSync(join(tmpdir(), 'capture-test-'));
    try {
        await assert.rejects(capture(page, 'http://127.0.0.1/', join(dir, 'x.png'), 1440, { wait: async () => {} }), /ReferenceError: innerHeight is not defined/);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

/* main() lançait Edge avant de lire ses arguments : « --help » finissait en
   « Cannot navigate to invalid URL ». Les arguments sont vérifiés d'abord,
   avec le mode d'emploi, et Edge n'est pas lancé. */
const ARGUMENTS_REFUSES = [[], ['--help'], ['-h'], ['--serie'], ['--serie', 'http://127.0.0.1:4173/'], ['--serie', 'pas-une-url', 'dossier'],
    ['pas-une-url', 'x.png'], ['http://127.0.0.1/'], ['http://127.0.0.1/', 'x.jpg'], ['http://127.0.0.1/', 'x.png', 'large'], ['http://127.0.0.1/', 'x.png', '0'],
    ['http://127.0.0.1/', 'x.png', '1440', 'de trop'], ['--serie', 'http://127.0.0.1:4173/', 'dossier', 'de trop']];
test('main() : arguments vérifiés avant de lancer Edge, mode d\'emploi sinon', async () => {
    for (const args of ARGUMENTS_REFUSES) {
        let lance = false;
        await assert.rejects(main(args, { lancer: async () => { lance = true; throw new Error('Edge lancé'); } }), /usage : node tools\/capture\.mjs/, `[${args.join(' ')}]`);
        assert.equal(lance, false, `[${args.join(' ')}] : Edge lancé`);
    }
});

/* Ctrl+C (SIGINT) ou arrêt demandé (SIGTERM) pendant que l'outil travaille :
   Edge restait en vie, son profil sur le disque. puisFermer, qui porte les
   deux outils, ferme Edge une seule fois puis sort (130, 143). Le processus
   est une doublure : un vrai signal arrêterait le test. */
export function processusFactice() {
    const p = new EventEmitter();
    p.sorties = [];
    p.exit = code => { p.sorties.push(code); };
    return p;
}
const edgeAFermer = () => { const e = { fermetures: 0, close: async () => { e.fermetures++; } }; return e; };
export const tours = async (n = 5) => { for (let i = 0; i < n; i++) await new Promise(r => setImmediate(r)); };

for (const [signal, code] of [['SIGINT', 130], ['SIGTERM', 143]]) {
    test(`puisFermer : ${signal} pendant le travail, Edge fermé une fois, sortie en ${code}, écouteurs retirés`, async () => {
        const processus = processusFactice(), edge = edgeAFermer();
        let finir;
        const travail = puisFermer(edge, () => new Promise(r => { finir = r; }), { processus });
        assert.equal(processus.listenerCount(signal), 1, 'aucun écouteur du signal pendant le travail');
        processus.emit(signal);
        await tours();
        assert.equal(edge.fermetures, 1, 'Edge pas fermé');
        assert.deepEqual(processus.sorties, [code]);
        finir();
        await travail;
        assert.equal(edge.fermetures, 1, 'Edge fermé deux fois');
        assert.equal(processus.listenerCount('SIGINT') + processus.listenerCount('SIGTERM'), 0, 'écouteurs laissés');
    });
}

test('puisFermer : travail fini sans signal, écouteurs retirés, aucune sortie forcée', async () => {
    const processus = processusFactice(), edge = edgeAFermer();
    assert.equal(await puisFermer(edge, async () => 7, { processus }), 7);
    assert.equal(edge.fermetures, 1);
    assert.deepEqual(processus.sorties, []);
    assert.equal(processus.listenerCount('SIGINT') + processus.listenerCount('SIGTERM'), 0);
});

/* Relecture du 26/11 : les écouteurs étaient retirés avant la fermeture
   d'Edge (jusqu'à 10 s d'attente, plus la suppression du profil). Un
   Ctrl+C à ce moment-là tuait Node par défaut : Edge et son profil
   restaient. Ils restent posés jusqu'à la fin de la fermeture, qui est
   attendue avant de sortir. */
test('puisFermer : Ctrl+C pendant la fermeture d\'Edge, fermeture attendue puis sortie en 130', async () => {
    const processus = processusFactice();
    let fin;
    const edge = { fermetures: 0, close: () => { edge.fermetures++; return new Promise(r => { fin = r; }); } };
    const travail = puisFermer(edge, async () => 7, { processus });
    await tours();
    assert.equal(edge.fermetures, 1);
    assert.equal(processus.listenerCount('SIGINT'), 1, 'aucun écouteur pendant la fermeture');
    processus.emit('SIGINT');
    await tours();
    assert.deepEqual(processus.sorties, [], 'sortie avant la fin de la fermeture');
    fin();
    assert.equal(await travail, 7);
    await tours();
    assert.equal(edge.fermetures, 1, 'Edge fermé deux fois');
    assert.deepEqual(processus.sorties, [130]);
    assert.equal(processus.listenerCount('SIGINT') + processus.listenerCount('SIGTERM'), 0, 'écouteurs laissés');
});

/* Relecture du 26/11 : Ctrl+C pendant le lancement (jusqu'à 20 s d'attente
   de DevTools) tuait Node par défaut, et l'Edge lancé, qui ne meurt pas
   avec lui sous Windows, restait avec son profil. Les outils passent un
   signal d'abandon à launch() le temps du lancement ; launch() arrête alors
   Edge et supprime le profil (testé avec un vrai Edge dans
   vignette.test.mjs). Puis sortie en 130 ou 143. */
for (const [signal, code] of [['SIGINT', 130], ['SIGTERM', 143]]) {
    test(`main() de capture.mjs : ${signal} pendant le lancement, lancement abandonné, sortie en ${code}`, async () => {
        const processus = processusFactice();
        let abandon = null;
        const lancer = ({ signal: s } = {}) => new Promise((res, rej) => {
            abandon = s;
            s?.addEventListener('abort', () => rej(s.reason));
        });
        const fini = main(['http://127.0.0.1/', join(tmpdir(), 'jamais.png'), '1440'], { lancer, processus });
        await tours();
        assert.ok(abandon, 'launch() lancé sans signal d\'abandon');
        assert.equal(processus.listenerCount(signal), 1, 'aucun écouteur pendant le lancement');
        processus.emit(signal);
        await assert.rejects(fini, /lancement d'Edge interrompu/);
        assert.equal(abandon.aborted, true);
        assert.deepEqual(processus.sorties, [code]);
        assert.equal(processus.listenerCount('SIGINT') + processus.listenerCount('SIGTERM'), 0, 'écouteurs laissés');
    });
}

test('main() de capture.mjs : Ctrl+C quand le lancement finissait déjà, Edge fermé, aucune capture, sortie en 130', async () => {
    const processus = processusFactice(), edge = edgeAFermer();
    let pret;
    edge.page = { send: async () => { throw new Error('capture lancée après Ctrl+C'); } };
    const fini = main(['http://127.0.0.1/', join(tmpdir(), 'jamais.png'), '1440'], { lancer: () => new Promise(r => { pret = r; }), processus });
    await tours();
    processus.emit('SIGINT');
    pret(edge);
    await assert.rejects(fini, /lancement d'Edge interrompu/);
    assert.equal(edge.fermetures, 1, 'Edge pas fermé');
    assert.deepEqual(processus.sorties, [130]);
    assert.equal(processus.listenerCount('SIGINT') + processus.listenerCount('SIGTERM'), 0, 'écouteurs laissés');
});

test('main() de capture.mjs : Ctrl+C pendant la capture, Edge fermé et sortie en 130', async () => {
    const processus = processusFactice(), edge = edgeAFermer();
    edge.page = { send: () => new Promise(() => {}), once: () => new Promise(() => {}) };
    main(['http://127.0.0.1/', join(tmpdir(), 'jamais.png'), '1440'], { lancer: async () => edge, processus });
    await tours();
    processus.emit('SIGINT');
    await tours();
    assert.equal(edge.fermetures, 1, 'Edge pas fermé');
    assert.deepEqual(processus.sorties, [130]);
});
