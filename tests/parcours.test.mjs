import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, parseHTML, byClass, byId, byTag, text, norm, readText } from './helpers/html.mjs';
import { loadCSS } from './helpers/css.mjs';
import { textesLus } from './helpers/textes.mjs';

// Spec 5.6 : la section Parcours de l'accueil porte id="parcours", cible de
// la pastille de la barre, de la ligne d'état du héros et de Dédale (lot 4).
test('Parcours : la section porte id="parcours", titre « Parcours »', () => {
    const section = byId(loadPage('index.html'), 'parcours');
    assert.equal(section?.tag, 'section', 'aucune <section id="parcours">');
    assert.equal(norm(text(byTag(section, 'h2')[0])), 'Parcours');
});

/* Spec 5.7 (26/11) : la frise commence par l'alternance chez Maestro
   Media, avant le Bachelor ; textes validés par Rayan, mot pour mot. La
   pastille « EN RECHERCHE D'ALTERNANCE… » est retirée, et sa règle CSS. */
const MAESTRO = {
    date: 'Sept. 2026 – 2027',
    titre: 'Développeur full-stack · Maestro Media',
    etiquette: 'ALTERNANCE · EN COURS',
    texte: "Développement de MaestroCall, l'outil d'appels interne de l'équipe commerciale (Next.js, React, Twilio, PostgreSQL via Supabase). Rythme 3 semaines entreprise / 1 semaine école."
};

// Ligne de la frise : date, titre (sans son étiquette), étiquette, texte ; textes décodés.
export function ligne(item) {
    const lu = n => n ? textesLus(n).map(t => t.texte).join(' ') : null;
    const h3 = byTag(item, 'h3')[0], tag = byClass(item, 'timeline-tag')[0];
    return {
        date: lu(byClass(item, 'timeline-date')[0]),
        titre: h3 ? norm(textesLus({ ...h3, children: h3.children.filter(c => c !== tag) }).map(t => t.texte).join(' ')) : null,
        etiquette: lu(tag),
        texte: lu(byTag(item, 'p')[0])
    };
}
export const lignes = (doc = loadPage('index.html')) => byClass(byId(doc, 'parcours') ?? doc, 'timeline-item').map(ligne);

test('Parcours : la frise commence par la ligne Maestro Media, puis le Bachelor (spec 5.7, mot pour mot)', () => {
    const l = lignes();
    assert.deepEqual(l[0], MAESTRO);
    assert.equal(l[1]?.titre, 'Bachelor Développeur Full-Stack');
    assert.equal(l.length, 6);
});

test('Parcours : plus de pastille « en recherche d\'alternance », ni de règle .alternance-pill', () => {
    assert.equal(byClass(loadPage('index.html'), 'alternance-pill').length, 0);
    assert.deepEqual(loadCSS('assets/css/accueil.css').flatMap(r => r.selectors).filter(s => s.includes('alternance-pill')), []);
});

test('témoin : ligne Maestro Media placée après le Bachelor, signalée', () => {
    const src = readText('index.html');
    const debut = src.indexOf('<div class="timeline-item reveal">'), second = src.indexOf('<div class="timeline-item reveal">', debut + 1);
    const troisieme = src.indexOf('<div class="timeline-item reveal">', second + 1);
    const casse = src.slice(0, debut) + src.slice(second, troisieme) + src.slice(debut, second) + src.slice(troisieme);
    assert.notEqual(casse, src, 'le défaut doit modifier la page');
    assert.equal(lignes(parseHTML(casse))[0].titre, 'Bachelor Développeur Full-Stack');
});

/* Spec 5.9 : formes de remplacement du tiret cadratin dans la frise. */
const DATES = ['Sept. 2026 – 2027', '2026 – 2027', 'Mars – Mai 2026', '2024 – 2026', 'Juin – Août 2025', '2024'];
const POSTES = ['Développeur full-stack · Maestro Media', 'Bachelor Développeur Full-Stack', 'Développeur web · FEMED',
    'Concepteur Développeur Web & Mobile', 'Technicien IT & web · LDLC', 'Baccalauréat général'];
const ECOLE = ["École IMIE Paris : conception et intégration d'API, architecture des systèmes, sécurisation des services, déploiement d'infrastructures.",
    "École IMIE Paris : développement d'applications web et mobiles, front-end et back-end, gestion de projet."];

test('Parcours : dates en « – », poste · entreprise, « École IMIE Paris : … » (spec 5.9)', () => {
    const l = lignes();
    assert.deepEqual(l.map(x => x.date), DATES);
    assert.deepEqual(l.map(x => x.titre), POSTES);
    assert.deepEqual([l[1].texte, l[3].texte], ECOLE);
});
