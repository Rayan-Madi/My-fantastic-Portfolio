import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPage, parseHTML, all, byTag, readBytes, readText } from './helpers/html.mjs';
import { jetons, pageRules, rulesFor } from './helpers/css.mjs';
import { rgb, luminance } from './helpers/couleurs.mjs';
import { fauxPng, pngPixels } from './helpers/png.mjs';
import { HAUTEUR, LARGEUR, gabarit, jetons as jetonsDeLOutil, main } from '../tools/banniere.mjs';

/* Spec 5.5 : favicon.svg et og-banner.png refaits avec l'identité actuelle,
   accent rose sur fond sombre ; ils gardaient l'ancienne identité violette.
   Couleurs de référence : les jetons de base.css. */

/* ─── Icône ────────────────────────────────────────────────
   Le carré d'accent du logo (.logo::before) sur une tuile --bg : seules
   ces deux couleurs, l'accent présent, pas de texte (illisible en 16 px).
   L'icône de la page 404, en data: (page autonome), est le même dessin. */
export function ecartsIcone(svg, j = jetons()) {
    const doc = parseHTML(svg), [racine] = byTag(doc, 'svg');
    if (!racine) return ['pas de <svg>'];
    const out = [], permises = [j['--bg'], j['--accent']];
    if (racine.attrs.viewbox !== '0 0 64 64') out.push(`viewBox ${racine.attrs.viewbox}`);
    const couleurs = all(doc, n => n.attrs.fill !== undefined).map(n => n.attrs.fill.toLowerCase());
    for (const c of couleurs) if (!permises.includes(c)) out.push(`couleur ${c} hors de l'identité (${permises.join(', ')})`);
    if (!couleurs.includes(j['--accent'])) out.push(`accent ${j['--accent']} absent`);
    if (byTag(doc, 'text').length) out.push('texte dans l\'icône');
    return out;
}
const icone404 = () => decodeURIComponent(byTag(loadPage('404.html'), 'link').find(l => l.attrs.rel === 'icon').attrs.href.replace(/^data:image\/svg\+xml,/, ''));
const forme = svg => svg.replace(/'/g, '"').replace(/>\s+</g, '><').trim();

test('favicon.svg : carré d\'accent sur fond sombre, aux couleurs de base.css, sans texte', () => {
    assert.deepEqual(ecartsIcone(readText('assets/img/favicon.svg')), []);
});

test('404.html : son icône en data: est le dessin de favicon.svg', () => {
    assert.equal(forme(icone404()), forme(readText('assets/img/favicon.svg')));
});

test('témoin : l\'ancienne icône violette « </> » est signalée', () => {
    const ancienne = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#131030"/><text x="32" y="43" fill="#cd94cb">&lt;/&gt;</text></svg>';
    assert.deepEqual(ecartsIcone(ancienne), [
        'couleur #131030 hors de l\'identité (#14171c, #f5436f)',
        'couleur #cd94cb hors de l\'identité (#14171c, #f5436f)',
        'accent #f5436f absent',
        'texte dans l\'icône'
    ]);
});

/* ─── Bannière ─────────────────────────────────────────────
   Pixels lus un sur deux dans chaque sens : 1200 x 630 ; 85 % au moins
   sombres (luminance sous 0,05) ; 0,2 % au moins à l'accent (à 40 près,
   distance dans l'espace RVB) ; moins de 1 % de violets (bleu au-dessus du
   rouge et du vert de plus de 20, l'ancien fond #131030 en est) ; coins
   du bas sur --bg (à 8 près). */
const loin = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export function ecartsBanniere(buf, j = jetons()) {
    let img;
    try { img = pngPixels(buf); } catch (e) { return [e.message]; }
    const out = [], accent = rgb(j['--accent']), fond = rgb(j['--bg']);
    if (img.width !== 1200 || img.height !== 630) out.push(`${img.width}x${img.height}, attendu 1200x630`);
    let n = 0, sombres = 0, accents = 0, violets = 0;
    for (let y = 0; y < img.height; y += 2) {
        for (let x = 0; x < img.width; x += 2) {
            const c = img.rgb(x, y);
            n++;
            if (luminance(c) < 0.05) sombres++;
            if (loin(c, accent) <= 40) accents++;
            if (c[2] - Math.max(c[0], c[1]) > 20) violets++;
        }
    }
    const pc = k => (100 * k / n).toFixed(1);
    if (sombres / n < 0.85) out.push(`${pc(sombres)} % de pixels sombres, 85 % au moins attendus`);
    if (accents / n < 0.002) out.push(`${(100 * accents / n).toFixed(2)} % de pixels à l'accent ${j['--accent']}, 0,2 % au moins attendus`);
    if (violets / n >= 0.01) out.push(`${pc(violets)} % de pixels violets (ancienne identité)`);
    for (const [x, y] of [[0, img.height - 1], [img.width - 1, img.height - 1]]) {
        if (loin(img.rgb(x, y), fond) > 8) out.push(`coin (${x}, ${y}) en rgb(${img.rgb(x, y).join(', ')}), pas sur le fond ${j['--bg']}`);
    }
    return out;
}

test('og-banner.png : 1200x630, fond sombre, accent rose, plus de violet', () => {
    assert.deepEqual(ecartsBanniere(readBytes('assets/img/og-banner.png')), []);
});

test('témoin : bannière violette signalée ; fond --bg et bande d\'accent acceptés', () => {
    assert.deepEqual(ecartsBanniere(fauxPng(1200, 630, () => [19, 16, 48])), [
        '0.00 % de pixels à l\'accent #f5436f, 0,2 % au moins attendus',
        '100.0 % de pixels violets (ancienne identité)',
        'coin (0, 629) en rgb(19, 16, 48), pas sur le fond #14171c',
        'coin (1199, 629) en rgb(19, 16, 48), pas sur le fond #14171c'
    ]);
    assert.deepEqual(ecartsBanniere(fauxPng(1200, 630, (x, y) => y >= 300 && y < 310 ? [245, 67, 111] : [20, 23, 28])), []);
    assert.deepEqual(ecartsBanniere(Buffer.from('pas une image')), ['pas un PNG']);
});

/* ─── Outil de la bannière (tools/banniere.mjs) ────────────
   Couleurs lues dans base.css comme les tests les lisent, gabarit aux
   textes du premier écran (spec 5.1), polices du site, sans tiret
   cadratin. L'outil est lancé à la main (il charge Space Grotesk sur
   Google Fonts) ; son résultat est jugé par le test de og-banner.png. */
test('outil de la bannière : jetons de base.css lus comme par les tests', () => {
    assert.deepEqual(jetonsDeLOutil(readText('assets/css/base.css')), jetons());
});

test('outil de la bannière : gabarit 1200x630 aux couleurs et aux textes du site', () => {
    const j = jetons(), html = gabarit(j);
    assert.deepEqual([LARGEUR, HAUTEUR], [1200, 630]);
    for (const k of ['--bg', '--text', '--muted', '--dim', '--accent', '--orange']) assert.ok(html.includes(j[k]), `${k} absent du gabarit`);
    for (const t of ['Rayan Madi · Développeur full-stack', 'Je construis des applications <em>qui tiennent.</em>',
        'En alternance chez Maestro Media · Paris', 'madirayanportfolio.netlify.app', 'family=Space+Grotesk']) assert.ok(html.includes(t), t);
    assert.doesNotMatch(html, /\u2014/);
    assert.throws(() => gabarit({ ...j, '--accent': undefined }), /--accent absent/);
});

test('outil de la bannière : cible autre qu\'un .png ou argument en trop, le mode d\'emploi, Edge pas lancé', async () => {
    const lancer = () => { throw new Error('Edge lancé'); };
    for (const args of [['x.webp'], ['a.png', 'b.png']]) {
        await assert.rejects(main(args, { lancer }), /usage : node tools\/banniere\.mjs/, args.join(' '));
    }
});

/* ─── Corrections après revue de la tâche 9 ────────────────
   La revue a retiré des règles une à une et tout restait vert : la taille
   et la part de pixels sombres de la bannière n'avaient pas de témoin ;
   le gabarit pouvait écrire son titre en Arial ou « qui tiennent. » en
   violet (seule la présence de chaque couleur quelque part était lue) ;
   et le chemin de rendu de main() n'était joué par aucun test. */
test('témoin : bannière à la mauvaise taille signalée, bannière à fond clair signalée', () => {
    const bande = (y0, y1) => (x, y) => y >= y0 && y < y1 ? [245, 67, 111] : [20, 23, 28];
    assert.deepEqual(ecartsBanniere(fauxPng(600, 315, bande(150, 155))), ['600x315, attendu 1200x630']);
    // 150 lignes claires sur 630 : 235 des 315 lignes lues restent sombres.
    const clair = (x, y) => y >= 100 && y < 250 ? [245, 245, 245] : bande(300, 310)(x, y);
    assert.deepEqual(ecartsBanniere(fauxPng(1200, 630, clair)), ['74.6 % de pixels sombres, 85 % au moins attendus']);
});

test('outil de la bannière : jetons lus malgré les commentaires et les retours à la ligne ; sans :root, l\'erreur', () => {
    const css = ':root {\n    --bg: #14171c; /* avant : --bg: #131030; */\n    --display: \'Space Grotesk\',\n        sans-serif;\n}\nbody { color: red; }\n';
    assert.deepEqual(jetonsDeLOutil(css), { '--bg': '#14171c', '--display': '\'Space Grotesk\', sans-serif' });
    assert.deepEqual(jetonsDeLOutil(css), jetons(css));
    assert.throws(() => jetonsDeLOutil('body { color: red; }'), /bloc :root introuvable/);
});

/* Gabarit, règle par règle : chaque couleur est celle du jeton de son rôle,
   titre et logo dans la police des titres du site, sur-titre et adresse en
   mono, titre jamais sous 56 px (plan, étape 6), un seul dégradé sur --bg
   (une seule source de lumière), et aucune couleur écrite hors des jetons,
   sauf le rose des halos, rgba(244, 63, 110, …), que la spec 5.4 garde. */
const COULEURS = [['body', 'color', '--text'], ['.logo::before', 'background', '--accent'], ['.kicker', 'color', '--muted'],
    ['h1 em', 'color', '--accent'], ['.etat', 'color', '--muted'], ['.etat::before', 'background', '--orange'], ['.site', 'color', '--dim']];
const POLICES = [['.logo', '--display'], ['h1', '--display'], ['.kicker', '--mono'], ['.site', '--mono']];
const reglesDe = html => pageRules(parseHTML(html));
const declare = (regles, sel, prop) => rulesFor(regles, sel).map(r => r.decls[prop]).findLast(v => v !== undefined);
export function ecartsGabarit(html, j = jetons()) {
    const regles = reglesDe(html), out = [];
    for (const [sel, prop, k] of COULEURS) {
        const v = declare(regles, sel, prop);
        if (v !== j[k]) out.push(`${sel} : ${prop} ${v}, ${k} (${j[k]}) attendu`);
    }
    for (const [sel, k] of POLICES) {
        const v = declare(regles, sel, 'font');
        if (!v?.endsWith(` ${j[k]}`)) out.push(`${sel} : font ${v}, ${k} attendu`);
    }
    const taille = Number(/ (\d+)px\//.exec(declare(regles, 'h1', 'font') ?? '')?.[1]);
    if (!(taille >= 56)) out.push(`h1 à ${taille} px, 56 px au moins attendus`);
    const fond = declare(regles, 'body', 'background') ?? '';
    if (!fond.endsWith(`, ${j['--bg']}`) || fond.split('gradient(').length !== 2) out.push(`fond ${fond} : un seul dégradé sur --bg attendu`);
    const permises = Object.values(j);
    for (const c of new Set(html.match(/#[0-9a-f]{3,8}\b/gi) ?? [])) if (!permises.includes(c.toLowerCase())) out.push(`couleur ${c} hors des jetons de base.css`);
    for (const c of new Set(html.match(/\b(?:rgb|hsl)a?\([^)]*\)/gi) ?? [])) if (!/^rgba\(244, 63, 110, [\d.]+\)$/.test(c)) out.push(`couleur ${c} hors des jetons de base.css`);
    return out;
}

test('outil de la bannière : chaque couleur et chaque police du gabarit à sa place', () => {
    assert.deepEqual(ecartsGabarit(gabarit(jetons())), []);
});

test('témoin : titre en Arial ou trop petit, « qui tiennent. » en violet, point en accent, halo violet, second dégradé, signalés', () => {
    const j = jetons(), html = gabarit(j);
    const pose = (de, vers) => {
        assert.ok(html.includes(de), `témoin périmé : « ${de} » n'est plus dans le gabarit`);
        return ecartsGabarit(html.replace(de, vers));
    };
    assert.deepEqual(pose(`font: 700 72px/1.05 ${j['--display']}`, 'font: 700 72px/1.05 Arial'), ['h1 : font 700 72px/1.05 Arial, --display attendu']);
    assert.deepEqual(pose('font: 700 72px/1.05', 'font: 700 52px/1.05'), ['h1 à 52 px, 56 px au moins attendus']);
    assert.deepEqual(pose(`h1 em { font-style: normal; color: ${j['--accent']}; }`, 'h1 em { font-style: normal; color: #9a58eb; }'),
        ['h1 em : color #9a58eb, --accent (#f5436f) attendu', 'couleur #9a58eb hors des jetons de base.css']);
    assert.deepEqual(pose(`border-radius: 50%; background: ${j['--orange']};`, `border-radius: 50%; background: ${j['--accent']};`),
        [`.etat::before : background #f5436f, --orange (${j['--orange']}) attendu`]);
    assert.deepEqual(pose('rgba(244, 63, 110, .30) 0%', 'rgba(154, 88, 235, .30) 0%'), ['couleur rgba(154, 88, 235, .30) hors des jetons de base.css']);
    const deux = pose(`transparent 64%), ${j['--bg']};`, `transparent 64%), linear-gradient(${j['--accent']}, ${j['--bg']}), ${j['--bg']};`);
    assert.equal(deux.length, 1);
    assert.match(deux[0], /^fond .* : un seul dégradé sur --bg attendu$/);
});

/* ─── main() : le chemin de rendu ──────────────────────────
   L'outil vrai charge Space Grotesk sur Google Fonts : il n'est pas lancé
   par la suite. Edge est donc une doublure qui note ce que main() lui
   demande, dans l'ordre. L'événement de chargement arrive après la
   navigation, pas avant ; `police` est la réponse de la page à la
   vérification de la police, `png` la capture rendue. */
async function dansUnDossier(fn) {
    const dir = mkdtempSync(join(tmpdir(), 'banniere-'));
    try {
        return await fn(dir);
    } finally {
        rmSync(dir, { recursive: true, force: true, maxRetries: 10 });
    }
}

const CAPTURE = fauxPng(8, 4, (x, y) => [x, y, 28]);
function edgeFactice({ police = true } = {}) {
    const attentes = [];
    const edge = {
        journal: [], fermetures: 0, chargee: false, chargeeAvantLaPolice: null,
        page: {
            once: evenement => {
                edge.journal.push([`once ${evenement}`]);
                return new Promise(res => attentes.push(res));
            },
            send: async (methode, params = {}) => {
                edge.journal.push([methode, params]);
                if (methode === 'Page.navigate') {
                    setImmediate(() => setImmediate(() => { edge.chargee = true; attentes.splice(0).forEach(res => res({})); }));
                }
                if (methode === 'Runtime.evaluate') {
                    edge.chargeeAvantLaPolice = edge.chargee;
                    return { result: { value: police } };
                }
                if (methode === 'Page.captureScreenshot') return { data: CAPTURE.toString('base64') };
                return {};
            }
        },
        close: async () => { edge.fermetures++; }
    };
    return edge;
}
const demande = (edge, methode) => edge.journal.find(([m]) => m === methode)?.[1];

test('main() : le gabarit chargé en 1200x630, la police du titre vérifiée, la capture de ce rectangle écrite dans la cible, Edge fermé', (t) => dansUnDossier(async dir => {
    const lignes = t.mock.method(console, 'log', () => {});
    const edge = edgeFactice(), cible = join(dir, 'x.png'), j = jetons();
    await main([cible], { lancer: async () => edge });
    // Dans l'ordre : la taille, l'attente du chargement armée avant de
    // naviguer, la police, puis seulement la capture.
    assert.deepEqual(edge.journal.map(([m]) => m),
        ['Emulation.setDeviceMetricsOverride', 'once Page.loadEventFired', 'Page.navigate', 'Runtime.evaluate', 'Page.captureScreenshot']);
    assert.deepEqual(demande(edge, 'Emulation.setDeviceMetricsOverride'), { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false });
    const { url } = demande(edge, 'Page.navigate'), prefixe = 'data:text/html;base64,';
    assert.ok(url.startsWith(prefixe), url.slice(0, 40));
    assert.equal(Buffer.from(url.slice(prefixe.length), 'base64').toString('utf8'), gabarit(j), 'la page rendue n\'est pas le gabarit aux jetons de base.css');
    assert.equal(edge.chargeeAvantLaPolice, true, 'police vérifiée avant la fin du chargement de la page');
    // La police vérifiée est celle du titre : même graisse, première famille de --display.
    const [, graisse] = /^(\d+) \d+px\//.exec(declare(reglesDe(gabarit(j)), 'h1', 'font'));
    const [, famille] = /^'([^']+)'/.exec(j['--display']);
    const verifiee = /document\.fonts\.load\('(\d+) \d+px "([^"]+)"'/.exec(demande(edge, 'Runtime.evaluate').expression);
    assert.deepEqual(verifiee?.slice(1), [graisse, famille], 'la police vérifiée n\'est pas celle du titre');
    assert.deepEqual(demande(edge, 'Page.captureScreenshot'), { format: 'png', clip: { x: 0, y: 0, width: 1200, height: 630, scale: 1 } });
    assert.ok(existsSync(cible), 'cible pas écrite');
    assert.ok(readFileSync(cible).equals(CAPTURE), 'la cible n\'est pas la capture rendue par Edge');
    assert.equal(edge.fermetures, 1, 'Edge pas fermé une fois');
    assert.deepEqual(lignes.mock.calls.map(c => c.arguments.join(' ')), [`${cible} : 1200x630, ${CAPTURE.length} octets`]);
}));

test('main() : Space Grotesk non chargée, l\'erreur, pas de capture, rien d\'écrit, Edge fermé', (t) => dansUnDossier(async dir => {
    const erreurs = t.mock.method(console, 'error', () => {});
    const edge = edgeFactice({ police: false }), cible = join(dir, 'x.png');
    await assert.rejects(main([cible], { lancer: async () => edge }), /Space Grotesk non chargée \(réseau \?\) : bannière non écrite/);
    assert.equal(demande(edge, 'Page.captureScreenshot'), undefined, 'capture prise sans la police');
    assert.ok(!existsSync(cible), 'cible écrite');
    assert.equal(edge.fermetures, 1, 'Edge pas fermé une fois');
    assert.equal(erreurs.mock.callCount(), 0, 'écrit sur stderr');
}));

test('main() : Ctrl+C pendant le rendu, Edge fermé, sortie en 130, rien d\'écrit', () => dansUnDossier(async dir => {
    const processus = new EventEmitter();
    processus.sorties = [];
    processus.exit = code => { processus.sorties.push(code); };
    let fermetures = 0;
    const edge = { page: { send: () => new Promise(() => {}), once: () => new Promise(() => {}) }, close: async () => { fermetures++; } };
    const cible = join(dir, 'x.png');
    main([cible], { lancer: async () => edge, processus });
    for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r));
    processus.emit('SIGINT');
    for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r));
    assert.equal(fermetures, 1, 'Edge pas fermé');
    assert.deepEqual(processus.sorties, [130]);
    assert.ok(!existsSync(cible), 'cible écrite');
}));

/* ─── L'outil en commande ──────────────────────────────────
   Seconde revue de la tâche 9 : la dernière ligne de l'outil, celle qui
   appelle main() quand le fichier est lancé par Node, pouvait disparaître
   et tout restait vert, alors que `node tools/banniere.mjs` ne faisait
   plus rien et sortait en 0. La commande est donc lancée pour de vrai,
   sur une cible refusée : le mode d'emploi arrive avant Edge, rien n'est
   chargé ni écrit. */
const RACINE = fileURLToPath(new URL('..', import.meta.url));

test('node tools/banniere.mjs : cible autre qu\'un .png, sortie en 1, le mode d\'emploi sur stderr, rien d\'écrit', () => dansUnDossier(dir => {
    const cible = join(dir, 'x.webp');
    const r = spawnSync(process.execPath, ['tools/banniere.mjs', cible], { cwd: RACINE, encoding: 'utf8', timeout: 60000 });
    assert.equal(r.status, 1, `sortie en ${r.status}, stderr : ${r.stderr}`);
    assert.match(r.stderr, /usage : node tools\/banniere\.mjs \[cible\.png\]/);
    assert.equal(r.stdout, '');
    assert.ok(!existsSync(cible), 'cible écrite');
}));
