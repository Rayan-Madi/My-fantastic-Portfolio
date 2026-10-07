import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { PAGES, ROOT, loadPage, brokenRefs, byTag, text, readText, fileExists } from './helpers/html.mjs';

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

test('assets/js : chaque import relatif existe', () => {
    for (const file of readdirSync(new URL('assets/js/', ROOT)).filter(f => f.endsWith('.js'))) {
        for (const [, path] of readText(`assets/js/${file}`).matchAll(/from\s+'(\.{1,2}\/[^']+)'/g)) {
            const target = new URL(path, new URL(`assets/js/${file}`, ROOT));
            assert.ok(fileExists(target.href.slice(ROOT.href.length)), `${file} → ${path}`);
        }
    }
});
