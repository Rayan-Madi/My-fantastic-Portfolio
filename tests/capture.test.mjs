import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Script, createContext } from 'node:vm';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { capture, main } from '../tools/capture.mjs';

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
