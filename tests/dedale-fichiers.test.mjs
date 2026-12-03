import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { randomBytes } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { readBytes, readText } from './helpers/html.mjs';

export const FICHIERS = ['assets/js/bot/machine.js', 'assets/js/bot/scenario.js', 'assets/js/bot/dedale.js', 'assets/css/dedale.css'];
// Spec 6.2 : 12 Ko au plus, écrit en clair (pas tiré d'une constante du code).
const PLAFOND = 12 * 1024;
export const poids = buffers => gzipSync(Buffer.concat(buffers), { level: 9 }).length;
/* Le budget porte sur les octets servis : le dépôt garde ces fichiers en LF et Netlify les sert tels quels.
   Sur un poste Windows réglé en core.autocrlf=true, une copie de travail neuve les écrit en CRLF : mesurés sur le
   disque, ils pesaient 55 octets de plus et le test tombait sans qu'un octet servi ait changé (revue finale du
   lot 4, 02/12 : 12 304 pour 12 249). */
export const servis = buffer => Buffer.from(buffer.toString('latin1').replaceAll('\r\n', '\n'), 'latin1');
const sansCommentaires = src => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

test('budget : les quatre fichiers de Dédale, concaténés, font 12 Ko au plus en gzip niveau 9', () => {
    const p = poids(FICHIERS.map(readBytes).map(servis));
    assert.ok(p <= PLAFOND, `${p} octets sur ${PLAFOND}`);
});

test('témoin : 12 Ko incompressibles de plus dépassent le plafond', () => {
    assert.ok(poids([...FICHIERS.map(readBytes).map(servis), randomBytes(PLAFOND)]) > PLAFOND);
});

test('budget : compté sur les octets servis, une copie de travail en CRLF pèse comme le dépôt en LF', () => {
    const lf = FICHIERS.map(readBytes).map(b => Buffer.from(b.toString('latin1').replaceAll('\r\n', '\n'), 'latin1'));
    const crlf = lf.map(b => Buffer.from(b.toString('latin1').replaceAll('\n', '\r\n'), 'latin1'));
    assert.ok(crlf.every((b, k) => b.length > lf[k].length), 'témoin sans retour chariot ajouté');
    assert.equal(poids(crlf.map(servis)), poids(lf));
    // Seule la paire CR LF est ramenée à LF : un retour chariot isolé est un octet servi, il compte.
    assert.deepEqual([...servis(Buffer.from('a\r\nb\rc\n', 'latin1'))], [...Buffer.from('a\nb\rc\n', 'latin1')]);
});

test('machine.js : logique pure, sans import, sans DOM ni stockage global', () => {
    const src = sansCommentaires(readText('assets/js/bot/machine.js'));
    assert.doesNotMatch(src, /^\s*import\b/m);
    assert.deepEqual([...src.matchAll(/\b(document|window|globalThis|localStorage|sessionStorage|location|navigator)\b/g)].map(m => m[1]), []);
});

test('scenario.js : du contenu seulement (ni import, ni fonction)', () => {
    assert.doesNotMatch(sansCommentaires(readText('assets/js/bot/scenario.js')), /\bimport\b|=>|\bfunction\b/);
});

test('dedale.js : la page vient de data-page, jamais de l\'adresse', () => {
    const src = sansCommentaires(readText('assets/js/bot/dedale.js'));
    assert.match(src, /\bd\.body\.dataset\.page\b/);
    assert.doesNotMatch(src, /location\.(pathname|href|search|hash)/);
});

test('dedale.js : aucun setInterval, un seul requestAnimationFrame (dans l\'écoute du pointeur)', () => {
    const src = sansCommentaires(readText('assets/js/bot/dedale.js'));
    assert.doesNotMatch(src, /setInterval/);
    assert.equal(src.match(/requestAnimationFrame/g)?.length, 1);
    assert.match(src, /addEventListener\('pointermove'[\s\S]{0,120}requestAnimationFrame[\s\S]*?\{ passive: true \}/);
});

// Node 22 : quand un filtre de nom ne garde aucun test d'un fichier, son before
// est joué mais jamais son after ; Edge et le banc resteraient ouverts et le
// processus ne finirait pas. beforeEach n'est joué que devant un test qui tourne.
test('tests Edge de Dédale : Edge ouvert par beforeEach, jamais par before', () => {
    const fichiers = readdirSync(new URL('./', import.meta.url)).filter(f => f.endsWith('.test.mjs'))
        .map(f => [f, sansCommentaires(readText(`tests/${f}`))]).filter(([, src]) => /from '\.\/helpers\/dedale-banc\.mjs'/.test(src));
    assert.ok(fichiers.some(([f]) => f === 'dedale-interface.test.mjs'), 'dedale-interface.test.mjs utilise le banc');
    for (const [f, src] of fichiers) {
        assert.doesNotMatch(src, /\bbefore\s*\(/, `${f} : before`);
        assert.match(src, /\bbeforeEach\(async \(\) => \{[^}]*\?\?= await ouvrirEdge\([^)]*\)/, `${f} : Edge ouvert une seule fois, dans beforeEach`);
    }
});

// Revue finale du lot 4 (E-05) : la validation du scénario n'était jamais appelée chez le visiteur (dedale.js n'importe
// que creerMachine, touche, lire et CLES) mais pesait 695 octets du budget. Elle vit dans les aides de test.
test('fichiers servis : ni validerScenario, ni PAGES, ni TYPES ; la validation vit dans tests/helpers/dedale.mjs', async () => {
    for (const f of FICHIERS) assert.doesNotMatch(sansCommentaires(readText(f)), /\bvaliderScenario\b|\bPAGES\b|\bTYPES\b/, f);
    const aides = await import('./helpers/dedale.mjs');
    assert.equal(typeof aides.validerScenario, 'function');
    assert.deepEqual([aides.PAGES, aides.TYPES], [['accueil', 'projets', 'contact'], ['next', 'goto', 'video', 'download', 'link', 'finish']]);
});

// Revue finale du lot 4 (D-durees) : les mesures dans Edge gardent des bornes larges (machine chargée), et la suite
// restait verte avec la sortie à 700 ms, la marche des jambes à 1000 ms ou le contour à 2,6 s. Les valeurs de la spec
// sont lues ici dans le code de dedale.js (les durées de la feuille sont tenues par dedale-css.test.mjs).
// [sortie avant la navigation, jambes en marche, repli du défilement, contour d'un goto]
const durees = src => [
    /function sortir\(fn\) \{[^}]*?setTimeout\(fn, (\d+)\);/,
    /plus\('marche', \(\) => delete racine\.dataset\.marche, (\d+)\)/,
    /plus\('defile', go, (\d+)\)/,
    /defiler: f => \{[^}]*?contour\(c, (\d+)\)/
].map(r => Number(src.match(r)?.[1] ?? NaN));

test('durées de dedale.js : sortie 200 ms, marche 400 ms, repli du défilement 600 ms, contour d\'un goto 3000 ms (6.5, 6.7)', () => {
    assert.deepEqual(durees(sansCommentaires(readText('assets/js/bot/dedale.js'))), [200, 400, 600, 3000]);
});

test('témoin : une durée changée dans dedale.js est vue', () => {
    const src = sansCommentaires(readText('assets/js/bot/dedale.js'));
    for (const [de, vers, k] of [['setTimeout(fn, 200)', 'setTimeout(fn, 700)', 0], ['marche, 400)', 'marche, 1000)', 1], ["'defile', go, 600)", "'defile', go, 900)", 2], ['contour(c, 3000)', 'contour(c, 2600)', 3]]) {
        assert.ok(src.includes(de), de);
        assert.notEqual(durees(src.replace(de, vers))[k], durees(src)[k], vers);
    }
});
