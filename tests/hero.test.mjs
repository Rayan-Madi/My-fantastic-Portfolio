import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, parseHTML, byClass, byTag, hasClass, readText, text } from './helpers/html.mjs';
import { pageRules } from './helpers/css.mjs';
import { cascaded } from './helpers/cascade.mjs';
import { herite, resoudre } from './helpers/valeurs.mjs';
import { pointDEtat, pointEcrase } from './helpers/point.mjs';
import { fondsDesHalos } from './helpers/fond.mjs';
import { rgb, contraste, luminance } from './helpers/couleurs.mjs';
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

const INSECABLE = String.fromCharCode(0xa0);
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
        const opacite = cascaded(rules, n, 'opacity', { width });
        if (opacite !== undefined && parseFloat(opacite) === 0) return `opacity: ${opacite} sur ${nom(n)}`;
    }
    return null;
}
// Couleur du texte reçue par l'élément (déclarée sur lui ou héritée), en
// [r, g, b], var() résolues (helpers/valeurs.mjs).
function couleur(rules, el, width) {
    const d = herite(rules, el, 'color', width);
    if (!d) throw new Error(`aucune couleur déclarée pour ${nom(el)}`);
    const c = rgb(resoudre(rules, d.el, d.v, width));
    if (!c) throw new Error(`couleur non gérée : ${d.v}`);
    return c;
}

/* Revue de la tâche 6 : le sur-titre est posé, dès le chargement, au plus
   clair du halo turquoise du fond fixe (body::before de base.css). Les
   jetons tiennent 4,5:1 sur --bg et --surface (spec 8.1), pas sur ce halo :
   en var(--muted), le sur-titre tombait à 3,95:1 dans Edge, sur un fond
   mesuré jusqu'à rgb(31, 58, 67). Le pire fond du modèle (centre de chaque
   halo sur l'arrêt le plus clair du dégradé) : helpers/fond.mjs, partagé
   depuis la revue finale du lot 3 avec tests/contraste-fond.test.mjs, qui
   l'applique à tous les textes des trois pages. */
// Ce qui fait du point de la ligne d'état le même que celui de la barre,
// dont alternance.test.mjs garde la couleur (orange, 3:1), la taille (6 px,
// rond) et la fixité (ni pulsation ni halo).
const ASPECT_DU_POINT = ['background', 'background-color', 'width', 'height', 'border-radius', 'opacity', 'animation', 'animation-name', 'box-shadow'];

export function ecartsHeros(doc = loadPage('index.html'), rules = pageRules(doc)) {
    const out = [], halos = fondsDesHalos(rules);
    const [hero] = byClass(doc, 'hero'), [h1] = byTag(hero, 'h1');
    const freres = elements(h1.parent), i = freres.indexOf(h1);
    const [surTitre, lead, ligne] = [freres[i - 1], freres[i + 1], freres[i + 2]];
    if (!surTitre || !hasClass(surTitre, 'hero-kicker')) out.push('pas de p.hero-kicker juste avant le h1');
    else {
        if (lu(surTitre) !== SUR_TITRE) out.push(`sur-titre « ${lu(surTitre)} »`);
        for (const w of LARGEURS) {
            if (taille(rules, surTitre, w) < 13) out.push(`${w} px : sur-titre à ${taille(rules, surTitre, w)} px`);
            const encre = couleur(rules, surTitre, w), r = Math.min(...halos.map(fond => contraste(encre, fond)));
            if (r < 4.5) out.push(`${w} px : sur-titre à ${r.toFixed(2)}:1 sur le plus clair des halos du fond`);
            // Sur deux lignes (téléphone étroit), des lignes équilibrées :
            // pas « STACK » seul sous « FULL- » (320 à 330 px dans Edge).
            const coupe = cascaded(rules, surTitre, 'text-wrap', { width: w });
            if (coupe !== 'balance') out.push(`${w} px : sur-titre sans text-wrap: balance (${coupe ?? 'aucun'})`);
        }
    }
    if (!lead || !hasClass(lead, 'lead')) out.push('pas de p.lead juste après le h1');
    else {
        if (lu(lead) !== ACCROCHE) out.push(`accroche « ${lu(lead)} »`);
        // Un deux-points ne commence jamais une ligne : espace insécable
        // devant lui (il ouvrait la deuxième ligne de 476 à 482 px et de
        // 874 à 880 px). Pour ACCROCHE, les deux espaces se valent (norm).
        for (const m of text(lead).replace(/&nbsp;/g, INSECABLE).matchAll(/(\S+)\s*[ \t\r\n]:/g)) {
            out.push(`accroche : espace sécable avant le deux-points, après « ${m[1]} »`);
        }
    }
    const a = ligne && hasClass(ligne, 'hero-status') ? byTag(ligne, 'a')[0] : null;
    if (!a) out.push('pas de p.hero-status avec un lien juste après l\'accroche');
    else {
        if (lu(a) !== ETAT) out.push(`ligne d'état « ${lu(a)} »`);
        // Ancre seule : « index.html#parcours », depuis « / », rechargeait la
        // page avant de défiler (revue finale du lot 3).
        if (a.attrs.href !== '#parcours') out.push(`ligne d'état vers ${a.attrs.href}`);
        // Point orange décoratif devant le texte, le même que dans la barre
        // (même structure : helpers/point.mjs ; mêmes valeurs dans la cascade).
        const { point, ecarts } = pointDEtat(a, 'le lien');
        out.push(...ecarts.map(e => `ligne d'état : ${e}`));
        if (point) {
            const [barre] = byClass(doc, 'nav-status').flatMap(p => byClass(p, 'status-dot'));
            if (!barre) out.push('point de la barre introuvable (span.status-dot dans .nav-status)');
            else for (const w of LARGEURS) for (const prop of ASPECT_DU_POINT) {
                const [ici, la] = [point, barre].map(el => cascaded(rules, el, prop, { width: w }));
                if (ici !== la) out.push(`${w} px : point de la ligne d'état, ${prop}: ${ici ?? 'aucun'} (${la ?? 'aucun'} dans la barre)`);
            }
        }
        const html = byTag(doc, 'html')[0], avant = html.attrs.class;
        for (const js of [true, false]) {
            html.attrs.class = js ? 'js' : '';
            for (const w of LARGEURS) {
                const ou = `${w} px${js ? '' : ', sans JS'}`, m = masque(rules, a, w);
                if (m) { out.push(`${ou} : ligne d'état masquée (${m})`); continue; }
                // Lisible : un lien ne reçoit pas la couleur de son parent
                // (sans la sienne, le bleu souligné du navigateur, 1,91:1
                // sur --bg). Il déclare donc la sienne, à 4,5:1 au moins sur
                // les halos du fond, comme le sur-titre. Sortie des halos au
                // chargement (5,26:1 au pire en --muted), la ligne y passe
                // dès que la page défile de 100 à 400 px : 3,99:1 mesuré
                // dans Edge en --muted (revue finale du lot 3).
                if (cascaded(rules, a, 'color', { width: w }) === undefined) out.push(`${ou} : ligne d'état sans couleur déclarée sur le lien (bleu par défaut du navigateur)`);
                else {
                    const encre = couleur(rules, a, w), r = Math.min(...halos.map(fond => contraste(encre, fond)));
                    if (r < 4.5) out.push(`${ou} : ligne d'état à ${r.toFixed(2)}:1 sur le plus clair des halos du fond`);
                }
                if (!point) continue;
                // Point visible : ni masqué, ni écrasé (son lien, conteneur
                // flex, lui donne ses 6 px : helpers/point.mjs).
                const mPoint = masque(rules, point, w), ecrase = mPoint ? null : pointEcrase(rules, point, w, 'le lien');
                if (mPoint) out.push(`${ou} : point de la ligne d'état masqué (${mPoint})`);
                if (ecrase) out.push(`${ou} : point de la ligne d'état écrasé (${ecrase})`);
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

test('héros : sur-titre de 13 px au moins avant le h1, accroche validée, ligne d\'état vers le Parcours (ancre seule) visible à toutes les largeurs, avec son point orange de 6 px, l\'un et l\'autre à 4,5:1 sur les halos du fond, boutons inchangés', () => {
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

/* ─── Revue de la tâche 6 : témoins de ce que le test ne voyait pas ───
   Le contraste du sur-titre sur le halo du fond, sa coupe quand il passe
   sur deux lignes, un deux-points de l'accroche en début de ligne, le
   point de la ligne d'état, une ligne d'état en opacity: 0. */
const BASE_CSS = 'assets/css/base.css';
const POINT = '<span class="status-dot" aria-hidden="true"></span>';
const avecPage = (avant, apres) => {
    const src = readText('index.html'), casse = src.replace(avant, apres);
    assert.notEqual(casse, src, 'le défaut doit modifier la page');
    return ecartsHeros(parseHTML(casse));
};
// Un même écart, avec puis sans JS, à chaque largeur.
const partout = ecart => ['', ', sans JS'].flatMap(js => LARGEURS.map(w => `${w} px${js} : ${ecart}`));

test('témoin : sur-titre en var(--muted) (3,95:1 mesuré dans Edge), ou halo turquoise renforcé, signalés à chaque largeur', () => {
    assert.deepEqual(avecCss('.hero-kicker { color: var(--muted); }'), LARGEURS.map(w => `${w} px : sur-titre à 3.83:1 sur le plus clair des halos du fond`));
    const doc = loadPage('index.html'), base = readText(BASE_CSS), fort = base.replace('rgba(53, 214, 232, .17)', 'rgba(53, 214, 232, .30)');
    assert.notEqual(fort, base, 'le défaut doit modifier la feuille');
    // Sur-titre et ligne d'état ont le même gris : le halo renforcé les fait tomber ensemble.
    assert.deepEqual(ecartsHeros(doc, pageRules(doc, { [BASE_CSS]: fort })), [...LARGEURS.map(w => `${w} px : sur-titre à 3.88:1 sur le plus clair des halos du fond`),
        ...partout('ligne d\'état à 3.88:1 sur le plus clair des halos du fond')]);
    // Le modèle n'est pas plus optimiste que la mesure : fond le plus clair
    // relevé dans Edge derrière le sur-titre, rgb(31, 58, 67) à 1024 px, et
    // derrière un texte posé sur le fond d'ambiance, toutes pages et
    // positions de défilement confondues, rgb(31, 59, 68) (revue finale).
    const modele = fondsDesHalos(pageRules(doc)).reduce((a, b) => luminance(a) >= luminance(b) ? a : b);
    for (const mesure of [[31, 58, 67], [31, 59, 68]]) assert.ok(luminance(modele) >= luminance(mesure), `fond du modèle : rgb(${modele.map(Math.round)})`);
});

test('témoin : sur-titre sans text-wrap: balance (« STACK » seul sur sa ligne à 320 px), deux-points de l\'accroche après une espace sécable, signalés', () => {
    assert.deepEqual(avecCss('.hero-kicker { text-wrap: wrap; }'), LARGEURS.map(w => `${w} px : sur-titre sans text-wrap: balance (wrap)`));
    assert.deepEqual(avecPage('du front au back&nbsp;:', 'du front au back :'), ['accroche : espace sécable avant le deux-points, après « back »']);
    assert.deepEqual(avecPage('derniers projets&nbsp;:', 'derniers projets :'), ['accroche : espace sécable avant le deux-points, après « projets »']);
});

test('témoin : point de la ligne d\'état retiré, montré aux lecteurs d\'écran, placé après le texte, masqué ou d\'une autre couleur que celui de la barre, signalés', () => {
    assert.deepEqual(avecPage(`${POINT}En alternance chez`, 'En alternance chez'), ['ligne d\'état : un seul élément attendu dans le lien, le point (span.status-dot)']);
    assert.deepEqual(avecPage(`${POINT}En alternance chez`, '<span class="status-dot"></span>En alternance chez'), ['ligne d\'état : point sans aria-hidden="true"']);
    assert.deepEqual(avecPage(`${POINT}En alternance chez Maestro Media · Paris`, `En alternance chez Maestro Media · Paris${POINT}`), ['ligne d\'état : le point doit précéder le texte']);
    assert.deepEqual(avecCss('.hero-status .status-dot { display: none; }'), partout('point de la ligne d\'état masqué (display: none sur <span.status-dot>)'));
    assert.deepEqual(avecCss('.hero-status .status-dot { background: var(--green); }'),
        LARGEURS.map(w => `${w} px : point de la ligne d'état, background: var(--green) (var(--orange) dans la barre)`));
});

test('témoin : ligne d\'état en opacity: 0, signalée ; avec JS seulement quand la règle vise .js', () => {
    assert.deepEqual(avecCss('.hero-status { opacity: 0; }'), partout('ligne d\'état masquée (opacity: 0 sur <p.hero-status>)'));
    assert.deepEqual(avecCss('.js .hero-status a { opacity: 0; }'), LARGEURS.map(w => `${w} px : ligne d'état masquée (opacity: 0 sur <a>)`));
});

/* ─── Revue de la tâche 6, troisième passe : ce qui fait apparaître la
   ligne d'état n'était gardé par rien. Sans `display: inline-flex` sur le
   lien, le point (un <span> en ligne, qui ignore width et height) passe de
   6 × 6 px à 0 × 18 px dans Edge ; sans couleur à lui, le lien prend le
   bleu souligné du navigateur, 1,91:1 sur --bg. ─── */
const LIEN = /\.hero-status a \{[^}]*\}/;
// Vraie feuille de l'accueil, modifiée : le défaut doit la changer.
const avecFeuille = edit => {
    const doc = loadPage('index.html'), src = readText(ACCUEIL_CSS), casse = edit(src);
    assert.notEqual(casse, src, 'le défaut doit modifier la feuille');
    return ecartsHeros(doc, pageRules(doc, { [ACCUEIL_CSS]: casse }));
};
const sansDuLien = decl => avecFeuille(s => s.replace(LIEN, regle => regle.replace(decl, '')));
const ECRASE = display => `point de la ligne d'état écrasé (display: ${display} sur le lien, flex ou inline-flex attendu)`;
const SANS_COULEUR = 'ligne d\'état sans couleur déclarée sur le lien (bleu par défaut du navigateur)';

test('témoin : lien de la ligne d\'état qui n\'est plus un conteneur flex (point écrasé), sans couleur à lui ou sous 4,5:1 sur les halos du fond (--muted d\'avant la revue finale compris), signalés avec et sans JS', () => {
    assert.deepEqual(avecCss('.hero-status a { display: inline; }'), partout(ECRASE('inline')));
    assert.deepEqual(sansDuLien('display: inline-flex;'), partout(ECRASE('aucun')));
    // #5f6b7a : --dim avant la tâche 7, 3,31:1 sur --bg.
    assert.deepEqual(avecCss('.hero-status a { color: #5f6b7a; }'), partout('ligne d\'état à 2.14:1 sur le plus clair des halos du fond'));
    // --muted, sa couleur avant la revue finale : 5,92:1 sur --bg, mais
    // 3,99:1 mesuré dans Edge sur le halo turquoise, en défilant.
    assert.deepEqual(avecCss('.hero-status a { color: var(--muted); }'), partout('ligne d\'état à 3.83:1 sur le plus clair des halos du fond'));
    assert.deepEqual(sansDuLien('color: #a8b2c0;'), partout(SANS_COULEUR));
    // Couleur demandée au parent (color: inherit) : lue chez lui.
    assert.deepEqual(avecCss('.hero-status { color: #5f6b7a; } .hero-status a { color: inherit; }'), partout('ligne d\'état à 2.14:1 sur le plus clair des halos du fond'));
    // Ancre de la page écrite avec son nom : le navigateur recharge depuis « / ».
    assert.deepEqual(avecPage('<a href="#parcours"><span class="status-dot"', '<a href="index.html#parcours"><span class="status-dot"'), ['ligne d\'état vers index.html#parcours']);
    // Les trois règles de la ligne retirées : les deux défauts à la fois.
    const REGLES = /^\.hero-status[^{]*\{[^}]*\}\r?\n/gm;
    assert.equal(readText(ACCUEIL_CSS).match(REGLES)?.length, 3, 'trois règles .hero-status dans la feuille');
    assert.deepEqual(avecFeuille(s => s.replace(REGLES, '')),
        ['', ', sans JS'].flatMap(js => LARGEURS.flatMap(w => [SANS_COULEUR, ECRASE('aucun')].map(e => `${w} px${js} : ${e}`))));
});

/* Spec 5.3 : les projets remontent. Au-dessus de 820 px, héros en 48/32 px
   et bande de galaxie en clamp(240px, 26vw, 330px) ; sous 820 px, valeurs
   du téléphone inchangées (32/20 px, 240 px). Mesure d'acceptation (titre
   « Projets » à 1000 px au plus du haut de la page à 1440 x 900) : dans
   Edge, tâche 11. Avec le maximum de 360 px de la spec, le titre était à
   1027,1 px : maximum ramené à 330 px (règle de la spec, on réduit la
   bande, jamais le h1), titre à 997,1 px. */
const BANDE = 'clamp(240px, 26vw, 330px)';
export function ecartsRemontee(doc = loadPage('index.html'), rules = pageRules(doc)) {
    const [inner] = byClass(doc, 'hero-inner'), [bande] = byClass(doc, 'scene-band'), out = [];
    for (const width of LARGEURS) {
        const lire = (el, p) => cascaded(rules, el, p, { width });
        const vu = { haut: lire(inner, 'padding-top'), bas: lire(inner, 'padding-bottom'), bande: lire(bande, 'height') };
        const attendu = width > 820 ? { haut: '48px', bas: '32px', bande: BANDE } : { haut: '32px', bas: '20px', bande: '240px' };
        if (JSON.stringify(vu) !== JSON.stringify(attendu)) out.push(`${width} px : ${JSON.stringify(vu)}`);
    }
    return out;
}

test('accueil : héros en 48/32 px et bande en clamp(240px, 26vw, 330px) au-dessus de 820 px, téléphone inchangé', () => {
    assert.deepEqual(ecartsRemontee(), []);
});

test('témoin : padding du héros d\'avant le lot 3 (72/44 px), signalé au-dessus de 820 px seulement', () => {
    const doc = loadPage('index.html');
    const css = readText(ACCUEIL_CSS).replace('padding: 48px 0 32px;', 'padding: 72px 0 44px;');
    assert.notEqual(css, readText(ACCUEIL_CSS), 'le défaut doit modifier la feuille');
    assert.deepEqual(ecartsRemontee(doc, pageRules(doc, { [ACCUEIL_CSS]: css })),
        [821, 980, 981, 1024, 1440].map(w => `${w} px : {"haut":"72px","bas":"44px","bande":"${BANDE}"}`));
});
