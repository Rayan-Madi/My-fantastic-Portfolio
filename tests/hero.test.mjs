import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, parseHTML, byClass, byTag, hasClass, readText } from './helpers/html.mjs';
import { pageRules } from './helpers/css.mjs';
import { cascaded } from './helpers/cascade.mjs';
import { textesLus } from './helpers/textes.mjs';

/* Spec 5.1 et 5.2 : premier écran de l'accueil. Textes mot pour mot ;
   tailles et visibilité lues dans la cascade de la page, à chaque largeur
   où elle change (seuils des @media des feuilles de l'accueil). */
const LARGEURS = [320, 375, 720, 721, 768, 820, 821, 980, 981, 1024, 1440];
const SUR_TITRE = 'Rayan Madi · Développeur full-stack';
const ACCROCHE = "Je développe des applications web complètes, du front au back : interfaces, API, bases de données, mise en production. Parmi mes derniers projets : un jeu 3D multijoueur écrit sans moteur, le site d'une ONG présente dans 13 pays, un assistant vocal à IA locale et un jeu de cartes en ligne avec sa base de données.";
const ETAT = 'En alternance chez Maestro Media · Paris';
const BOUTONS = [['Voir les projets', 'mesprojets.html'], ['Télécharger mon CV', 'assets/cv/Rayan-Madi-CV-alternance.pdf']];
const CARTE = {
    ligne: 'PARIS · EN ALTERNANCE',
    pastilles: [['Three.js', 'React', 'JavaScript', 'HTML / CSS'], ['Node.js', 'Python', 'Django', 'MySQL', 'PHP'], ['Git', 'Docker', 'Netlify', 'Figma']]
};

const elements = n => n.children.filter(c => !c.tag.startsWith('#'));
const lu = n => n ? textesLus(n).map(t => t.texte).join(' ') : null;
const nom = n => `<${n.tag}${n.attrs.class ? '.' + n.attrs.class : ''}>`;

// Taille de police reçue par l'élément (déclarée sur lui ou héritée), en px.
function taille(rules, el, width) {
    for (let n = el; n && n.tag !== '#root'; n = n.parent) {
        const v = cascaded(rules, n, 'font-size', { width });
        if (v === undefined || v === 'inherit') continue;
        const m = /^(\d*\.?\d+)px$/.exec(v);
        if (!m) throw new Error(`taille non gérée : ${v}`);
        return Number(m[1]);
    }
    return 16;
}
// Raison pour laquelle l'élément ne se voit pas (lui ou un ancêtre), ou null.
function masque(rules, el, width) {
    for (let n = el; n && n.tag !== '#root'; n = n.parent) {
        if (cascaded(rules, n, 'display', { width }) === 'none') return `display: none sur ${nom(n)}`;
        if (cascaded(rules, n, 'visibility', { width }) === 'hidden') return `visibility: hidden sur ${nom(n)}`;
    }
    return null;
}

export function ecartsHeros(doc = loadPage('index.html'), rules = pageRules(doc)) {
    const out = [];
    const [hero] = byClass(doc, 'hero'), [h1] = byTag(hero, 'h1');
    const freres = elements(h1.parent), i = freres.indexOf(h1);
    const [surTitre, lead, ligne] = [freres[i - 1], freres[i + 1], freres[i + 2]];
    if (!surTitre || !hasClass(surTitre, 'hero-kicker')) out.push('pas de p.hero-kicker juste avant le h1');
    else {
        if (lu(surTitre) !== SUR_TITRE) out.push(`sur-titre « ${lu(surTitre)} »`);
        for (const w of LARGEURS) if (taille(rules, surTitre, w) < 13) out.push(`${w} px : sur-titre à ${taille(rules, surTitre, w)} px`);
    }
    if (!lead || !hasClass(lead, 'lead')) out.push('pas de p.lead juste après le h1');
    else if (lu(lead) !== ACCROCHE) out.push(`accroche « ${lu(lead)} »`);
    const a = ligne && hasClass(ligne, 'hero-status') ? byTag(ligne, 'a')[0] : null;
    if (!a) out.push('pas de p.hero-status avec un lien juste après l\'accroche');
    else {
        if (lu(a) !== ETAT) out.push(`ligne d'état « ${lu(a)} »`);
        if (a.attrs.href !== 'index.html#parcours') out.push(`ligne d'état vers ${a.attrs.href}`);
        const html = byTag(doc, 'html')[0], avant = html.attrs.class;
        for (const js of [true, false]) {
            html.attrs.class = js ? 'js' : '';
            for (const w of LARGEURS) {
                const m = masque(rules, a, w);
                if (m) out.push(`${w} px${js ? '' : ', sans JS'} : ligne d'état masquée (${m})`);
            }
        }
        html.attrs.class = avant;
    }
    const actions = byClass(hero, 'hero-actions')[0];
    const vus = actions ? byTag(actions, 'a').map(b => [lu(b), b.attrs.href]) : [];
    if (JSON.stringify(vus) !== JSON.stringify(BOUTONS)) out.push(`boutons ${JSON.stringify(vus)}`);
    return out;
}

export function ecartsCarte(doc = loadPage('index.html'), rules = pageRules(doc)) {
    const [carte] = byClass(doc, 'profile-card'), [rl] = byClass(carte, 'rl'), out = [];
    if (lu(rl) !== CARTE.ligne) out.push(`ligne « ${lu(rl)} »`);
    for (const w of LARGEURS) if (taille(rules, rl, w) < 11) out.push(`${w} px : ligne à ${taille(rules, rl, w)} px`);
    const vues = byClass(carte, 'pills').map(p => byTag(p, 'span').map(lu));
    if (JSON.stringify(vues) !== JSON.stringify(CARTE.pastilles)) out.push(`pastilles ${JSON.stringify(vues)}`);
    return out;
}

test('héros : sur-titre de 13 px au moins avant le h1, accroche validée, ligne d\'état vers le Parcours visible à toutes les largeurs, boutons inchangés', () => {
    assert.deepEqual(ecartsHeros(), []);
});

test('carte profil : « PARIS · EN ALTERNANCE » à 11 px au moins, pastilles prouvées par les projets (Django et Docker, plus d\'Unreal)', () => {
    assert.deepEqual(ecartsCarte(), []);
});

const ACCUEIL_CSS = 'assets/css/accueil.css';
const avecCss = (ajout, f = ecartsHeros) => {
    const doc = loadPage('index.html');
    return f(doc, pageRules(doc, { [ACCUEIL_CSS]: `${readText(ACCUEIL_CSS)}\n${ajout}\n` }));
};

test('témoin : sur-titre à 12 px, signalé à chaque largeur', () => {
    assert.deepEqual(avecCss('.hero-kicker { font-size: 12px; }'), LARGEURS.map(w => `${w} px : sur-titre à 12 px`));
});

test('témoin : ligne d\'état masquée sur téléphone, signalée avec et sans JS', () => {
    assert.deepEqual(avecCss('@media (max-width: 720px) { .hero-status { display: none; } }'),
        [320, 375, 720].flatMap(w => [`${w} px : ligne d'état masquée (display: none sur <p.hero-status>)`])
            .concat([320, 375, 720].map(w => `${w} px, sans JS : ligne d'état masquée (display: none sur <p.hero-status>)`)));
});

test('témoin : Unreal revenu dans la carte, ligne de la carte à 9 px, signalés', () => {
    const src = readText('index.html'), casse = src.replace('<span>Figma</span>', '<span>Figma</span><span>Unreal</span>');
    assert.notEqual(casse, src, 'le défaut doit modifier la page');
    assert.deepEqual(ecartsCarte(parseHTML(casse)), ['pastilles [["Three.js","React","JavaScript","HTML / CSS"],["Node.js","Python","Django","MySQL","PHP"],["Git","Docker","Netlify","Figma","Unreal"]]']);
    assert.deepEqual(avecCss('.profile-card .rl { font-size: 9px; }', ecartsCarte), LARGEURS.map(w => `${w} px : ligne à 9 px`));
});
