import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ROOT } from './helpers/html.mjs';
import { webpSize, webpChunks, fauxWebp } from './helpers/webp.mjs';
import { mp4Size } from './helpers/mp4.mjs';

// Vignettes (spec 4.4) : WebP, 16:10, 150 Ko au plus.
export const VIGNETTES = {
    sniper: 'assets/img/sniper.webp',
    aithan: 'assets/img/aithan.webp',
    femed: 'assets/img/femed.webp',
    battle: 'assets/img/battle-of-roles.webp',
    toutnight: 'assets/img/toutnight.webp'
};

export function problemesVignette(buf) {
    const p = [];
    let t;
    // webpChunks : fichier entier (taille RIFF, aucun bloc coupé), pas seulement l'en-tête.
    try { t = webpSize(buf); webpChunks(buf); } catch (e) { return [e.message]; }
    if (Math.abs(t.width / t.height - 1.6) > 0.01) p.push(`${t.width}x${t.height} n'est pas en 16:10`);
    if (buf.length > 150 * 1024) p.push(`${buf.length} octets (> 150 Ko)`);
    if (t.width < 640) p.push(`${t.width} px de large, trop petit`);
    return p;
}

/* Témoins : chaque règle, prise au plus près de sa limite. Un 16:9 et un
   presque 16:10 (une tolérance relâchée les laisserait passer), un octet de
   trop, une largeur sous 640 px, un PNG sous un nom en .webp, et une vraie
   vignette coupée après son en-tête (écriture ratée), qu'aucune taille lue
   dans l'en-tête ne trahit. */
const lire = chemin => readFileSync(new URL(chemin, ROOT));
const TEMOINS_VIGNETTE = [
    ['2:1 (1900x941)', () => fauxWebp(1900, 941), /16:10/],
    ['16:9 (1280x720)', () => fauxWebp(1280, 720), /16:10/],
    ['presque 16:10 (1280x812)', () => fauxWebp(1280, 812), /16:10/],
    ['150 Ko et un octet', () => fauxWebp(1280, 800, 150 * 1024 + 1), /\(> 150 Ko\)/],
    ['16:10 de 320 px de large', () => fauxWebp(320, 200), /trop petit/],
    ['PNG sous un nom en .webp', () => lire('assets/img/og-banner.png'), /pas un WebP/],
    ['vraie vignette coupée après son en-tête', () => lire(VIGNETTES.aithan).subarray(0, 64), /taille RIFF/]
];
for (const [nom, image, attendu] of TEMOINS_VIGNETTE) {
    test(`témoin des vignettes : ${nom}, refusée`, () => {
        assert.match(problemesVignette(image()).join(' ; '), attendu);
    });
}

test('contre-témoin : 1280x800 de 150 Ko pile, acceptée', () => {
    assert.deepEqual(problemesVignette(fauxWebp(1280, 800)), []);
    assert.deepEqual(problemesVignette(fauxWebp(1280, 800, 150 * 1024)), []);
});

for (const [id, chemin] of Object.entries(VIGNETTES)) {
    test(`vignette ${id} : WebP 16:10 de 150 Ko au plus`, () => {
        assert.deepEqual(problemesVignette(readFileSync(new URL(chemin, ROOT))), []);
    });
}

test('vignette Sniper : capture d\'au moins 1280 px de large', () => {
    assert.ok(webpSize(readFileSync(new URL(VIGNETTES.sniper, ROOT))).width >= 1280);
});

// Médias du 24/11 : la vignette d'AITHAN fait 1152x720.
test('vignette AITHAN : 1152x720', () => {
    assert.deepEqual(webpSize(readFileSync(new URL(VIGNETTES.aithan, ROOT))), { width: 1152, height: 720 });
});

/* Vignette d'AITHAN (médias du 24/11) : une image de sa démo recadrée en
   16:10 sur toute la hauteur de la vidéo (1152x720 pour 1280x720).
   L'ancienne (1088x680) venait d'ailleurs. Seule la taille est vérifiée
   ici : que l'image vienne bien de la démo, on l'a vu à l'œil (tâche 6). */
export function ecartVignetteTiree(vignette, video) {
    const t = webpSize(vignette), v = mp4Size(video);
    const largeur = Math.round(v.height * 1.6);
    if (largeur > v.width) return `vidéo ${v.width}x${v.height} trop étroite pour du 16:10 en pleine hauteur`;
    return t.width === largeur && t.height === v.height ? null : `${t.width}x${t.height}, attendu ${largeur}x${v.height} (pleine hauteur de la vidéo)`;
}

const VIDEO_AITHAN = 'assets/video/aithan.mp4';

test('témoin : ancienne vignette d\'AITHAN (1088x680) signalée', () => {
    assert.match(ecartVignetteTiree(fauxWebp(1088, 680), readFileSync(new URL(VIDEO_AITHAN, ROOT))), /1088x680, attendu 1152x720/);
});

test('vignette AITHAN : 16:10 sur toute la hauteur de sa démo', () => {
    assert.equal(ecartVignetteTiree(readFileSync(new URL(VIGNETTES.aithan, ROOT)), readFileSync(new URL(VIDEO_AITHAN, ROOT))), null);
});
