import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAGES, parseHTML, loadPage, byTag, readText } from './helpers/html.mjs';
import { scenario } from '../assets/js/bot/scenario.js';
import { validerScenario } from '../assets/js/bot/machine.js';
import { sondes } from './helpers/dedale.mjs';

const SCRIPT = 'assets/js/bot/dedale.js';
// Les vraies pages, par clé du scénario ; `remplacer` substitue un fichier (témoins).
const vraies = (remplacer = {}) => Object.fromEntries(Object.entries(scenario.pages)
    .map(([k, f]) => [k, parseHTML(remplacer[f] ?? readText(f))]));

test('scénario : ses trois pages sont celles du site', () => {
    assert.deepEqual(Object.values(scenario.pages).sort(), [...PAGES].sort());
});

for (const [cle, fichier] of Object.entries(scenario.pages)) {
    test(`${fichier} : <body data-page="${cle}">, la clé que le scénario lui donne`, () => {
        assert.equal(byTag(loadPage(fichier), 'body')[0].attrs['data-page'], cle);
    });
    test(`${fichier} : Dédale en module async, dernier script du <body>`, () => {
        const scripts = byTag(byTag(loadPage(fichier), 'body')[0], 'script');
        const dedale = scripts.filter(s => s.attrs.src === SCRIPT);
        assert.equal(dedale.length, 1, 'une seule inclusion');
        assert.deepEqual([dedale[0].attrs.type, 'async' in dedale[0].attrs], ['module', true]);
        assert.equal(scripts.at(-1), dedale[0], 'dernier script du <body>');
    });
}

test('404.html : pas de Dédale', () => {
    assert.doesNotMatch(readText('404.html'), /dedale/i);
});

test('scénario valide sur les vraies pages : cibles présentes, démo seulement sur les fiches à data-video', () => {
    assert.deepEqual(validerScenario(scenario, sondes(vraies())), []);
});

test('témoin : #parcours retiré de l\'accueil, la validation le signale', () => {
    const src = readText('index.html'), sans = src.replace(' id="parcours"', '');
    assert.notEqual(sans, src);
    assert.ok(validerScenario(scenario, sondes(vraies({ 'index.html': sans }))).includes('étape 3 : cible #parcours absente de accueil'));
});

test('témoin : data-video retiré de la fiche AITHAN, « Voir la démo » est signalé', () => {
    const src = readText('mesprojets.html'), sans = src.replace('data-video="assets/video/aithan.mp4"', '');
    assert.notEqual(sans, src);
    assert.deepEqual(validerScenario(scenario, sondes(vraies({ 'mesprojets.html': sans }))), ['étape 5 : « Voir la démo » sans data-video dans #aithan']);
});
