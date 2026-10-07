import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ROOT, loadPage, byClass, fileExists } from './helpers/html.mjs';
import { webpSize } from './helpers/webp.mjs';

test('témoin : webpSize refuse un PNG et lit un en-tête VP8X', () => {
    assert.throws(() => webpSize(readFileSync(new URL('assets/img/og-banner.png', ROOT))), /pas un WebP/);
    const vp8x = Buffer.alloc(30);
    vp8x.write('RIFF', 0); vp8x.write('WEBP', 8); vp8x.write('VP8X', 12);
    vp8x.writeUIntLE(83, 24, 3); vp8x.writeUIntLE(83, 27, 3);
    assert.deepEqual(webpSize(vp8x), { width: 84, height: 84 });
});

test('avatar en WebP 84×84, 15 Ko au plus', () => {
    const buf = readFileSync(new URL('assets/img/avatar.webp', ROOT));
    assert.deepEqual(webpSize(buf), { width: 84, height: 84 });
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
