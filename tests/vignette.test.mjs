import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';
import { rect16x10, tailleSortie, parseRect } from '../tools/vignette.mjs';
import { launch, processusDe } from '../tools/capture.mjs';
import { webpSize } from './helpers/webp.mjs';

const EDGE = process.env.EDGE ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SANS_EDGE = !existsSync(EDGE) && 'Edge absent';
// Le plafond de la spec, écrit en clair : comparé à MAX_OCTETS, la constante
// de l'outil, le test suivrait l'outil si on la relevait.
const PLAFOND = 150 * 1024;

/* Un dossier temporaire par test, supprimé après. Réessais : si un profil
   d'Edge y est resté (le défaut que ces tests cherchent), Edge peut le tenir
   encore un instant, et l'erreur de suppression cacherait celle du test. */
async function dansUnDossier(fn) {
    const dir = mkdtempSync(join(tmpdir(), 'vignette-'));
    try {
        return await fn(dir);
    } finally {
        rmSync(dir, { recursive: true, force: true, maxRetries: 10 });
    }
}

/* L'outil lancé en ligne de commande, avec un dossier temporaire à lui
   (TEMP, TMP, TMPDIR) : le profil d'Edge qu'il y crée doit en être parti
   quand il sort. `profils` liste ceux qui restent, `tmp` est ce dossier. */
function vignette(dir, ...args) {
    const tmp = mkdtempSync(join(dir, 'tmp-'));
    const r = spawnSync(process.execPath, ['tools/vignette.mjs', ...args],
        { cwd: ROOT, encoding: 'utf8', timeout: 60000, env: { ...process.env, TEMP: tmp, TMP: tmp, TMPDIR: tmp } });
    return { ...r, tmp, profils: readdirSync(tmp).filter(n => n.startsWith('capture-')) };
}

/* PNG RVB 8 bits écrit ici (zlib suffit), pour des sources dont on connaît
   chaque pixel : couleur(x, y) rend [r, v, b]. */
function png(largeur, hauteur, couleur) {
    const ligne = largeur * 3 + 1;   // un octet de filtre (0, aucun) en tête de ligne
    const brut = Buffer.alloc(ligne * hauteur);
    for (let y = 0; y < hauteur; y++) {
        for (let x = 0; x < largeur; x++) brut.set(couleur(x, y), y * ligne + 1 + x * 3);
    }
    const bloc = (type, data) => {
        const corps = Buffer.concat([Buffer.from(type, 'ascii'), data]);
        const taille = Buffer.alloc(4), crc = Buffer.alloc(4);
        taille.writeUInt32BE(data.length);
        crc.writeUInt32BE(crc32(corps));
        return Buffer.concat([taille, corps, crc]);
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(largeur, 0);
    ihdr.writeUInt32BE(hauteur, 4);
    ihdr[8] = 8;   // bits par composante
    ihdr[9] = 2;   // RVB
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
        bloc('IHDR', ihdr), bloc('IDAT', deflateSync(brut)), bloc('IEND', Buffer.alloc(0))]);
}

/* Source 1600x800 (2:1). Son rectangle 16:10 centré, 1280x800 en x = 160,
   est bleu ; les bandes qui en sortent, à gauche et à droite, sont rouges ;
   un rectangle vert de 640x400 (16:10) y est posé en (480, 240). */
const zones = () => png(1600, 800, (x, y) =>
    x < 160 || x >= 1440 ? [255, 0, 0]
        : x >= 480 && x < 1120 && y >= 240 && y < 640 ? [0, 255, 0]
            : [0, 0, 255]);

/* Couleurs de quelques pixels d'un WebP, décodé par Edge (Node n'a pas de
   décodeur WebP). Edge est lancé et fermé ici, jamais pendant que l'outil
   tourne : deux Edge pourraient tirer le même port au hasard. */
async function pixels(webp, points) {
    const edge = await launch();
    try {
        const { result, exceptionDetails } = await edge.page.send('Runtime.evaluate', {
            awaitPromise: true, returnByValue: true, expression: `(async () => {
                const octets = Uint8Array.from(atob('${webp.toString('base64')}'), c => c.charCodeAt(0));
                const image = await createImageBitmap(new Blob([octets], { type: 'image/webp' }));
                const g = new OffscreenCanvas(image.width, image.height).getContext('2d');
                g.drawImage(image, 0, 0);
                return ${JSON.stringify(points)}.map(([x, y]) => [...g.getImageData(x, y, 1, 1).data.slice(0, 3)]);
            })()` });
        if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
        return result.value;
    } finally {
        await edge.close();
    }
}

// Rouge, vert ou bleu : la composante qui dépasse les deux autres d'au moins
// 100 (le WebP avec perte décale un peu les teintes) ; sinon le triplet lu.
const teinte = rvb => {
    const i = rvb.indexOf(Math.max(...rvb));
    return rvb.every((c, k) => k === i || c + 100 <= rvb[i]) ? ['rouge', 'vert', 'bleu'][i] : rvb.join(',');
};

test('rectangle 16:10 centré : le plus grand possible dans l\'image', () => {
    assert.deepEqual(rect16x10(1920, 1080), { x: 96, y: 0, l: 1728, h: 1080 });
    assert.deepEqual(rect16x10(1088, 680), { x: 0, y: 0, l: 1088, h: 680 });
    const r = rect16x10(1900, 941);
    assert.equal(r.l, 1505);
    assert.ok(Math.abs(r.l / r.h - 1.6) <= 0.01);
    assert.ok(r.x + r.l <= 1900 && r.y + r.h <= 941);
    // Source en hauteur : toute la largeur, centré verticalement.
    assert.deepEqual(rect16x10(1000, 2000), { x: 0, y: 687, l: 1000, h: 625 });
});

test('rectangle imposé : vérifié dans l\'image et en 16:10', () => {
    assert.deepEqual(rect16x10(1440, 900, { x: 80, y: 50, l: 1280, h: 800 }), { x: 80, y: 50, l: 1280, h: 800 });
    assert.throws(() => rect16x10(1440, 900, { x: 200, y: 0, l: 1280, h: 800 }), /hors de l'image/);
    assert.throws(() => rect16x10(1440, 900, { x: 0, y: 0, l: 1000, h: 800 }), /pas en 16:10/);
    // Bord à bord : accepté ; un pixel de trop en bas : refusé.
    assert.deepEqual(rect16x10(1440, 900, { x: 160, y: 100, l: 1280, h: 800 }), { x: 160, y: 100, l: 1280, h: 800 });
    assert.throws(() => rect16x10(1440, 900, { x: 0, y: 101, l: 1280, h: 800 }), /hors de l'image/);
    // Vide ou retourné : 0 / 0 donne NaN et -16 / -10 donne 1,6, refusés quand même.
    assert.throws(() => rect16x10(1440, 900, { x: 0, y: 0, l: 0, h: 0 }), /pas en 16:10/);
    assert.throws(() => rect16x10(1440, 900, { x: 100, y: 100, l: -16, h: -10 }), /pas en 16:10/);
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
    assert.throws(() => parseRect('-1,0,16,10'), /x,y,l,h/);
    assert.throws(() => parseRect('0,1.5,16,10'), /x,y,l,h/);
});

test('sans cible .webp : le mode d\'emploi, et rien n\'est écrit', () => dansUnDossier(dir => {
    const cible = join(dir, 'x.png');
    for (const args of [[], ['assets/img/og-banner.png'], ['assets/img/og-banner.png', cible]]) {
        const r = vignette(dir, ...args);
        assert.equal(r.status, 1, `[${args}] : ${r.stderr}`);
        assert.match(r.stderr, /usage : node tools\/vignette\.mjs <source> <cible\.webp>/, `[${args}]`);
    }
    assert.ok(!existsSync(cible), 'x.png écrit');
}));

test('encodage réel par Edge : WebP 16:10 de 150 Ko au plus', { skip: SANS_EDGE }, () => dansUnDossier(dir => {
    const out = join(dir, 'banniere.webp');
    const r = vignette(dir, 'assets/img/og-banner.png', out);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(r.profils, [], 'profil d\'Edge resté');
    const buf = readFileSync(out);
    assert.deepEqual(webpSize(buf), { width: 1008, height: 630 });
    assert.ok(buf.length <= PLAFOND, `${buf.length} octets`);
}));

/* Relevé le 09/10 : la source du test précédent fait 24 Ko, elle passe sous
   le plafond dès la qualité 0,9 et ne prouve donc rien sur lui. Celle-ci, un
   grain gris d'amplitude 8 tiré d'une graine fixe, fait 206 Ko en 0,9 et
   127 Ko en 0,84 (Edge du 09/10) : l'outil doit baisser la qualité. */
test('plafond de 150 Ko : la qualité baisse jusqu\'à passer dessous', { skip: SANS_EDGE }, () => dansUnDossier(dir => {
    let graine = 42;
    const alea = () => (graine = (Math.imul(graine, 1103515245) + 12345) >>> 0) / 2 ** 32;
    writeFileSync(join(dir, 'grain.png'), png(1280, 800, () => {
        const v = 128 + Math.round((alea() - 0.5) * 16);
        return [v, v, v];
    }));
    const out = join(dir, 'grain.webp');
    const r = vignette(dir, join(dir, 'grain.png'), out);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(r.profils, [], 'profil d\'Edge resté');
    const buf = readFileSync(out);
    assert.deepEqual(webpSize(buf), { width: 1280, height: 800 });
    assert.ok(buf.length <= PLAFOND, `${buf.length} octets`);
    // Si la source passait déjà en 0,9, ce test ne prouverait plus rien.
    const qualite = Number(r.stdout.match(/qualité ([\d.]+)/)?.[1]);
    assert.ok(qualite < 0.9, `qualité ${qualite} : la source ne force plus la baisse (${r.stdout})`);
}));

test('recadrage réel : le rectangle 16:10 centré, ni étiré ni décalé', { skip: SANS_EDGE }, () => dansUnDossier(async dir => {
    writeFileSync(join(dir, 'zones.png'), zones());
    const out = join(dir, 'zones.webp');
    const r = vignette(dir, join(dir, 'zones.png'), out);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(r.profils, [], 'profil d\'Edge resté');
    const webp = readFileSync(out);
    assert.deepEqual(webpSize(webp), { width: 1280, height: 800 });
    // Points pris à 16 px au moins de tout changement de teinte : le WebP
    // mélange les teintes près des bords. Les quatre coins, le vert au
    // centre, le bleu juste à gauche et juste à droite du vert.
    const vu = await pixels(webp, [[16, 16], [1263, 16], [16, 783], [1263, 783], [640, 440], [300, 440], [980, 440]]);
    assert.deepEqual(vu.map(teinte), ['bleu', 'bleu', 'bleu', 'bleu', 'vert', 'bleu', 'bleu']);
}));

test('--rect et --largeur : la zone choisie, réduite à la largeur demandée', { skip: SANS_EDGE }, () => dansUnDossier(async dir => {
    writeFileSync(join(dir, 'zones.png'), zones());
    const out = join(dir, 'vert.webp');
    const r = vignette(dir, join(dir, 'zones.png'), out, '--rect', '480,240,640,400', '--largeur', '320');
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(r.profils, [], 'profil d\'Edge resté');
    const webp = readFileSync(out);
    assert.deepEqual(webpSize(webp), { width: 320, height: 200 });
    const vu = await pixels(webp, [[16, 16], [303, 16], [16, 183], [303, 183], [160, 100]]);
    assert.deepEqual(vu.map(teinte), ['vert', 'vert', 'vert', 'vert', 'vert']);
}));

/* Relevé le 09/10 : un rectangle refusé ferme Edge juste après son démarrage.
   Edge garde alors son profil verrouillé 600 à 650 ms après Browser.close,
   close() n'attendait que 500 ms avant de le supprimer, et l'EBUSY de cette
   suppression remplaçait l'erreur de l'outil (4 lancements sur 6, mesuré).
   Trois lancements à la suite : la course ne se perd pas à tous les coups.
   Le profil est cherché dans le dossier temporaire de chaque lancement : une
   correction qui avalerait l'erreur de suppression le laisserait là.
   Relevé ensuite (revue de la tâche 2) : un enfant d'Edge peut survivre au
   processus principal et tenir le profil (voir plus bas). Aucun processus
   dont la ligne de commande nomme ce dossier ne doit survivre à l'outil. */
test('rectangle refusé : l\'erreur de l\'outil arrive telle quelle, profil d\'Edge supprimé', { skip: SANS_EDGE }, () => dansUnDossier(async dir => {
    for (let k = 1; k <= 3; k++) {
        const r = vignette(dir, 'assets/img/og-banner.png', join(dir, 'x.webp'), '--rect', '0,0,1200,630');
        assert.equal(r.status, 1, `lancement ${k} : ${r.stderr}`);
        assert.match(r.stderr, /rectangle 1200x630 pas en 16:10/, `lancement ${k}`);
        assert.deepEqual(r.profils, [], `lancement ${k} : profil d'Edge resté`);
        assert.deepEqual(await processusDe(r.tmp), [], `lancement ${k} : processus d'Edge encore en vie après l'outil`);
    }
}));

/* ─── close() et les processus d'Edge qui survivent au principal ───
   Relevé le 09/10 (revue de la tâche 2) : close() n'attendait que la sortie
   du processus principal d'Edge, puis supprimait le profil. Ses enfants
   peuvent lui survivre : sous charge, le crashpad-handler du profil était
   encore en vie après la sortie de l'outil (sonde : 1 lancement sur 16), et
   sa base est dans le profil (--database=<profil>\Crashpad). La suppression
   échouait alors en EBUSY (qui remplaçait l'erreur de l'outil) ou laissait
   le profil. Ici le survivant est joué par un PowerShell dont la ligne de
   commande nomme le profil, comme celle du crashpad-handler, et qui tient
   un fichier du profil sans partage : le défaut se montre à chaque fois. */
const SANS_WINDOWS = process.platform !== 'win32' && 'survivant joué par PowerShell : Windows seulement';

/* launch() crée le profil dans le dossier temporaire du moment (os.tmpdir()
   relit TEMP à chaque appel) : ici, `dir`. Rend Edge et le chemin du profil. */
async function lancerDans(dir) {
    const avant = { TEMP: process.env.TEMP, TMP: process.env.TMP, TMPDIR: process.env.TMPDIR };
    Object.assign(process.env, { TEMP: dir, TMP: dir, TMPDIR: dir });
    try {
        const edge = await launch();
        return { edge, profil: join(dir, readdirSync(dir).find(n => n.startsWith('capture-'))) };
    } finally {
        for (const [k, v] of Object.entries(avant)) {
            if (v === undefined) delete process.env[k]; else process.env[k] = v;
        }
    }
}

/* Un survivant : PowerShell ouvre `fichier` sans partage et le garde `ms`
   millisecondes. Rendu quand le fichier est ouvert. */
function survivant(fichier, ms) {
    const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
        `$f = [IO.File]::Open('${fichier.replaceAll("'", "''")}', 'OpenOrCreate', 'ReadWrite', 'None'); 'ouvert'; Start-Sleep -Milliseconds ${ms}; $f.Close()`],
        { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    let err = '';
    p.stderr.on('data', d => { err += d; });
    return new Promise((res, rej) => {
        p.stdout.once('data', () => res(p));
        p.once('error', rej);
        p.once('exit', code => rej(new Error(`survivant sorti (${code}) avant d'ouvrir ${fichier} : ${err}`)));
    });
}

// En vie ? process.kill(pid, 0) n'envoie rien : ESRCH si le processus est sorti.
const vivant = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };

test('close() : un processus du profil qui survit à Edge est attendu, puis le profil supprimé', { skip: SANS_EDGE || SANS_WINDOWS }, () => dansUnDossier(async dir => {
    const { edge, profil } = await lancerDans(dir);
    const p = await survivant(join(profil, 'tenu.lock'), 3000);
    try {
        await edge.close();
        assert.ok(!vivant(p.pid), 'close() a rendu la main, le survivant tourne encore');
        assert.ok(!existsSync(profil), 'profil resté');
    } finally {
        p.kill();
    }
}));

test('close() : un survivant qui ne sort pas est arrêté au bout de l\'attente', { skip: SANS_EDGE || SANS_WINDOWS, timeout: 30000 }, () => dansUnDossier(async dir => {
    const { edge, profil } = await lancerDans(dir);
    const p = await survivant(join(profil, 'tenu.lock'), 120000);
    try {
        const t = Date.now();
        await edge.close({ attente: 1000 });
        assert.ok(Date.now() - t < 20000, `close() a mis ${Date.now() - t} ms`);
        assert.ok(!vivant(p.pid), 'survivant pas arrêté');
        assert.ok(!existsSync(profil), 'profil resté');
    } finally {
        p.kill();
    }
}));

test('processusDe : les processus dont la ligne de commande contient le chemin, pas un de plus', { skip: SANS_WINDOWS }, () => dansUnDossier(async dir => {
    const fichier = join(dir, 'tenu.lock');
    const p = await survivant(fichier, 60000);
    try {
        assert.deepEqual(await processusDe(fichier), [p.pid]);
        assert.deepEqual(await processusDe(join(dir, 'personne')), []);
        // Un chemin vide est contenu dans toutes les lignes de commande :
        // close() attendrait puis arrêterait tous les processus du poste.
        await assert.rejects(processusDe(''), /chemin vide/);
    } finally {
        p.kill();
    }
}));
