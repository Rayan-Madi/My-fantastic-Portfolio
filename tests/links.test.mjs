import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { PAGES, ROOT, parseHTML, loadPage, brokenRefs, byTag, text, readText, fileExists, idsInFile } from './helpers/html.mjs';

const pages = [...PAGES, ...(fileExists('404.html') ? ['404.html'] : [])];

for (const page of pages) {
    test(`${page} : chaque lien local, fragment et média existe`, () => {
        assert.deepEqual(brokenRefs(page, loadPage(page)), []);
    });
    test(`${page} : chaque import des scripts module existe`, () => {
        for (const s of byTag(loadPage(page), 'script').filter(s => s.attrs.type === 'module')) {
            for (const [, path] of text(s).matchAll(/from\s+'\.\/([^']+)'/g)) assert.ok(fileExists(path), path);
        }
    });
}

// Prototypes (non publiés, ouverts depuis proto/) : leurs liens relatifs
// partent de proto/. Un lien absolu (« / ») y serait lu depuis proto/ et
// signalé à tort : un échec bruyant, jamais un oubli muet.
const protoBroken = (file, src = readText(`proto/${file}`)) =>
    brokenRefs(file, parseHTML(src), rel => fileExists(`proto/${rel}`), rel => idsInFile(`proto/${rel}`));

for (const file of readdirSync(new URL('proto/', ROOT)).filter(f => f.endsWith('.html'))) {
    test(`proto/${file} : chaque lien local, fragment et média existe`, () => {
        assert.deepEqual(protoBroken(file), []);
    });
}

test('témoin : prototype remis sur l\'ancien CV supprimé, le lien est signalé', () => {
    const src = readText('proto/accueil.html');
    const old = '../assets/cv/CV-Rayan-Madi.pdf';
    assert.equal(src.split('../assets/cv/Rayan-Madi-CV-alternance.pdf').length, 2);
    assert.deepEqual(protoBroken('accueil.html', src.replace('../assets/cv/Rayan-Madi-CV-alternance.pdf', old)), [old]);
});

test('assets/js : chaque import relatif existe', () => {
    for (const file of readdirSync(new URL('assets/js/', ROOT)).filter(f => f.endsWith('.js'))) {
        for (const [, path] of readText(`assets/js/${file}`).matchAll(/from\s+'(\.{1,2}\/[^']+)'/g)) {
            const target = new URL(path, new URL(`assets/js/${file}`, ROOT));
            assert.ok(fileExists(target.href.slice(ROOT.href.length)), `${file} → ${path}`);
        }
    }
});
