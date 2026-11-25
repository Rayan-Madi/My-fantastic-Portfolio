import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ROOT } from './helpers/html.mjs';
import { webpSize } from './helpers/webp.mjs';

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
