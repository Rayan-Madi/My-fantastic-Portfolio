import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ROOT } from './helpers/html.mjs';
import { webpSize } from './helpers/webp.mjs';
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
    try { t = webpSize(buf); } catch (e) { return [e.message]; }
    if (Math.abs(t.width / t.height - 1.6) > 0.01) p.push(`${t.width}x${t.height} n'est pas en 16:10`);
    if (buf.length > 150 * 1024) p.push(`${buf.length} octets (> 150 Ko)`);
    if (t.width < 640) p.push(`${t.width} px de large, trop petit`);
    return p;
}

test('témoin : une image 2:1 ou trop lourde est refusée', () => {
    const faux = Buffer.alloc(30);
    faux.write('RIFF', 0); faux.write('WEBP', 8); faux.write('VP8X', 12);
    faux.writeUIntLE(1899, 24, 3); faux.writeUIntLE(940, 27, 3);
    assert.match(problemesVignette(faux).join(), /16:10/);
    const lourd = Buffer.alloc(160 * 1024);
    lourd.write('RIFF', 0); lourd.write('WEBP', 8); lourd.write('VP8X', 12);
    lourd.writeUIntLE(1279, 24, 3); lourd.writeUIntLE(799, 27, 3);
    assert.match(problemesVignette(lourd).join(), /150 Ko/);
});

for (const [id, chemin] of Object.entries(VIGNETTES)) {
    test(`vignette ${id} : WebP 16:10 de 150 Ko au plus`, () => {
        assert.deepEqual(problemesVignette(readFileSync(new URL(chemin, ROOT))), []);
    });
}

test('vignette Sniper : capture d\'au moins 1280 px de large', () => {
    assert.ok(webpSize(readFileSync(new URL(VIGNETTES.sniper, ROOT))).width >= 1280);
});

/* Vignette d'AITHAN (médias du 24/11) : tirée de l'enregistrement de sa
   démo, une image de la vidéo recadrée en 16:10 sur toute sa hauteur
   (1152x720 pour 1280x720). L'ancienne (1088x680) venait d'ailleurs. */
export function ecartVignetteTiree(vignette, video) {
    const t = webpSize(vignette), v = mp4Size(video);
    const largeur = Math.round(v.height * 1.6);
    if (largeur > v.width) return `vidéo ${v.width}x${v.height} trop étroite pour du 16:10 en pleine hauteur`;
    return t.width === largeur && t.height === v.height ? null : `${t.width}x${t.height}, attendu ${largeur}x${v.height} (pleine hauteur de la vidéo)`;
}

const VIDEO_AITHAN = 'assets/video/aithan.mp4';

test('témoin : ancienne vignette d\'AITHAN (1088x680) signalée', () => {
    const ancienne = Buffer.alloc(30);
    ancienne.write('RIFF', 0); ancienne.write('WEBP', 8); ancienne.write('VP8X', 12);
    ancienne.writeUIntLE(1087, 24, 3); ancienne.writeUIntLE(679, 27, 3);
    assert.match(ecartVignetteTiree(ancienne, readFileSync(new URL(VIDEO_AITHAN, ROOT))), /1088x680, attendu 1152x720/);
});

test('vignette AITHAN : tirée de la démo, 16:10 sur toute la hauteur de la vidéo', () => {
    assert.equal(ecartVignetteTiree(readFileSync(new URL(VIGNETTES.aithan, ROOT)), readFileSync(new URL(VIDEO_AITHAN, ROOT))), null);
});
