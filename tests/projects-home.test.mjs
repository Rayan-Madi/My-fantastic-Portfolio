import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { loadPage, byClass, byTag, text, readText, idsIn } from './helpers/html.mjs';

export const ACCUEIL = ['sniper', 'aithan', 'femed', 'battle'];
const COULEURS = { sniper: '#35d6e8', aithan: '#9a58eb', femed: '#f5436f', battle: '#35d6e8' };
const SCENE_IMPORT = /import \{ initScene \} from '\.\/assets\/js\/scene\.js';/;

const moduleAccueil = () => byTag(loadPage('index.html'), 'script').filter(s => s.attrs.type === 'module').map(text).join('\n');

// Exécute le module de l'accueil avec une scène et des vignettes factices.
function executerAccueil(objs, cartes, src = moduleAccueil()) {
    const corps = src.replace(SCENE_IMPORT, '');
    if (corps === src) throw new Error('import de initScene introuvable');
    const appels = [];
    runInNewContext(`'use strict';\n${corps}`, {
        initScene: o => { appels.push(o); return objs ? { objs } : null; },
        document: { getElementById: id => ({ id }), querySelectorAll: () => cartes }
    });
    return appels;
}

function carte(id) {
    const ecouteurs = {};
    return { dataset: { project: id }, addEventListener: (ev, fn) => { (ecouteurs[ev] ??= []).push(fn); }, declencher: ev => (ecouteurs[ev] ?? []).forEach(f => f()) };
}

test('vignettes : quatre projets dans l\'ordre, data-project et lien vers la fiche', () => {
    const cartes = byClass(loadPage('index.html'), 'project-card');
    assert.deepEqual(cartes.map(c => c.attrs['data-project']), ACCUEIL);
    assert.deepEqual(cartes.map(c => c.attrs.href), ACCUEIL.map(id => `mesprojets.html#${id}`));
});

test('nœuds de galaxie : mêmes identifiants, liens vers les fiches, couleur par catégorie', () => {
    const [appel] = executerAccueil(null, []);
    // Array.from : le tableau du module vient du contexte vm (autre Array.prototype),
    // deepEqual le refuserait même à contenu égal.
    assert.deepEqual(Array.from(appel.nodes, n => n.id), ACCUEIL);
    const fiches = idsIn(readText('mesprojets.html'));
    for (const n of appel.nodes) {
        assert.equal(n.url, `mesprojets.html#${n.id}`);
        assert.ok(fiches.has(n.id), `fiche #${n.id} absente`);
        assert.equal(n.color, COULEURS[n.id], n.id);
        assert.doesNotMatch(`${n.name} ${n.stack}`, /—/);
    }
});

test('survol d\'une vignette : allume le nœud de même identifiant, quel que soit l\'ordre', () => {
    const objs = [...ACCUEIL].reverse().map(id => ({ d: { id }, hot: false }));
    const cartes = ACCUEIL.map(carte);
    executerAccueil(objs, cartes);
    const etat = () => Object.fromEntries(objs.map(o => [o.d.id, o.hot]));
    cartes[1].declencher('mouseenter');
    assert.deepEqual(etat(), { battle: false, femed: false, aithan: true, sniper: false });
    cartes[1].declencher('mouseleave');
    cartes[3].declencher('focus');
    assert.deepEqual(etat(), { battle: true, femed: false, aithan: false, sniper: false });
});

test('témoin : un lien par position allumerait le mauvais nœud', () => {
    const parIndex = moduleAccueil().replace(/galaxy\.objs\.find\([^;]+;/, 'galaxy.objs[[...document.querySelectorAll()].indexOf(card)];');
    const objs = [...ACCUEIL].reverse().map(id => ({ d: { id }, hot: false }));
    const cartes = ACCUEIL.map(carte);
    executerAccueil(objs, cartes, parIndex);
    cartes[1].declencher('mouseenter');
    assert.equal(objs.find(o => o.d.id === 'aithan').hot, false);
});

test('étiquette d\'un nœud : sans tiret cadratin', () => {
    assert.doesNotMatch(readText('assets/js/scene.js'), /\$\{d\.name\} — \$\{d\.stack\}/);
});
