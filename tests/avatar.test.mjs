import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ROOT, loadPage, byClass, fileExists } from './helpers/html.mjs';
import { webpSize, webpChunks } from './helpers/webp.mjs';

/* Petits WebP réels, un par branche de webpSize : canevas de taille connue
   encodés par le navigateur intégré (convertToBlob, qualité 0.5 avec perte,
   1 sans perte), profil ICC retiré, puis redécodés par ce même navigateur à
   la taille attendue. Tailles non carrées : une largeur lue à la place de la
   hauteur se voit. Le 11×4 sans perte a son bit alpha levé, juste au-dessus
   de la hauteur. */
const SAMPLES = [
    { chunk: 'VP8 ', width: 7, height: 3, b64: 'UklGRlIAAABXRUJQVlA4IEYAAAAQAgCdASoHAAMAAsBMJbACdLcAAZCBGcgAAP6JTL/bExb7s2MReSSBFGUwX7uiYT+SOMn75/1POkjX1TNeOkT6/6GioAAA' },
    { chunk: 'VP8L', width: 5, height: 9, b64: 'UklGRmIAAABXRUJQVlA4TFYAAAAvBAACAGdhpm2bnuOQ0/yJDsHUmGnbpkR9hslA75z/Osyel0ACkEDPBwBgGABg0eBsZ9tF9D+ATN1ObDndPDTrh3Q+nNRV8yNiu/3YFOPFfL28UGX9AQ==' },
    { chunk: 'VP8L', width: 11, height: 4, b64: 'UklGRpAAAABXRUJQVlA4TIQAAAAvCsAAEF9BkG0bO8w4dpSZads26LMqjn2rgkhSG5Q0M0QEzWBM8BgbwBiKJgh7C5Ig6ikoOmG/D0kQ9QQMrbDvQdEJewuKVszfIehEPAlDEPY5FEHYO5AEUWAYAEDZYLabbUb0P4AphoOEZnkEctV0sdRtn8K+nm+e+/3X0JbjSWO7vhI=' },
    { chunk: 'VP8X', width: 6, height: 2, b64: 'UklGRmwAAABXRUJQVlA4WAoAAAAQAAAABQAAAQAAQUxQSAoAAAABB1DAiAhERP8DVlA4IDwAAACwAQCdASoGAAIAAsBMJagCdAEO/gLsAP7qTcax9trnS1BO2AZ3N9QciPtlDq8eOfv5N8rWw4vfyahAAAA=' }
].map(s => ({ ...s, buf: Buffer.from(s.b64, 'base64') }));
const sample = chunk => Buffer.from(SAMPLES.find(s => s.chunk === chunk).buf);

// WebP simple réduit à un bloc : lit la taille d'une image sortie de son conteneur VP8X.
function alone(id, data) {
    const head = Buffer.alloc(20);
    head.write('RIFF', 0); head.writeUInt32LE(12 + data.length, 4);
    head.write('WEBP', 8); head.write(id, 12); head.writeUInt32LE(data.length, 16);
    return Buffer.concat([head, data]);
}

test('webpSize lit largeur et hauteur des trois formats (VP8, VP8L, VP8X)', () => {
    for (const { chunk, width, height, buf } of SAMPLES) {
        assert.equal(buf.toString('ascii', 12, 16), chunk);
        assert.deepEqual(webpSize(buf), { width, height }, `${chunk} ${width}×${height}`);
    }
});

test('webpSize ne lit que les bits de taille, tous', () => {
    // VP8 : les deux bits hauts de chaque dimension codent une mise à l'échelle.
    const vp8 = sample('VP8 ');
    vp8[27] |= 0xc0; vp8[29] |= 0x40;
    assert.deepEqual(webpSize(vp8), { width: 7, height: 3 });
    // VP8X : la toile se code sur 24 bits, au-delà de 65 536 px.
    const vp8x = sample('VP8X');
    vp8x.writeUIntLE(69999, 24, 3); vp8x.writeUIntLE(299, 27, 3);
    assert.deepEqual(webpSize(vp8x), { width: 70000, height: 300 });
});

test('webpSize refuse ce qui n\'est pas un WebP', () => {
    const png = readFileSync(new URL('assets/img/og-banner.png', ROOT));
    const wave = sample('VP8 '); wave.write('WAVE', 8);
    const rifx = sample('VP8 '); rifx.write('RIFX', 0);
    for (const [name, buf] of Object.entries({ png, wave, rifx })) {
        assert.throws(() => webpSize(buf), /pas un WebP/, name);
    }
    const vp9 = sample('VP8 '); vp9.write('VP9 ', 12);
    assert.throws(() => webpSize(vp9), /bloc WebP inconnu : VP9 /);
});

test('webpChunks suit les blocs jusqu\'au dernier octet et refuse un fichier tronqué', () => {
    const full = sample('VP8X');
    assert.deepEqual(webpChunks(full).map(c => [c.id, c.data.length]), [['VP8X', 10], ['ALPH', 10], ['VP8 ', 60]]);
    // Bloc EXIF de 3 octets après l'image : un octet de bourrage le suit.
    const odd = Buffer.concat([full, Buffer.from('EXIF\x03\x00\x00\x00abc\x00', 'latin1')]);
    odd.writeUInt32LE(odd.length - 8, 4); odd[20] |= 0x08;
    assert.deepEqual(webpChunks(odd).map(c => [c.id, c.data.length]), [['VP8X', 10], ['ALPH', 10], ['VP8 ', 60], ['EXIF', 3]]);
    assert.throws(() => webpChunks(readFileSync(new URL('assets/img/og-banner.png', ROOT))), /pas un WebP/);
    const cut = Buffer.from(full.subarray(0, 100));
    assert.throws(() => webpChunks(cut), /taille RIFF/);
    cut.writeUInt32LE(cut.length - 8, 4);
    assert.throws(() => webpChunks(cut), /bloc 'VP8 ' tronqué/);
});

test('avatar en WebP 84×84, image complète, 15 Ko au plus', () => {
    const buf = readFileSync(new URL('assets/img/avatar.webp', ROOT));
    assert.deepEqual(webpSize(buf), { width: 84, height: 84 });
    const chunks = webpChunks(buf);
    const frame = chunks.find(c => c.id === 'VP8 ' || c.id === 'VP8L');
    assert.ok(frame, `aucun bloc image, seulement ${chunks.map(c => c.id).join(', ')}`);
    assert.deepEqual(webpSize(alone(frame.id, frame.data)), { width: 84, height: 84 });
    assert.ok(buf.length <= 15 * 1024, `${buf.length} octets`);
});

test('carte profil : avatar.webp affiché en 42 px', () => {
    const img = byClass(loadPage('index.html'), 'avatar')[0];
    assert.equal(img.attrs.src, 'assets/img/avatar.webp');
    assert.equal(img.attrs.width, '42');
    assert.equal(img.attrs.height, '42');
});

test('ancien PNG de 178 Ko supprimé', () => {
    assert.equal(fileExists('assets/img/bien recadré.PNG'), false);
});
