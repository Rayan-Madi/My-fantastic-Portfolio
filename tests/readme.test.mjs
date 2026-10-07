import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readText } from './helpers/html.mjs';

test('README : lien du site, lancement local, commande de test, sans tiret cadratin', () => {
    const md = readText('README.md');
    assert.match(md, /https:\/\/madirayanportfolio\.netlify\.app\//);
    assert.match(md, /node tools\/serve\.mjs/);
    assert.match(md, /node --test "tests\/\*\*\/\*\.test\.mjs"/);
    assert.doesNotMatch(md, /—/);
});
