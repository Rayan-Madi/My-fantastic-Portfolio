import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, parseHTML, all, byClass, byId, byTag, text, norm, readText } from './helpers/html.mjs';
import { textesLus } from './helpers/textes.mjs';
import { pageModule, runPageModule } from './helpers/scene.mjs';

/* Spec 5.8 (26/11) : le jeu Sniper s'appelle Line. « LINE » en capitales
   dans les titres (h2 de la fiche, h3 de la vignette, étiquette du nœud),
   « Line » dans le texte courant. Ne changent pas : #sniper,
   data-project="sniper", les fichiers sniper.* et le dépôt Sniper-Game
   (figés par projects-page, projects-home et projects-videos). */
const SITE = ['index.html', 'mesprojets.html', 'contact.html', '404.html'];
const ATTENDU = {
    'titre de la fiche': 'LINE',
    'titre de la vignette': 'LINE',
    'étiquette du nœud': 'LINE',
    'titre de la démo': 'Line, plans tournés dans le jeu',
    'nom du bouton de démo': 'Voir la démo vidéo de Line',
    'image de la fiche': 'Line, jeu de tir 3D en Three.js',
    'image de la vignette': 'Line, jeu de tir 3D en Three.js'
};
const titre = n => n ? norm(text(n)) : null;

export function ecartsLine({ accueil = loadPage('index.html'), projets = loadPage('mesprojets.html'), module = pageModule('index.html') } = {}) {
    const fiche = byId(projets, 'sniper');
    const carte = all(accueil, n => n.attrs['data-project'] === 'sniper')[0];
    const demo = fiche ? byClass(fiche, 'play-demo')[0] : null;
    const noeud = Array.from(runPageModule(module)[0].nodes).find(n => n.id === 'sniper');
    const vu = {
        'titre de la fiche': titre(fiche && byTag(fiche, 'h2')[0]),
        'titre de la vignette': titre(carte && byTag(carte, 'h3')[0]),
        'étiquette du nœud': noeud?.name ?? null,
        'titre de la démo': demo?.attrs['data-title'] ?? null,
        'nom du bouton de démo': demo?.attrs['aria-label'] ?? null,
        'image de la fiche': fiche ? byTag(fiche, 'img')[0]?.attrs.alt ?? null : null,
        'image de la vignette': carte ? byTag(carte, 'img')[0]?.attrs.alt ?? null : null
    };
    return Object.entries(ATTENDU).filter(([k, v]) => vu[k] !== v).map(([k, v]) => `${k} : ${JSON.stringify(vu[k])}, attendu « ${v} »`);
}

// « Sniper » lu par le visiteur sur les quatre pages. Identifiants, chemins
// et adresses (#sniper, sniper.webp, Sniper-Game) ne sont pas lus.
export const sniperLu = (pages = SITE.map(p => [p, loadPage(p)])) => pages.flatMap(([page, doc]) =>
    textesLus(doc).filter(t => /sniper/i.test(t.texte)).map(t => `${page}, ${t.ou} : « ${t.texte} »`));

test('Line : « LINE » dans les titres et l\'étiquette du nœud, « Line » dans le texte courant', () => {
    assert.deepEqual(ecartsLine(), []);
});

test('Line : plus aucun « Sniper » lu sur les quatre pages', () => {
    assert.deepEqual(sniperLu(), []);
});

test('témoin : titre de la fiche en « Line », étiquette du nœud en « SNIPER », signalés', () => {
    const projets = parseHTML(readText('mesprojets.html').replace('<h2>LINE</h2>', '<h2>Line</h2>'));
    assert.deepEqual(ecartsLine({ projets }), ['titre de la fiche : "Line", attendu « LINE »']);
    const module = pageModule('index.html').replace("name: 'LINE',", "name: 'SNIPER',");
    assert.deepEqual(ecartsLine({ module }), ['étiquette du nœud : "SNIPER", attendu « LINE »']);
});

test('témoin : « Sniper » revenu dans un texte de remplacement, signalé ; identifiants et chemins jamais lus', () => {
    const src = readText('index.html');
    assert.match(src, /mesprojets\.html#sniper/, 'la page doit garder ses identifiants sniper');
    const casse = src.replace('alt="Line, jeu de tir 3D en Three.js"', 'alt="Sniper, jeu de tir 3D en Three.js"');
    assert.notEqual(casse, src, 'le défaut doit modifier la page');
    assert.deepEqual(sniperLu([['index.html', parseHTML(casse)]]), ['index.html, <img> alt : « Sniper, jeu de tir 3D en Three.js »']);
    assert.deepEqual(sniperLu([['index.html', parseHTML(src)]]), []);
});
