import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';
import { Script, createContext } from 'node:vm';
import { EventEmitter } from 'node:events';
import { rect16x10, tailleSortie, parseRect, main, ENCODE, MAX_OCTETS } from '../tools/vignette.mjs';
import { EDGE, attendreSortie, evaluer, launch, launch as lancerEdge, processusDe } from '../tools/capture.mjs';
import { webpSize } from './helpers/webp.mjs';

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
   (TEMP, TMP, TMPDIR) : rien ne doit y rester quand il sort, ni le profil
   d'Edge, ni ce qu'Edge écrit dans TEMP hors du profil (relevé le 24/11,
   revue de la tâche 1 : des extensions .tmp de 162 Ko, des scoped_dir*,
   Importer_0_4, cv_debug.log, à chaque lancement). `restes` liste ce qui
   reste, `tmp` est ce dossier. `env` s'ajoute à l'environnement de l'outil. */
function vignetteAvec(env, dir, ...args) {
    const tmp = mkdtempSync(join(dir, 'tmp-'));
    const r = spawnSync(process.execPath, ['tools/vignette.mjs', ...args],
        { cwd: ROOT, encoding: 'utf8', timeout: 60000, env: { ...process.env, TEMP: tmp, TMP: tmp, TMPDIR: tmp, ...env } });
    return { ...r, tmp, restes: readdirSync(tmp) };
}
const vignette = (dir, ...args) => vignetteAvec({}, dir, ...args);

/* Générateur pseudo-aléatoire à graine fixe, dans [0, 1). */
const hasard = graine => () => (graine = (Math.imul(graine, 1103515245) + 12345) >>> 0) / 2 ** 32;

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

/* Edge lancé par le test le temps de `fn(edge)`. Il a son propre dossier
   temporaire, où rien ne doit rester après close(). */
function avecEdge(fn) {
    return dansUnDossier(async dir => {
        const { edge } = await lancerDans(dir);
        let res;
        try {
            res = await fn(edge);
        } finally {
            await edge.close();
        }
        assert.deepEqual(readdirSync(dir), [], 'resté dans le dossier temporaire d\'Edge');
        return res;
    });
}

/* Couleurs de quelques pixels d'un WebP, décodé par Edge (Node n'a pas de
   décodeur WebP). */
const lire = (edge, webp, points) => evaluer(edge.page, `(async () => {
    const octets = Uint8Array.from(atob('${webp.toString('base64')}'), c => c.charCodeAt(0));
    const image = await createImageBitmap(new Blob([octets], { type: 'image/webp' }));
    const g = new OffscreenCanvas(image.width, image.height).getContext('2d');
    g.drawImage(image, 0, 0);
    return ${JSON.stringify(points)}.map(([x, y]) => [...g.getImageData(x, y, 1, 1).data.slice(0, 3)]);
})()`);
const pixels = (webp, points) => avecEdge(edge => lire(edge, webp, points));

/* Une image PNG réencodée par Edge au format `type` (qualité 0,95) : Node
   n'a d'encodeur ni JPEG ni WebP. */
async function encoder(edge, image, type) {
    return Buffer.from(await evaluer(edge.page, `(async () => {
        const octets = Uint8Array.from(atob('${image.toString('base64')}'), c => c.charCodeAt(0));
        const bitmap = await createImageBitmap(new Blob([octets], { type: 'image/png' }));
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        canvas.getContext('2d').drawImage(bitmap, 0, 0);
        const sortie = new Uint8Array(await (await canvas.convertToBlob({ type: '${type}', quality: 0.95 })).arrayBuffer());
        let s = '';
        for (let i = 0; i < sortie.length; i += 0x8000) s += String.fromCharCode(...sortie.subarray(i, i + 0x8000));
        return btoa(s);
    })()`), 'base64');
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

/* Relevé à la revue finale du lot 2 : une option mal écrite (--rect=…), une
   option inconnue, ou --rect en dernier sans valeur étaient ignorées sans
   un mot. L'outil retombait sur le recadrage centré, sortait en code 0 et
   écrivait une mauvaise vignette. Seules --rect <valeur> et --largeur
   <valeur> sont acceptées, une fois chacune, valeur présente ; --largeur
   est un entier d'au moins 8. Tout le reste : le mode d'emploi, code 1,
   rien d'écrit, et Edge n'est pas lancé. */
const OPTIONS_REFUSEES = [
    ['--rect=480,240,640,400'], ['--rect'], ['--rects', '480,240,640,400'], ['--largeur=640'], ['--larguer', '320'],
    ['--rect', '--largeur', '320'], ['--largeur', '320', '--largeur', '640'], ['--largeur'],
    ['--largeur', '4'], ['--largeur', '-640'], ['--largeur', '640px'], ['--largeur', '64.5'], ['480,240,640,400']
];
test('options mal écrites, inconnues ou sans valeur : le mode d\'emploi, code 1, rien d\'écrit', () => dansUnDossier(dir => {
    for (const opts of OPTIONS_REFUSEES) {
        const cible = join(dir, 'x.webp');
        const r = vignette(dir, 'assets/img/og-banner.png', cible, ...opts);
        assert.equal(r.status, 1, `[${opts.join(' ')}] : code ${r.status}, ${r.stdout}${r.stderr}`);
        assert.match(r.stderr, /usage : node tools\/vignette\.mjs <source> <cible\.webp>/, `[${opts.join(' ')}]`);
        assert.ok(!existsSync(cible), `[${opts.join(' ')}] : cible écrite`);
        assert.deepEqual(r.restes, [], `[${opts.join(' ')}] : resté dans le dossier temporaire`);
    }
}));

test('encodage réel par Edge : WebP 16:10 de 150 Ko au plus', { skip: SANS_EDGE }, () => dansUnDossier(dir => {
    const out = join(dir, 'banniere.webp');
    const r = vignette(dir, 'assets/img/og-banner.png', out);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(r.restes, [], 'resté dans le dossier temporaire');
    const buf = readFileSync(out);
    assert.deepEqual(webpSize(buf), { width: 1008, height: 630 });
    assert.ok(buf.length <= PLAFOND, `${buf.length} octets`);
    // 24 Ko dès la première qualité : c'est elle qui doit être gardée (la
    // plus haute qui passe ; des qualités rangées à l'envers donneraient 0,5).
    assert.match(r.stdout, /qualité 0\.9,/);
}));

/* Relevé le 09/10 : la source du test précédent fait 24 Ko, elle passe sous
   le plafond dès la qualité 0,9 et ne prouve donc rien sur lui. Celle-ci, un
   grain gris d'amplitude 8 tiré d'une graine fixe, fait 206 Ko en 0,9 et
   127 Ko en 0,84 (Edge du 09/10) : l'outil doit baisser la qualité. */
test('plafond de 150 Ko : la qualité baisse jusqu\'à passer dessous', { skip: SANS_EDGE }, () => dansUnDossier(dir => {
    const alea = hasard(42);
    writeFileSync(join(dir, 'grain.png'), png(1280, 800, () => {
        const v = 128 + Math.round((alea() - 0.5) * 16);
        return [v, v, v];
    }));
    const out = join(dir, 'grain.webp');
    const r = vignette(dir, join(dir, 'grain.png'), out);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(r.restes, [], 'resté dans le dossier temporaire');
    const buf = readFileSync(out);
    assert.deepEqual(webpSize(buf), { width: 1280, height: 800 });
    assert.ok(buf.length <= PLAFOND, `${buf.length} octets`);
    // Si la source passait déjà en 0,9, ce test ne prouverait plus rien.
    const qualite = Number(r.stdout.match(/qualité ([\d.]+)/)?.[1]);
    assert.ok(qualite < 0.9, `qualité ${qualite} : la source ne force plus la baisse (${r.stdout})`);
}));

/* Le repli de l'outil quand aucune qualité ne passe. Relevé le 24/11 : un
   bruit RVB plein de 800x500, tiré d'une graine fixe, pèse 338 Ko en
   qualité 0,9 et 212 Ko en 0,5 (Edge du 24/11). L'outil doit sortir en
   erreur sans rien écrire. Si un Edge futur faisait passer cette source, le
   test tomberait (code 0) au lieu de devenir vide. */
test('plus de 150 Ko même en qualité 0,5 : l\'erreur, et rien n\'est écrit', { skip: SANS_EDGE }, () => dansUnDossier(async dir => {
    const alea = hasard(7);
    writeFileSync(join(dir, 'bruit.png'), png(800, 500, () => [0, 0, 0].map(() => Math.floor(alea() * 256))));
    const cible = join(dir, 'bruit.webp');
    const r = vignette(dir, join(dir, 'bruit.png'), cible);
    assert.equal(r.status, 1, `${r.stdout}${r.stderr}`);
    assert.match(r.stderr, /plus de 150 Ko même en qualité 0,5/);
    assert.ok(!existsSync(cible), 'cible écrite');
    assert.deepEqual(r.restes, [], 'resté dans le dossier temporaire');
    assert.deepEqual(await processusDe(r.tmp), [], 'processus d\'Edge encore en vie après l\'outil');
}));

test('recadrage réel : le rectangle 16:10 centré, ni étiré ni décalé', { skip: SANS_EDGE }, () => dansUnDossier(async dir => {
    writeFileSync(join(dir, 'zones.png'), zones());
    const out = join(dir, 'zones.webp');
    const r = vignette(dir, join(dir, 'zones.png'), out);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(r.restes, [], 'resté dans le dossier temporaire');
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
    assert.deepEqual(r.restes, [], 'resté dans le dossier temporaire');
    const webp = readFileSync(out);
    assert.deepEqual(webpSize(webp), { width: 320, height: 200 });
    const vu = await pixels(webp, [[16, 16], [303, 16], [16, 183], [303, 183], [160, 100]]);
    assert.deepEqual(vu.map(teinte), ['vert', 'vert', 'vert', 'vert', 'vert']);
}));

/* Les formats de source autres que PNG (les autres tests) : JPEG, en .jpg et
   en .JPEG capitales, et WebP. Les sources sont la source à zones réencodée
   par Edge. Le WebP est réécrit sur place, comme Battle of Roles au plan
   (tâche 2) : la source est lue en entier avant l'écriture. */
test('formats de source : JPEG (.jpg, .JPEG) et WebP réécrit sur place', { skip: SANS_EDGE }, () => dansUnDossier(async dir => {
    const [jpeg, webp] = await avecEdge(async edge => [await encoder(edge, zones(), 'image/jpeg'), await encoder(edge, zones(), 'image/webp')]);
    // Edge rend du PNG pour un type qu'il n'encode pas : les sources sont vérifiées.
    assert.deepEqual([...jpeg.subarray(0, 3)], [0xff, 0xd8, 0xff], 'pas un JPEG');
    assert.deepEqual(webpSize(webp), { width: 1600, height: 800 });
    const cas = [['zones.jpg', jpeg, 'jpg.webp'], ['zones.JPEG', jpeg, 'JPEG.webp'], ['zones.webp', webp, 'zones.webp']];
    const sorties = [];
    for (const [nom, octets, cible] of cas) {
        writeFileSync(join(dir, nom), octets);
        const r = vignette(dir, join(dir, nom), join(dir, cible));
        assert.equal(r.status, 0, `${nom} : ${r.stderr}`);
        assert.match(r.stdout, /source 1600x800, rectangle 160,0,1280,800/, nom);
        assert.deepEqual(r.restes, [], `${nom} : resté dans le dossier temporaire`);
        sorties.push(readFileSync(join(dir, cible)));
        assert.deepEqual(webpSize(sorties.at(-1)), { width: 1280, height: 800 }, nom);
    }
    const points = [[16, 16], [1263, 783], [640, 440], [300, 440]];
    const vus = await avecEdge(async edge => {
        const vus = [];
        for (const s of sorties) vus.push((await lire(edge, s, points)).map(teinte));
        return vus;
    });
    for (const [k, [nom]] of cas.entries()) assert.deepEqual(vus[k], ['bleu', 'bleu', 'vert', 'bleu'], nom);
}));

/* ─── main() quand close() échoue ───
   Relevé le 09/10 : avec `finally { await edge.close(); }`, l'erreur de
   close() (un EBUSY sur le profil) remplaçait celle de l'outil, « rectangle
   1200x630 pas en 16:10 ». La première erreur reste celle rendue : celle de
   close() part alors sur stderr, en secondaire, et n'est relancée que si
   l'outil a réussi. Edge est une doublure : `valeurs` sont les résultats
   successifs de Runtime.evaluate, close() rejette avec `fermeture`. */
function edgeFactice(valeurs, fermeture = null) {
    const edge = {
        fermetures: 0,
        page: {
            send: async method => {
                if (method !== 'Runtime.evaluate') throw new Error(`doublure : ${method} non prévu`);
                return { result: { value: valeurs.shift() } };
            }
        },
        close: async () => {
            edge.fermetures++;
            if (fermeture) throw fermeture;
        }
    };
    return edge;
}
const ebusy = () => Object.assign(new Error('EBUSY: resource busy or locked, rmdir \'capture-x\''), { code: 'EBUSY' });
const OG = join(ROOT, 'assets/img/og-banner.png');
const ecrit = appels => appels.mock.calls.map(c => c.arguments.join(' ')).join('\n');

test('main() : outil en échec et close() en échec, l\'erreur de l\'outil est rendue, celle de close() part sur stderr', (t) => dansUnDossier(async dir => {
    const erreurs = t.mock.method(console, 'error', () => {});
    const edge = edgeFactice([[1440, 900]], ebusy());
    const cible = join(dir, 'x.webp');
    await assert.rejects(main([OG, cible, '--rect', '0,0,1200,630'], { lancer: async () => edge }), /rectangle 1200x630 pas en 16:10/);
    assert.equal(edge.fermetures, 1, 'Edge pas fermé');
    assert.match(ecrit(erreurs), /EBUSY/, 'erreur de close() perdue');
    assert.ok(!existsSync(cible), 'cible écrite');
}));

test('main() : outil réussi et close() en échec, l\'erreur de close() est rendue', (t) => dansUnDossier(async dir => {
    t.mock.method(console, 'log', () => {});
    const erreurs = t.mock.method(console, 'error', () => {});
    const edge = edgeFactice([[1440, 900], { b64: Buffer.from('webp').toString('base64'), quality: 0.9, octets: 4 }], ebusy());
    await assert.rejects(main([OG, join(dir, 'x.webp')], { lancer: async () => edge }), /EBUSY/);
    assert.equal(edge.fermetures, 1, 'Edge pas fermé');
    assert.equal(erreurs.mock.callCount(), 0, `écrit sur stderr : ${ecrit(erreurs)}`);
}));

test('main() : outil en échec et close() réussi, l\'erreur de l\'outil, rien sur stderr', (t) => dansUnDossier(async dir => {
    const erreurs = t.mock.method(console, 'error', () => {});
    const edge = edgeFactice([[1440, 900]]);
    await assert.rejects(main([OG, join(dir, 'x.webp'), '--rect', '0,0,1200,630'], { lancer: async () => edge }), /rectangle 1200x630 pas en 16:10/);
    assert.equal(edge.fermetures, 1, 'Edge pas fermé');
    assert.equal(erreurs.mock.callCount(), 0, `écrit sur stderr : ${ecrit(erreurs)}`);
}));

// GIF de 1x1 pixel, qu'Edge saurait décoder : refusé pour son format seul.
const GIF = Buffer.from('R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==', 'base64');

/* Edge n'est pas lancé : l'outil tourne avec un EDGE qui n'existe pas, et
   tout launch() y échoue en spawn ENOENT, sans le message attendu. Relevé le
   25/11 (revue de la tâche 1) : avec le vrai Edge, `restes` vide ne prouvait
   rien, close() supprime le profil et son TEMP ; le refus déplacé après
   launch() passait en vert. Le témoin montre que l'outil lit bien cet EDGE :
   une source acceptée y tombe en ENOENT. */
test('format refusé : l\'erreur, rien n\'est écrit, Edge n\'est pas lancé', () => dansUnDossier(dir => {
    const absent = { EDGE: join(dir, 'absent', 'msedge.exe') };
    const temoin = vignetteAvec(absent, dir, 'assets/img/og-banner.png', join(dir, 'temoin.webp'));
    assert.match(temoin.stderr, /spawn .*absent.*ENOENT/, `témoin : l'outil n'a pas lancé l'EDGE absent (${temoin.stderr})`);
    // Relevé le 25/11 (revue de la tâche 1) : sans écouteur d'erreur sur le
    // processus, l'ENOENT faisait tomber l'outil, profil laissé sur le disque.
    assert.equal(temoin.status, 1, `témoin : ${temoin.stderr}`);
    assert.deepEqual(temoin.restes, [], 'témoin : resté dans le dossier temporaire après un Edge introuvable');
    writeFileSync(join(dir, 'x.gif'), GIF);
    const cible = join(dir, 'x.webp');
    const r = vignetteAvec(absent, dir, join(dir, 'x.gif'), cible);
    assert.equal(r.status, 1, `${r.stdout}${r.stderr}`);
    assert.match(r.stderr, /format non pris en charge : \.gif/);
    assert.ok(!existsSync(cible), 'cible écrite');
    assert.deepEqual(r.restes, [], 'resté dans le dossier temporaire');
}));

/* ─── launch() et son point DevTools ───
   Relevé le 25/11 (revue de la tâche 1) : launch() tirait un port au hasard
   entre 9300 et 9899 et lisait /json/version sur ce port sans vérifier qu'il
   était à l'Edge lancé. Un autre écouteur pouvait le tenir : pendant la
   revue, l'Edge sans interface d'une autre session écoutait sur 9813.
   launch() se serait branché sur ce navigateur, l'outil y aurait travaillé
   et close() l'aurait fermé. Un écouteur d'autre chose faisait échouer
   launch(), et rien ne rattrapait cet échec : Edge restait en vie, son
   profil sur le disque. Maintenant Edge choisit un port libre
   (--remote-debugging-port=0) et l'écrit dans <profil>/DevToolsActivePort,
   que launch() lit : le point est à cet Edge par construction.
   Vérifié sur Edge lui-même : edge://version, ouvert dans la page pilotée,
   montre la ligne de commande et le profil du navigateur qui la porte.
   La même ligne porte les deux --disable-* de launch() (mise à jour des
   composants, réseau de fond). Enfin close() d'un Edge sain : Edge est
   prié de se fermer (Browser.close) et sort de lui-même, bien avant
   l'attente de 30 s passée ici ; sans la demande, close() attendrait les
   30 s puis l'arrêterait. */
test('launch() : Edge choisit son port DevTools, et la page pilotée est dans l\'Edge de ce profil', { skip: SANS_EDGE, timeout: 90000 }, () => dansUnDossier(async dir => {
    const { edge, profil } = await lancerDans(dir);
    let ferme = false;
    try {
        const charge = edge.page.once('Page.loadEventFired');
        await edge.page.send('Page.navigate', { url: 'edge://version' });
        assert.ok(await aTemps(charge, 10000), 'edge://version pas chargé en 10 s');
        const texte = await evaluer(edge.page, 'document.body.innerText');
        assert.ok(texte.includes(profil), `la page pilotée n'est pas dans l'Edge du profil ${basename(profil)}`);
        assert.match(texte, /--remote-debugging-port=0(\s|$)/, 'port DevTools choisi par launch(), pas par Edge');
        for (const option of ['--disable-component-update', '--disable-background-networking']) {
            assert.ok(texte.includes(option), `${option} absent de la ligne de commande d'Edge`);
        }
        const t = Date.now();
        ferme = true;
        await edge.close({ attente: 30000 });
        assert.ok(Date.now() - t < 15000, `close() d'un Edge sain a mis ${Date.now() - t} ms : Edge pas prié de se fermer`);
    } finally {
        if (!ferme) await edge.close();
    }
    assert.deepEqual(readdirSync(dir), [], 'resté dans le dossier temporaire');
}));

/* Un Edge qui s'arrête avant d'ouvrir DevTools, joué par Node lui-même : il
   refuse les options d'Edge et sort tout de suite, sans jamais ouvrir de
   point DevTools. Avant (revue du 25/11), launch() interrogeait son port
   pendant 10 s au moins, puis échouait sans rien nettoyer : le profil
   restait. L'échec doit arriver tout de suite, avec sa raison, et ne rien
   laisser derrière lui. Pas besoin d'Edge pour ce test. */
test('Edge arrêté au lancement : l\'erreur tout de suite, ni profil ni processus restants', () => dansUnDossier(async dir => {
    const cible = join(dir, 'x.webp');
    const t = Date.now();
    const r = vignetteAvec({ EDGE: process.execPath }, dir, 'assets/img/og-banner.png', cible);
    const duree = Date.now() - t;
    assert.equal(r.status, 1, `${r.stdout}${r.stderr}`);
    assert.match(r.stderr, /Edge s'est arrêté avant d'ouvrir DevTools \(code \d+\)/);
    assert.ok(duree < 8000, `${duree} ms avant l'erreur`);
    assert.ok(!existsSync(cible), 'cible écrite');
    assert.deepEqual(r.restes, [], 'resté dans le dossier temporaire');
    assert.deepEqual(await processusDe(r.tmp), [], 'processus encore en vie après l\'outil');
}));

/* Lancement raté alors qu'Edge tourne. La revue du 25/11 citait une page
   absente de /json/list et une connexion DevTools refusée : avant, Edge
   restait en vie et le profil sur le disque. Joué ici en remplaçant le
   fetch de launch() le temps du lancement : l'adresse de la page qu'il rend
   mène à une page qui n'existe pas, et la connexion échoue avec Edge en vie.
   launch() doit rendre une erreur lisible, arrêter Edge lui-même (sans
   attendre les 10 s de son garde-fou) et supprimer le profil. */
/* fetch de launch() remplacé le temps d'un test : dans la liste des cibles
   d'Edge, l'adresse DevTools de la page mène à une page qui n'existe pas.
   `avant()` joue à chaque appel, avant la réponse. Rend la fonction qui
   remet le vrai fetch. */
function fetchVersPageInexistante(avant = async () => {}) {
    const vraiFetch = globalThis.fetch;
    globalThis.fetch = async (...args) => {
        const cibles = await (await vraiFetch(...args)).json();
        await avant();
        const fausse = c => c.type === 'page' ? { ...c, webSocketDebuggerUrl: c.webSocketDebuggerUrl.replace(/[^/]+$/, 'inexistante') } : c;
        return { ok: true, json: async () => Array.isArray(cibles) ? cibles.map(fausse) : cibles };
    };
    return () => { globalThis.fetch = vraiFetch; };
}

test('launch() raté avec Edge en vie : l\'erreur, Edge arrêté, profil supprimé', { skip: SANS_EDGE }, () => dansUnDossier(async dir => {
    const remettre = fetchVersPageInexistante();
    try {
        const t = Date.now();
        await assert.rejects(lancerDans(dir), /connexion DevTools impossible/);
        assert.ok(Date.now() - t < 8000, `${Date.now() - t} ms avant l'erreur`);
        assert.deepEqual(await processusDe(dir), [], 'Edge encore en vie après l\'échec de launch()');
        assert.deepEqual(readdirSync(dir), [], 'resté dans le dossier temporaire');
    } finally {
        remettre();
        await tuer(dir);
    }
}));

/* Relecture du 26/11 : Ctrl+C pendant le lancement laissait Edge et son
   profil (Node tué par défaut, et Edge ne meurt pas avec lui sous Windows).
   Les outils passent un signal d'abandon à launch(). Abandonné d'avance :
   rien n'est lancé ni créé. Abandonné Edge lancé (au premier appel de la
   liste des cibles) : la raison de l'abandon, Edge arrêté, profil supprimé. */
test('launch() abandonné : la raison, Edge arrêté, profil supprimé', { skip: SANS_EDGE }, () => dansUnDossier(async dir => {
    // Un launch() qui ignore l'abandon rend un Edge ouvert : fermé tout de
    // suite, pour que le test échoue au lieu de garder node --test en vie
    // (vu en rouge le 26/11 contre l'ancien outil).
    const launch = async options => { const edge = await lancerEdge(options); await edge.close(); return edge; };
    await assert.rejects(launch({ racine: dir, signal: AbortSignal.abort(new Error('abandonné d\'avance')) }), /abandonné d'avance/);
    assert.deepEqual(readdirSync(dir), [], 'profil créé malgré l\'abandon');
    const abandon = new AbortController(), vraiFetch = globalThis.fetch;
    globalThis.fetch = async (...args) => { abandon.abort(new Error('Ctrl+C simulé')); return vraiFetch(...args); };
    try {
        const t = Date.now();
        await assert.rejects(launch({ racine: dir, signal: abandon.signal }), /Ctrl\+C simulé/);
        assert.ok(Date.now() - t < 8000, `${Date.now() - t} ms avant l'erreur`);
        assert.deepEqual(await processusDe(dir), [], 'Edge encore en vie après l\'abandon');
        assert.deepEqual(readdirSync(dir), [], 'profil resté dans le dossier temporaire');
    } finally {
        globalThis.fetch = vraiFetch;
        await tuer(dir);
    }
}));

/* Relevé le 09/10 : un rectangle refusé ferme Edge juste après son démarrage.
   Edge garde alors son profil verrouillé 600 à 650 ms après Browser.close,
   close() n'attendait que 500 ms avant de le supprimer, et l'EBUSY de cette
   suppression remplaçait l'erreur de l'outil (4 lancements sur 6, mesuré).
   Trois lancements à la suite : la course ne se perd pas à tous les coups.
   Rien ne doit rester dans le dossier temporaire de chaque lancement : une
   correction qui avalerait l'erreur de suppression y laisserait le profil.
   Relevé ensuite (revue de la tâche 2) : un enfant d'Edge peut survivre au
   processus principal et tenir le profil (voir plus bas). Aucun processus
   dont la ligne de commande nomme ce dossier ne doit survivre à l'outil. */
test('rectangle refusé : l\'erreur de l\'outil arrive telle quelle, profil d\'Edge supprimé', { skip: SANS_EDGE }, () => dansUnDossier(async dir => {
    for (let k = 1; k <= 3; k++) {
        const r = vignette(dir, 'assets/img/og-banner.png', join(dir, 'x.webp'), '--rect', '0,0,1200,630');
        assert.equal(r.status, 1, `lancement ${k} : ${r.stderr}`);
        assert.match(r.stderr, /rectangle 1200x630 pas en 16:10/, `lancement ${k}`);
        assert.deepEqual(r.restes, [], `lancement ${k} : resté dans le dossier temporaire`);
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

/* Edge lancé avec son profil dans `dir` (option racine de launch()). Rend
   Edge et le chemin du profil. */
async function lancerDans(dir) {
    const edge = await launch({ racine: dir });
    return { edge, profil: edge.profil };
}

/* Un survivant : PowerShell ouvre `fichier` sans partage et le garde `ms`
   millisecondes. Rendu quand le fichier est ouvert. Avec `cache`, le chemin
   passe par l'environnement : la ligne de commande ne le nomme pas, comme
   pour un tiers qui tient un fichier (un antivirus qui l'analyse). Un
   fichier qui ne s'ouvre pas fait sortir PowerShell en erreur, avant
   « ouvert » ; pas ouvert au bout de `delai` ms, PowerShell est arrêté et
   la promesse rejetée (revue finale du lot 2). */
function survivant(fichier, ms, { cache = false, delai = 20000 } = {}) {
    const chemin = cache ? '$env:SURVIVANT_FICHIER' : `'${fichier.replaceAll("'", "''")}'`;
    const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
        `$ErrorActionPreference = 'Stop'; $f = [IO.File]::Open(${chemin}, 'OpenOrCreate', 'ReadWrite', 'None'); 'ouvert'; Start-Sleep -Milliseconds ${ms}; $f.Close()`],
        { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, env: { ...process.env, SURVIVANT_FICHIER: fichier } });
    let err = '', timer;
    p.stderr.on('data', d => { err += d; });
    return new Promise((res, rej) => {
        timer = setTimeout(() => {
            p.kill();
            rej(new Error(`survivant : ${fichier} pas ouvert après ${delai} ms, PowerShell arrêté`));
        }, delai);
        p.stdout.once('data', () => res(p));
        p.once('error', rej);
        p.once('exit', code => rej(new Error(`survivant sorti (${code}) avant d'ouvrir ${fichier} : ${err}`)));
    }).finally(() => clearTimeout(timer));
}

// En vie ? process.kill(pid, 0) n'envoie rien : ESRCH si le processus est sorti.
const vivant = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };

/* Relevé à la revue finale du lot 2 : lancerDans changeait process.env.TEMP
   autour d'un await (launch() créait son profil dans os.tmpdir()). La
   racine du profil est maintenant une option de launch(), qui rend aussi
   le chemin du profil : TEMP n'est plus touché, et chaque test trouve son
   profil sans chercher un dossier capture-* dans un %TEMP% partagé. */
test('launch({ racine }) : le profil est créé dans la racine donnée, launch() le rend, TEMP n\'est pas touché', { skip: SANS_EDGE }, () => dansUnDossier(async dir => {
    const temp = process.env.TEMP;
    const edge = await launch({ racine: dir });
    try {
        assert.equal(process.env.TEMP, temp, 'TEMP changé');
        assert.equal(typeof edge.profil, 'string', 'chemin du profil non rendu');
        assert.ok(basename(edge.profil).startsWith('capture-'), edge.profil);
        assert.deepEqual(readdirSync(dir), [basename(edge.profil)], 'profil hors de la racine donnée');
    } finally {
        await edge.close();
    }
    assert.deepEqual(readdirSync(dir), [], 'resté dans la racine');
}));

/* Relevé le 02/12 (vérification finale du lot 4) : lancée depuis un terminal
   qui porte __COMPAT_LAYER (Windows la pose sur les processus nés d'un
   programme d'installation ou de l'assistant de compatibilité, et tous
   leurs descendants en héritent), msedge.exe se relance lui-même avec
   --edge-skip-compat-layer-relaunch et sort en code 0 : launch() suivait un
   processus déjà mort, « Edge s'est arrêté avant d'ouvrir DevTools (code 0) »
   à chaque lancement (8 sur 8), et le vrai Edge restait orphelin. launch()
   retire cette variable de l'environnement qu'il donne à Edge. */
test('launch({ env }) : un __COMPAT_LAYER hérité est retiré, Edge ne se relance pas ailleurs, close() ne laisse rien', { skip: SANS_EDGE }, () => dansUnDossier(async dir => {
    const edge = await launch({ racine: dir, env: { ...process.env, __COMPAT_LAYER: 'DetectorsAppHealth' } });
    try {
        assert.equal(await evaluer(edge.page, '1 + 1'), 2, 'page non pilotée');
        assert.ok((await processusDe(edge.profil)).length > 0, 'aucun processus ne nomme le profil');
    } finally {
        await edge.close();
    }
    assert.deepEqual(await processusDe(edge.profil), [], 'un Edge survit à close()');
    assert.deepEqual(readdirSync(dir), [], 'resté dans la racine');
}));

/* Relevé à la revue finale du lot 2 : trois tests lançaient leur survivant
   (un PowerShell) entre lancerDans() et le try qui ferme Edge. Un PowerShell
   qui traîne ou échoue laissait Edge en vie, et node --test ne sortait plus
   (vu une fois : 804 s, deux Edge orphelins). avecEdgeDans ouvre le try
   juste après le lancement ; tout processus gardé est arrêté dans le
   finally, puis Edge fermé s'il ne l'a pas été. Et un survivant qui n'a pas
   ouvert son fichier dans son délai est arrêté, avec une erreur. */
async function avecEdgeDans(dir, fn) {
    const { edge, profil } = await lancerDans(dir);
    const gardes = [];
    let ferme = false, echec = false;
    try {
        return await fn({
            edge: { ...edge, close: options => { ferme = true; return edge.close(options); } },
            profil,
            garder: async demarrage => { const p = await demarrage; gardes.push(p); return p; }
        });
    } catch (e) {
        echec = true;
        throw e;
    } finally {
        for (const p of gardes) p.kill();
        // Relecture du 26/11 : une erreur de close() ne remplace pas celle
        // du test (même règle que puisFermer).
        if (!ferme) {
            try {
                await edge.close();
            } catch (e) {
                if (!echec) throw e;
                console.error(`(erreur secondaire, à la fermeture d'Edge : ${e?.message ?? e})`);
            }
        }
    }
}

test('avecEdgeDans : un survivant qui ne démarre pas, Edge est fermé et le profil supprimé quand même', { skip: SANS_EDGE || SANS_WINDOWS }, () => dansUnDossier(async dir => {
    let profil;
    await assert.rejects(avecEdgeDans(dir, async ctx => {
        profil = ctx.profil;
        // Dossier absent : PowerShell ne peut pas ouvrir le fichier et sort en erreur.
        await ctx.garder(survivant(join(ctx.profil, 'absent', 'tenu.lock'), 60000));
    }), /survivant sorti \(1\) avant d'ouvrir/);
    assert.deepEqual(await processusDe(profil), [], 'Edge encore en vie');
    assert.deepEqual(readdirSync(dir), [], 'resté dans le dossier temporaire');
}));

test('survivant : pas ouvert dans son délai, PowerShell est arrêté et l\'erreur le dit', { skip: SANS_WINDOWS }, () => dansUnDossier(async dir => {
    const fichier = join(dir, 'tenu.lock');
    await assert.rejects(survivant(fichier, 60000, { delai: 1 }), /survivant : .*tenu\.lock pas ouvert après 1 ms, PowerShell arrêté/);
    // Le temps que Windows retire le processus arrêté de sa liste.
    const limite = Date.now() + 5000;
    while ((await processusDe(fichier)).length && Date.now() < limite) await new Promise(r => setTimeout(r, 100));
    assert.deepEqual(await processusDe(fichier), [], 'PowerShell encore en vie');
}));

test('close() : un processus du profil qui survit à Edge est attendu, puis le profil supprimé', { skip: SANS_EDGE || SANS_WINDOWS }, () => dansUnDossier(dir => avecEdgeDans(dir, async ({ edge, profil, garder }) => {
    // 8 s : plus que les 5,5 s de réessais de la suppression (24/11).
    const p = await garder(survivant(join(profil, 'tenu.lock'), 8000));
    // Attendu, pas arrêté : sorti de lui-même, en code 0. Un close() qui
    // arrêterait les processus du profil tout de suite libérerait aussi le
    // fichier ; seul ce code le distingue (process.kill donne 1 sous Windows).
    const sortie = new Promise(res => p.once('exit', res));
    await edge.close();
    assert.ok(!vivant(p.pid), 'close() a rendu la main, le survivant tourne encore');
    assert.equal(await sortie, 0, 'survivant arrêté au lieu d\'être attendu');
    assert.ok(!existsSync(profil), 'profil resté');
    assert.deepEqual(readdirSync(dir), [], 'resté dans le dossier temporaire');
})));

test('close() : un survivant qui ne sort pas est arrêté au bout de l\'attente', { skip: SANS_EDGE || SANS_WINDOWS, timeout: 30000 }, () => dansUnDossier(dir => avecEdgeDans(dir, async ({ edge, profil, garder }) => {
    const p = await garder(survivant(join(profil, 'tenu.lock'), 120000));
    const t = Date.now();
    await edge.close({ attente: 1000 });
    assert.ok(Date.now() - t < 20000, `close() a mis ${Date.now() - t} ms`);
    assert.ok(!vivant(p.pid), 'survivant pas arrêté');
    assert.ok(!existsSync(profil), 'profil resté');
    assert.deepEqual(readdirSync(dir), [], 'resté dans le dossier temporaire');
})));

/* Même lancement raté, et le nettoyage échoue aussi : un tiers (joué par un
   PowerShell qui ne nomme pas le profil, comme un antivirus) tient un
   fichier du profil plus longtemps que les 5,5 s de réessais de la
   suppression. Relevé à la revue finale du lot 2 : l'erreur de la
   suppression remplaçait celle du lancement. L'erreur du lancement doit
   rester celle rendue, celle du nettoyage part sur stderr. */
test('launch() raté et nettoyage en échec : l\'erreur du lancement est rendue, celle du nettoyage part sur stderr', { skip: SANS_EDGE || SANS_WINDOWS, timeout: 60000 }, (t) => dansUnDossier(async dir => {
    const erreurs = t.mock.method(console, 'error', () => {});
    let tiers = null;
    // Le profil est dans `dir` (racine passée à launch()) : rien d'autre ne s'y crée.
    const remettre = fetchVersPageInexistante(async () => {
        tiers ??= await survivant(join(dir, readdirSync(dir).find(n => n.startsWith('capture-')), 'tenu.lock'), 12000, { cache: true });
    });
    try {
        await assert.rejects(lancerDans(dir), /connexion DevTools impossible/);
        assert.ok(tiers, 'le tiers n\'a pas été lancé');
        assert.match(erreurs.mock.calls.map(c => c.arguments.join(' ')).join('\n'), /E[A-Z]+/, 'erreur du nettoyage perdue');
    } finally {
        remettre();
        tiers?.kill();
        await tuer(dir);
    }
}));

/* ─── attendreSortie et les pid repris ───
   Relevé le 25/11 (revue de la tâche 1) : attendreSortie listait les pid une
   fois, attendait sur cette liste, puis arrêtait ceux qui vivaient encore.
   Windows redonne vite le pid d'un processus sorti, et process.kill(pid, 0)
   dit seulement qu'un processus porte ce pid. Un enfant d'Edge sorti pendant
   l'attente, dont le pid passait à un processus sans rapport (une autre
   session, le serveur de développement), faisait attendre close() jusqu'au
   bout, puis ce processus était arrêté à sa place. Windows ne redonne pas un
   pid sur commande : la reprise est jouée par la liste (`lister`), qui
   nomme d'abord un vrai processus sans rapport, puis plus. */

/* Un processus sans rapport avec Edge : un Node qui attend. */
function sansRapport() {
    const p = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 120000)'], { stdio: 'ignore', windowsHide: true });
    return new Promise((res, rej) => {
        p.once('spawn', () => res(p));
        p.once('error', rej);
    });
}

test('attendreSortie : un pid repris par un processus sans rapport n\'est ni attendu ni arrêté', async () => {
    const p = await sansRapport();
    try {
        let appels = 0;
        const lister = async () => appels++ ? [] : [p.pid];
        const t = Date.now();
        await attendreSortie('profil', 3000, { lister });
        assert.ok(Date.now() - t < 1500, `${Date.now() - t} ms d'attente sur un pid qui ne nomme plus le profil`);
        assert.ok(vivant(p.pid), 'processus sans rapport arrêté');
    } finally {
        p.kill();
    }
});

test('attendreSortie : au bout de l\'attente, seuls les processus encore listés sont arrêtés', async () => {
    // `enfant` joue un enfant d'Edge qui ne sort pas, listé tant qu'il vit ;
    // `autre`, le pid d'un enfant sorti, repris par un processus sans rapport.
    const enfant = await sansRapport(), autre = await sansRapport();
    try {
        let premiere = true;
        const lister = async () => {
            if (premiere) {
                premiere = false;
                return [enfant.pid, autre.pid];
            }
            return vivant(enfant.pid) ? [enfant.pid] : [];
        };
        await attendreSortie('profil', 1000, { lister });
        assert.ok(!vivant(enfant.pid), 'processus du profil pas arrêté');
        assert.ok(vivant(autre.pid), 'processus sans rapport arrêté');
    } finally {
        enfant.kill();
        autre.kill();
    }
});

/* Relevé le 24/11 (revue de la tâche 1) : Edge écrit dans TEMP hors de son
   profil. Les .tmp et scoped_dir* y naissent dès le lancement ;
   Importer_0_4 et cv_debug.log vers 2,7 s après (sonde, 3 lancements sur
   3), trop tard pour les lancements courts des tests de l'outil. Edge est
   donc gardé 4 s, et rien ne doit paraître hors du profil pendant qu'il
   tourne, puis rien du tout après close(). */
test('launch() : Edge n\'écrit rien dans TEMP hors de son profil', { skip: SANS_EDGE }, () => dansUnDossier(async dir => {
    const { edge, profil } = await lancerDans(dir);
    try {
        await new Promise(r => setTimeout(r, 4000));
        assert.deepEqual(readdirSync(dir), [basename(profil)], 'écrit hors du profil');
    } finally {
        await edge.close();
    }
    assert.deepEqual(readdirSync(dir), [], 'resté dans le dossier temporaire');
}));

/* ─── close() quand Edge ne répond plus ───
   Relevé le 24/11 (revue de la tâche 1) : close() attendait la réponse à
   Browser.close avant d'armer son garde-fou, et la connexion DevTools ne
   rejetait jamais un appel en attente quand elle se fermait. Un Edge mort
   (plantage, arrêt extérieur) ou figé ne répond jamais : close() ne rendait
   pas la main, le profil restait, et la suite de tests, sans délai par
   défaut, serait restée pendue. Les deux cas sont joués pour de vrai : Edge
   tué, puis Edge suspendu. Chaque attente est bornée par le test, qui arrête
   lui-même les processus restants pour ne rien laisser derrière lui. */

/* Vrai si `promesse` est tenue avant `ms` millisecondes, faux si elle traîne
   (sans l'attendre plus) ; son rejet passe tel quel. */
async function aTemps(promesse, ms) {
    let timer;
    const delai = new Promise(res => { timer = setTimeout(() => res(false), ms); });
    try {
        return await Promise.race([promesse.then(() => true), delai]);
    } finally {
        clearTimeout(timer);
    }
}

async function tuer(chemin) {
    for (const pid of await processusDe(chemin)) {
        try { process.kill(pid); } catch { /* sorti entre-temps */ }
    }
}

/* Suspend des processus (NtSuspendProcess, l'appel du « Suspendre » des
   outils de Windows) : ils vivent, mais ne répondent plus à rien. Un enfant
   d'Edge de courte durée peut sortir entre la liste et la suspension
   (relevé le 24/11 sous charge) : il est noté « parti ». Le test vérifie
   ensuite qu'Edge ne répond vraiment plus. Rend l'état de chaque pid. `entre`
   est du PowerShell joué entre Get-Process ($x, pour le pid $p) et la
   suspension : le test de figer y fait sortir le processus. Sorti après
   Get-Process (voir le test qui suit), il est noté « parti » lui aussi : son
   handle ne se lit plus, ou NtSuspendProcess rend
   STATUS_PROCESS_IS_TERMINATING. Le try ne se montre pas ici : PowerShell
   5.1 rend déjà $null quand la lecture du handle échoue. */
const TERMINAISON = 0xC000010A | 0;   // STATUS_PROCESS_IS_TERMINATING, en entier signé comme PowerShell l'écrit
function figer(pids, { entre = '' } = {}) {
    const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
        `Add-Type -Namespace Sonde -Name Ntdll -MemberDefinition '[DllImport("ntdll.dll")] public static extern int NtSuspendProcess(IntPtr h);'; ` +
        `foreach ($p in $env:FIGER_PIDS.Split(',')) { $x = Get-Process -Id $p -ErrorAction SilentlyContinue; ${entre} ` +
        `$h = $null; if ($x) { try { $h = $x.Handle } catch {} }; ` +
        `if ($null -eq $h) { 'parti' } else { $s = [Sonde.Ntdll]::NtSuspendProcess($h); if ($s -eq ${TERMINAISON}) { 'parti' } else { $s } } }`],
        { encoding: 'utf8', windowsHide: true, env: { ...process.env, FIGER_PIDS: pids.join(',') } });
    assert.equal(r.status, 0, r.stderr);
    const etats = r.stdout.split(/\s+/).filter(Boolean);
    assert.equal(etats.length, pids.length, `suspension : ${r.stdout}${r.stderr}`);
    assert.ok(etats.every(e => e === '0' || e === 'parti'), `suspension : ${r.stdout}`);
    return etats;
}

/* Relevé le 25/11 (revue de la tâche 1) : un enfant d'Edge peut aussi sortir
   après Get-Process. Entre Get-Process et la lecture du handle, $x.Handle
   vaut $null : NtSuspendProcess échouait en « Impossible de convertir la
   valeur Null en type System.IntPtr » et rien n'était écrit pour ce pid
   (3 pid sur 16, suite lancée sous charge). Entre le handle et la
   suspension, NtSuspendProcess rend STATUS_PROCESS_IS_TERMINATING
   (-1073741558). Les deux sorties sont jouées pour de vrai sur un Node qui
   attend, avec le cas déjà traité (sorti avant Get-Process). Son pid ne
   peut pas être repris pendant figer : Node, bloqué dans spawnSync, garde
   un handle sur lui (tué juste avant figer, sans rendre la main à la
   boucle, il le garde aussi). Le vivant est le témoin : suspendu (0), pas
   noté « parti ». */
test('figer : un processus sorti avant ou après Get-Process est noté « parti », un vivant est suspendu', { skip: SANS_WINDOWS }, async () => {
    const sortir = 'Stop-Process -Id $p -Force; Wait-Process -Id $p -ErrorAction SilentlyContinue;';
    const cas = [
        { nom: 'vivant', attendu: '0' },
        { nom: 'sorti avant Get-Process', tue: true, attendu: 'parti' },
        { nom: 'sorti avant la lecture du handle', entre: sortir, attendu: 'parti' },
        { nom: 'sorti entre le handle et la suspension', entre: `$null = $x.Handle; ${sortir}`, attendu: 'parti' },
    ];
    for (const { nom, tue = false, entre = '', attendu } of cas) {
        const p = await sansRapport();
        try {
            if (tue) p.kill();
            assert.deepEqual(figer([p.pid], { entre }), [attendu], nom);
        } finally {
            p.kill();
        }
    }
});

const FERMEE = /connexion DevTools fermée/;

test('Edge mort : les appels en attente échouent, close() rend la main et supprime le profil', { skip: SANS_EDGE || SANS_WINDOWS }, () => dansUnDossier(async dir => {
    const { edge, profil } = await lancerDans(dir);
    const nonTraites = [];
    const noter = e => nonTraites.push(String(e?.message ?? e));
    process.on('unhandledRejection', noter);
    try {
        const calcul = edge.page.send('Runtime.evaluate', { expression: 'new Promise(() => {})', awaitPromise: true });
        const chargement = edge.page.once('Page.loadEventFired');
        // Une attente abandonnée, comme celle de capture() quand Page.navigate
        // échoue avant l'événement : son rejet ne doit pas faire tomber le processus.
        edge.page.once('Page.frameNavigated');
        await tuer(profil);
        assert.ok(await aTemps(assert.rejects(calcul, FERMEE), 10000), 'appel en cours jamais rejeté');
        assert.ok(await aTemps(assert.rejects(chargement, FERMEE), 10000), 'attente d\'événement jamais rejetée');
        assert.ok(await aTemps(assert.rejects(edge.page.send('Runtime.evaluate', { expression: '1' }), FERMEE), 10000), 'appel suivant jamais rejeté');
        assert.ok(await aTemps(edge.close({ attente: 1000 }), 20000), 'close() n\'a pas rendu la main en 20 s');
        assert.ok(!existsSync(profil), 'profil resté');
        assert.deepEqual(readdirSync(dir), [], 'resté dans le dossier temporaire');
        assert.deepEqual(nonTraites, [], 'rejet non traité');
    } finally {
        process.off('unhandledRejection', noter);
        await tuer(profil);
    }
}));

test('Edge figé : close() l\'arrête au bout de l\'attente et supprime le profil', { skip: SANS_EDGE || SANS_WINDOWS }, () => dansUnDossier(async dir => {
    const { edge, profil } = await lancerDans(dir);
    try {
        figer(await processusDe(profil));
        // Figé pour de vrai : pas de réponse en 1,5 s (un Edge sorti rejetterait l'appel).
        const sonde = edge.page.send('Runtime.evaluate', { expression: '1' }).catch(() => 'rejeté');
        assert.equal(await aTemps(sonde, 1500), false, 'Edge répond encore');
        assert.ok(await aTemps(edge.close({ attente: 1000 }), 20000), 'close() n\'a pas rendu la main en 20 s');
        assert.deepEqual(await processusDe(profil), [], 'processus d\'Edge encore en vie');
        assert.ok(!existsSync(profil), 'profil resté');
        assert.deepEqual(readdirSync(dir), [], 'resté dans le dossier temporaire');
    } finally {
        await tuer(profil);
    }
}));

/* Relevé le 24/11 : Edge tué (garde-fou, ou Edge mort), un fichier du profil
   reste verrouillé un instant alors qu'aucun processus d'Edge ne vit plus
   (EBUSY sur Default\Cache\No_Vary_Search\journal.baj, 1 fermeture sur 36
   sous charge, profil supprimable 500 ms après ; Defender analyse en temps
   réel). attendreSortie ne peut pas attendre un tel tiers : la suppression
   doit réessayer. Le tiers est joué par un PowerShell qui tient un fichier
   du profil sans le nommer sur sa ligne de commande. */
test('close() : un fichier du profil tenu un instant par un tiers, le profil est supprimé quand même', { skip: SANS_EDGE || SANS_WINDOWS }, () => dansUnDossier(dir => avecEdgeDans(dir, async ({ edge, profil, garder }) => {
    const p = await garder(survivant(join(profil, 'tenu.lock'), 4000, { cache: true }));
    assert.ok(!(await processusDe(profil)).includes(p.pid), 'le tiers nomme le profil : close() l\'attendrait');
    await edge.close();
    assert.ok(!existsSync(profil), 'profil resté');
    assert.deepEqual(readdirSync(dir), [], 'resté dans le dossier temporaire');
})));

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

/* Relevé à la revue finale du lot 2 : processusDe lançait PowerShell (ou
   ps) sans délai, et un WMI figé faisait pendre close() sans fin. Le
   listage a maintenant un délai (10 s par défaut, `delai` pour les tests) :
   passé ce délai, PowerShell est arrêté et l'erreur le dit. attendreSortie
   la laisse passer au lieu d'attendre. Le chemin ne nomme aucun processus :
   sans délai, la liste serait vide et rien ne serait arrêté. */
const PERSONNE = join(tmpdir(), `personne-${process.pid}-${Date.now()}`);

test('processusDe : un listage qui dépasse son délai est arrêté, avec une erreur claire', { skip: SANS_WINDOWS }, async () => {
    const t = Date.now();
    await assert.rejects(processusDe(PERSONNE, { delai: 1 }), /listage des processus sans réponse après 1 ms/);
    assert.ok(Date.now() - t < 5000, `${Date.now() - t} ms avant l'erreur`);
});

test('attendreSortie : un listage expiré la fait échouer tout de suite, sans attendre', { skip: SANS_WINDOWS }, async () => {
    const t = Date.now();
    await assert.rejects(attendreSortie(PERSONNE, 60000, { lister: c => processusDe(c, { delai: 1 }) }), /listage des processus sans réponse/);
    assert.ok(Date.now() - t < 5000, `${Date.now() - t} ms avant l'erreur`);
});

/* ─── Petits défauts de l'outil (revue finale du lot 2) ─── */

// Number('') vaut 0, Number('0x10') 16, Number('1e3') 1000, Number(' 1') 1 :
// « --rect ,,1600,1000 » passait pour 0,0,1600,1000.
test('--rect : chaque champ en chiffres seuls, sinon erreur claire', () => {
    for (const texte of [',,1600,1000', '0x10,0,16,10', '1e3,0,16,10', ' 1,2,16,10', '1, 2,16,10', '1,2,16,10 ', '+1,2,16,10', '1,2,16,10,']) {
        assert.throws(() => parseRect(texte), /x,y,l,h en entiers positifs/, `« ${texte} » accepté`);
    }
    assert.deepEqual(parseRect('0,0,1600,1000'), { x: 0, y: 0, l: 1600, h: 1000 });
});

/* L'encodage dans la page : un navigateur sans encodeur WebP rend un PNG
   (convertToBlob retombe sur image/png), que l'outil écrivait sous un nom
   en .webp. Le type du blob est vérifié. Et le message « plus de 150 Ko
   même en qualité 0,5 » est tiré du plafond et de la dernière qualité
   reçus, pas écrit en dur. Joué dans un contexte vm avec un canevas factice. */
async function encoderFactice({ type = 'image/webp', tailles = () => 1000 } = {}, max = MAX_OCTETS, qualites = [0.9, 0.5]) {
    class OffscreenCanvas {
        constructor(l, h) { this.l = l; this.h = h; }
        getContext() { return { drawImage() {} }; }
        async convertToBlob({ quality }) {
            const size = tailles(quality);
            return { type, size, arrayBuffer: async () => new Uint8Array(size).buffer };
        }
    }
    const ctx = createContext({ window: { __src: {} }, OffscreenCanvas, btoa, Uint8Array, String });
    // Ramené dans ce contexte-ci : un objet du contexte vm a un autre prototype.
    return JSON.parse(JSON.stringify(await new Script(`(${ENCODE})(${JSON.stringify({ x: 0, y: 0, l: 16, h: 10 })}, ${JSON.stringify({ largeur: 16, hauteur: 10 })}, ${max}, ${JSON.stringify(qualites)})`).runInContext(ctx)));
}

test('encodage : un blob qui n\'est pas du WebP est refusé', async () => {
    const r = await encoderFactice({ type: 'image/png' });
    assert.match(r.erreur ?? '', /pas encodé en WebP \(image\/png\)/, JSON.stringify(r));
    assert.equal(r.b64, undefined);
});

test('encodage : plafond jamais atteint, message tiré du plafond et de la dernière qualité', async () => {
    assert.deepEqual(await encoderFactice({ tailles: () => MAX_OCTETS + 1 }), { erreur: 'plus de 150 Ko même en qualité 0,5' });
    assert.deepEqual(await encoderFactice({ tailles: () => 999999 }, 100 * 1024, [0.9, 0.7]), { erreur: 'plus de 100 Ko même en qualité 0,7' });
    const ok = await encoderFactice({ tailles: q => q > 0.6 ? MAX_OCTETS + 1 : 1000 });
    assert.equal(ok.quality, 0.5);
    assert.equal(ok.octets, 1000);
});

test('main() de vignette.mjs : Ctrl+C pendant l\'encodage, Edge fermé et sortie en 130', () => dansUnDossier(async dir => {
    const processus = new EventEmitter();
    processus.sorties = [];
    processus.exit = code => { processus.sorties.push(code); };
    let fermetures = 0;
    const edge = { page: { send: () => new Promise(() => {}) }, close: async () => { fermetures++; } };
    main([OG, join(dir, 'x.webp')], { lancer: async () => edge, processus });
    for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r));
    processus.emit('SIGINT');
    for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r));
    assert.equal(fermetures, 1, 'Edge pas fermé');
    assert.deepEqual(processus.sorties, [130]);
    assert.ok(!existsSync(join(dir, 'x.webp')), 'cible écrite');
}));
