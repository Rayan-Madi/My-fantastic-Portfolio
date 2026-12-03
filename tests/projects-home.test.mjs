import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { loadPage, parseHTML, all, byClass, byTag, byId, descendants, text, norm, readText } from './helpers/html.mjs';
import { matches } from './helpers/cascade.mjs';
import { SCENE, pageModule, pointer, realThree, runPageModule, runScene } from './helpers/scene.mjs';

export const ACCUEIL = ['sniper', 'aithan', 'femed', 'battle'];
// Galaxie : les quatre projets des vignettes, plus Tout Night (03/12, demande de Rayan), sans vignette à l'accueil.
export const NOEUDS = [...ACCUEIL, 'toutnight'];
const COULEURS = { sniper: '#35d6e8', aithan: '#9a58eb', femed: '#f5436f', battle: '#35d6e8', toutnight: '#f5436f' };
// Ligne des technologies de chaque vignette, et technologies de chaque nœud (brief de la tâche 4).
const TECHNOS = { sniper: 'THREE.JS · WEBGL', aithan: 'PYTHON · OLLAMA', femed: 'PHP · WORDPRESS', battle: 'PYTHON · FLASK' };
const PILES = { sniper: 'Three.js, WebGL, multijoueur', aithan: 'Python, Ollama, IA locale', femed: 'PHP, WordPress, en ligne', battle: 'Python, Flask, MySQL', toutnight: 'Django, Node.js, React' };

const moduleAccueil = () => pageModule('index.html');

/* ─── Doublure de document ─────────────────────────────────
   querySelectorAll applique vraiment son sélecteur à l'arbre de
   index.html avec matches (helpers/cascade.mjs, le moteur de sélecteurs
   partagé des tests) : une faute dans le sélecteur du survol ne rend plus
   aucune vignette, et une syntaxe que ce moteur ne connaît pas fait
   échouer le test plutôt que de rendre une réponse inventée. */
function selecteur(sel) {
    if (typeof sel !== 'string') throw new TypeError(`sélecteur non géré par la doublure : ${sel}`);
    return n => matches(n, sel);
}

// Élément doublé : dataset tiré des data-*, attributs lus comme dans le
// navigateur (getAttribute, hasAttribute), écouteurs notés, declencher(ev)
// les appelle.
function elementFactice(n) {
    const ecouteurs = {};
    const dataset = Object.fromEntries(Object.entries(n.attrs).filter(([k]) => k.startsWith('data-'))
        .map(([k, v]) => [k.slice(5).replace(/-(\w)/g, (_, c) => c.toUpperCase()), v]));
    return {
        dataset,
        getAttribute: k => n.attrs[k] ?? null,
        hasAttribute: k => k in n.attrs,
        addEventListener: (ev, fn) => { (ecouteurs[ev] ??= []).push(fn); },
        declencher: ev => (ecouteurs[ev] ?? []).forEach(f => f())
    };
}

/* NodeList, comme querySelectorAll la rend dans le navigateur : length,
   item(i), accès par indice, forEach et itération, mais ni map ni filter.
   Un vrai tableau laissait passer un survol réécrit en .map(), qui lève une
   TypeError dans le navigateur (revue finale du lot 2). */
const NODELIST = {
    item(i) { return this[i] ?? null; },
    forEach(fn, ctx) { for (let i = 0; i < this.length; i++) fn.call(ctx, this[i], i, this); },
    *[Symbol.iterator]() { for (let i = 0; i < this.length; i++) yield this[i]; }
};
const listeDeNoeuds = elements => Object.assign(Object.create(NODELIST), elements, { length: elements.length });

// Un même élément de la page rend toujours la même doublure.
function documentFactice(doc) {
    const doublures = new Map();
    const doubler = n => { if (!doublures.has(n)) doublures.set(n, elementFactice(n)); return doublures.get(n); };
    return { doubler, document: { getElementById: id => ({ id }), querySelectorAll: sel => listeDeNoeuds(all(doc, selecteur(sel)).map(doubler)) } };
}

// Options que le module de l'accueil passe à initScene (runPageModule,
// helpers/scene.mjs : sans WebGL, initScene rend null).
const optionsAccueil = (src = moduleAccueil()) => runPageModule(src)[0];

test('vignettes : quatre projets dans l\'ordre, data-project et lien vers la fiche', () => {
    const cartes = byClass(loadPage('index.html'), 'project-card');
    assert.deepEqual(cartes.map(c => c.attrs['data-project']), ACCUEIL);
    assert.deepEqual(cartes.map(c => c.attrs.href), ACCUEIL.map(id => `mesprojets.html#${id}`));
});

/* Chaque vignette apparaît au défilement, comme ses voisines (témoin
   manquant relevé à la revue finale du lot 2). */
const sansReveal = doc => byClass(doc, 'project-card').filter(c => !(c.attrs.class ?? '').split(/\s+/).includes('reveal')).map(c => c.attrs['data-project']);

test('vignettes : chacune a la classe reveal', () => {
    assert.deepEqual(sansReveal(loadPage('index.html')), []);
});

test('témoin : reveal retiré de la vignette de FEMED, signalé', () => {
    const src = readText('index.html'), casse = src.replace('<a class="project-card reveal" href="mesprojets.html#femed"', '<a class="project-card" href="mesprojets.html#femed"');
    assert.notEqual(casse, src, 'le défaut doit modifier la page');
    assert.deepEqual(sansReveal(parseHTML(casse)), ['femed']);
});

/* ─── Vignette et fiche : même projet, même image ──────────
   Chaque vignette de l'accueil montre le titre, l'image et le texte de
   remplacement de sa fiche (mesprojets.html, figés mot pour mot par
   projects-page.test.mjs). La tâche 6 change l'image de Sniper sur les
   deux pages à la fois, le texte de remplacement ne change pas. Aucun
   tiret cadratin dans le texte ni les attributs lus d'une vignette. */
const titreDe = n => n ? norm(text(n)) : null;
const imageDe = n => { const img = byTag(n, 'img')[0]; return { src: img?.attrs.src, alt: img?.attrs.alt }; };
const LUS = ['alt', 'aria-label', 'title', 'data-title'];

function ecartsVignettes(accueil, projets) {
    return byClass(accueil, 'project-card').flatMap(carte => {
        const id = carte.attrs['data-project'], fiche = id ? byId(projets, id) : null, out = [];
        if (!fiche) return [`${id} : fiche absente`];
        const technos = n => n ? norm(text(n)) : null;
        const vue = { titre: titreDe(byTag(carte, 'h3')[0]), ...imageDe(carte), technos: technos(byTag(byClass(carte, 'project-title')[0] ?? carte, 'p')[0]) };
        const attendue = { titre: titreDe(byTag(fiche, 'h2')[0]), ...imageDe(byClass(fiche, 'project-media')[0] ?? fiche), technos: TECHNOS[id] ?? null };
        if (!isDeepStrictEqual(vue, attendue)) out.push(`${id} : ${JSON.stringify(vue)}, fiche ${JSON.stringify(attendue)}`);
        const lus = [text(carte), ...[...descendants(carte)].flatMap(n => LUS.map(a => n.attrs[a] ?? ''))];
        if (lus.some(s => s.includes('—'))) out.push(`${id} : tiret cadratin`);
        return out;
    });
}

test('vignettes : même titre, même image et même texte de remplacement que la fiche, sans tiret cadratin', () => {
    assert.deepEqual(ecartsVignettes(loadPage('index.html'), loadPage('mesprojets.html')), []);
});

const DEFAUTS_VIGNETTES = [
    ['ancien texte de remplacement de FEMED', s => s.replace('alt="FEMED, carte des associations membres"', 'alt="FEMED, site d\'une ONG internationale"')],
    ['vignette AITHAN avec l\'image de Sniper', s => s.replace('src="assets/img/aithan.webp"', 'src="assets/img/sniper.webp"')],
    ['tiret cadratin dans un texte de remplacement', s => s.replace('alt="Battle of Roles, jeu', 'alt="Battle of Roles — jeu')],
    ['tiret cadratin dans la ligne des technologies', s => s.replace('<p>PYTHON · OLLAMA</p>', '<p>PYTHON — OLLAMA</p>')],
    ['mauvaise pile dans la ligne des technologies d\'AITHAN', s => s.replace('<p>PYTHON · OLLAMA</p>', '<p>PYTHON · FLASK</p>')]
];
for (const [nom, defaut] of DEFAUTS_VIGNETTES) {
    test(`témoin des vignettes : ${nom} est signalé`, () => {
        const src = readText('index.html'), casse = defaut(src);
        assert.notEqual(casse, src, 'le défaut doit modifier index.html');
        assert.ok(ecartsVignettes(parseHTML(casse), loadPage('mesprojets.html')).length > 0, 'défaut non signalé');
    });
}

/* Nœuds : identifiant, lien, couleur, nom (le titre de la fiche en
   capitales) et technologies, par identifiant. */
export function ecartsNoeuds(nodes, projets = loadPage('mesprojets.html')) {
    const out = [];
    for (const n of nodes) {
        const fiche = byId(projets, n.id), titre = fiche ? titreDe(byTag(fiche, 'h2')[0]) : null;
        if (!fiche) { out.push(`${n.id} : fiche absente`); continue; }
        if (n.url !== `mesprojets.html#${n.id}`) out.push(`${n.id} : url ${n.url}`);
        if (n.color !== COULEURS[n.id]) out.push(`${n.id} : couleur ${n.color}`);
        if (n.name !== titre?.toUpperCase()) out.push(`${n.id} : nom ${n.name}, fiche ${titre}`);
        if (n.stack !== PILES[n.id]) out.push(`${n.id} : technologies ${n.stack}`);
        if (/—/.test(`${n.name} ${n.stack}`)) out.push(`${n.id} : tiret cadratin`);
    }
    return out;
}

test('nœuds de galaxie : mêmes identifiants, liens vers les fiches, couleur par catégorie, nom et technologies', () => {
    const appel = optionsAccueil();
    // Array.from : le tableau du module vient du contexte vm (autre Array.prototype),
    // deepEqual le refuserait même à contenu égal.
    assert.deepEqual(Array.from(appel.nodes, n => n.id), NOEUDS);
    assert.deepEqual(ecartsNoeuds(appel.nodes), []);
});

const DEFAUTS_NOEUDS = [
    ['AITHAN renommé JARVIS', "name: 'AITHAN',", "name: 'JARVIS',", 'aithan : nom JARVIS, fiche AITHAN'],
    ['mauvaise pile pour AITHAN', "stack: 'Python, Ollama, IA locale',", "stack: 'Python, Flask, MySQL',", 'aithan : technologies Python, Flask, MySQL']
];
for (const [nom, de, vers, attendu] of DEFAUTS_NOEUDS) {
    test(`témoin des nœuds : ${nom}, est signalé`, () => {
        const src = moduleAccueil(), casse = src.replace(de, vers);
        assert.notEqual(casse, src, 'le défaut doit modifier le module de l\'accueil');
        assert.deepEqual(ecartsNoeuds(optionsAccueil(casse).nodes), [attendu]);
    });
}

/* ─── Survol : scène factice rangée à l'envers des vignettes ──
   Les nœuds factices sont dans l'ordre inverse des vignettes de la page :
   un lien par position allume alors le mauvais nœud. Le test et ses
   témoins jouent le même scénario sur la même scène, si bien qu'une scène
   rangée comme les vignettes ferait tomber le témoin du lien par position.
   Les vignettes sont celles de index.html, trouvées par le sélecteur
   même du module. */
const ETAPES = [[1, 'mouseenter'], [1, 'mouseleave'], [3, 'focus'], [3, 'blur']];
const allume = id => Object.fromEntries(ACCUEIL.map(k => [k, k === id]));
const ATTENDU = [allume('aithan'), allume(null), allume('battle'), allume(null)];

function survol(src = moduleAccueil()) {
    const doc = loadPage('index.html');
    const objs = [...ACCUEIL].reverse().map(id => ({ d: { id }, hot: false }));
    const { document, doubler } = documentFactice(doc);
    runPageModule(src, { galaxy: { objs }, document });
    const cartes = byClass(doc, 'project-card').map(doubler);
    return ETAPES.map(([i, ev]) => {
        cartes[i].declencher(ev);
        return Object.fromEntries(ACCUEIL.map(id => [id, objs.find(o => o.d.id === id).hot]));
    });
}

test('survol d\'une vignette : allume le nœud de même identifiant, quel que soit l\'ordre, et l\'éteint en sortie', () => {
    assert.deepEqual(survol(), ATTENDU);
});

// Le survol joué ; un module qui plante (comme il planterait dans le navigateur) rend « plante : … ».
const survolOuErreur = src => { try { return survol(src); } catch (e) { return `plante : ${e.message}`; } };

const DEFAUTS_SURVOL = [
    ['lien par position (galaxy.objs[i])', s => s.replace('.forEach(card => {', '.forEach((card, i) => {').replace(/galaxy\.objs\.find\([^;]+;/, 'galaxy.objs[i];')],
    ['faute dans le sélecteur des vignettes', s => s.replace("'.project-card[data-project]'", "'.project-card[data-projet]'")],
    ['blur retiré', s => s.replace("['mouseleave', 'blur']", "['mouseleave']")],
    ['mouseleave retiré', s => s.replace("['mouseleave', 'blur']", "['blur']")],
    ['méthode de tableau sur la NodeList (.map)', s => s.replace('.forEach(card => {', '.map(card => {')],
    ['méthode de tableau sur la NodeList (.filter)', s => s.replace('.forEach(card => {', '.filter(Boolean).forEach(card => {')]
];
for (const [nom, defaut] of DEFAUTS_SURVOL) {
    test(`témoin du survol : ${nom} est signalé`, () => {
        const src = moduleAccueil(), casse = defaut(src);
        assert.notEqual(casse, src, 'le défaut doit modifier le module de l\'accueil');
        assert.notDeepEqual(survolOuErreur(casse), ATTENDU);
    });
}

// Même comportement dans le navigateur : la doublure doit le juger pareil.
test('survol : identifiant lu par getAttribute, ou cartes parcourues par for…of, même résultat', () => {
    const src = moduleAccueil();
    for (const autre of [src.replace('card.dataset.project', 'card.getAttribute(\'data-project\')'),
        src.replace(/document\.querySelectorAll\('\.project-card\[data-project\]'\)\.forEach\(card => \{([\s\S]*?)\n(\s*)\}\);/, 'for (const card of document.querySelectorAll(\'.project-card[data-project]\')) {$1\n$2}')
            .replace('if (!node) return;', 'if (!node) continue;')]) {
        assert.notEqual(autre, src, 'le module doit changer');
        assert.deepEqual(survol(autre), ATTENDU);
    }
});

/* La doublure lit le sélecteur du module avec matches, le moteur de
   sélecteurs partagé des tests (helpers/cascade.mjs) : une écriture
   équivalente du sélecteur garde le survol juste, une syntaxe que ce
   moteur ne connaît pas fait échouer le test au lieu de ne rien rendre. */
const SELECTEUR = "'.project-card[data-project]'";
const avecSelecteur = sel => {
    const src = moduleAccueil(), autre = src.replace(SELECTEUR, `'${sel}'`);
    assert.notEqual(autre, src, 'le sélecteur du module doit changer');
    return autre;
};

test('survol : sélecteur équivalent (combinateur enfant, balise), même résultat', () => {
    assert.deepEqual(survol(avecSelecteur('.project-grid > a.project-card[data-project]')), ATTENDU);
});

test('survol : sélecteur hors du moteur partagé (:has), échec bruyant', () => {
    assert.throws(() => survol(avecSelecteur('.project-card:has(img)')), /non géré/);
});

/* ─── Scène de l'accueil exécutée ──────────────────────────
   scene.js tourne par runScene (helpers/scene.mjs, harnais partagé avec
   scene.test.mjs) avec les options que le module de l'accueil lui passe
   vraiment ; canevas, hôte et boîte des étiquettes sont ceux du harnais,
   la boucle d'animation n'avance pas. On lit ce que la page montrerait :
   les liens des étiquettes et la place des halos. */

/* Étiquettes : un lien par nœud, vers la fiche, dont le nom accessible
   est « nom, technologies ». Lu sur les liens que scene.js crée, donc un
   tiret cadratin remis par concaténation ou par — se voit aussi. */
function etiquettes(src = SCENE) {
    const appel = optionsAccueil();
    const vues = runScene(appel, { src }).labels
        .map(a => ({ texte: a.textContent, href: a.href, label: a.getAttribute('aria-label') ?? a.ariaLabel }));
    const attendues = Array.from(appel.nodes, n => ({ texte: n.name, href: n.url, label: `${n.name}, ${n.stack}` }));
    return { vues, attendues };
}

test('étiquettes de la galaxie, scène exécutée : un lien par nœud vers sa fiche, nommé « nom, technologies », sans tiret cadratin', () => {
    const { vues, attendues } = etiquettes();
    assert.deepEqual(vues, attendues);
    assert.deepEqual(vues.filter(v => String(v.label).includes('—')), []);
});

const ARIA = 'a.setAttribute(\'aria-label\', `${d.name}, ${d.stack}`);';
const DEFAUTS_ETIQUETTE = [
    ['tiret cadratin dans le gabarit', 'a.setAttribute(\'aria-label\', `${d.name} — ${d.stack}`);'],
    ['tiret cadratin par concaténation, en séquence d\'échappement','a.setAttribute(\'aria-label\', d.name + \' \\u2014 \' + d.stack);'],
    ['technologies retirées', 'a.setAttribute(\'aria-label\', d.name);']
];
for (const [nom, remplacement] of DEFAUTS_ETIQUETTE) {
    test(`témoin des étiquettes : ${nom} est signalé`, () => {
        const casse = SCENE.replace(ARIA, remplacement);
        assert.notEqual(casse, SCENE, 'le défaut doit modifier scene.js');
        const { vues, attendues } = etiquettes(casse);
        assert.notDeepEqual(vues, attendues);
    });
}

/* Halos : deux halos qui se chevauchent se fondent en une seule tache et
   l'on ne voit plus qu'un nœud. Rayon d'un halo : la moitié de la taille
   du sprite que scene.js pose (scale.setScalar) ; distance mesurée au sol
   (x, z) seulement. La caméra tourne et la vue est en perspective : deux
   nœuds éloignés au sol peuvent encore se recouvrir à l'écran quand ils
   s'alignent avec elle, ce que ce test ne mesure pas : les étiquettes,
   elles, sont mesurées à l'écran plus bas. */
function chevauchements(src = moduleAccueil()) {
    const appel = optionsAccueil(src);
    const halos = runScene(appel).halos();
    if (halos.length !== appel.nodes.length) return [`${halos.length} halos pour ${appel.nodes.length} nœuds`];
    const out = [];
    halos.forEach((a, i) => halos.forEach((b, j) => {
        if (j > i && Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z) < (a.scale.x + b.scale.x) / 2)
            out.push(`${appel.nodes[i].id} et ${appel.nodes[j].id}`);
    }));
    return out;
}

test('nœuds de galaxie, scène exécutée : un halo par nœud, aucun ne chevauche un autre au sol (x, z)', () => {
    assert.deepEqual(chevauchements(), []);
});

// Place d'AITHAN dans le module de l'accueil, ancre des témoins qui le déplacent.
const PLACE_AITHAN = 'x:   60, z: 165';

test('témoin des halos : AITHAN posé sur FEMED est signalé', () => {
    const src = moduleAccueil(), casse = src.replace(PLACE_AITHAN, 'x:  -80, z:  85');
    assert.notEqual(casse, src, 'le défaut doit modifier le module de l\'accueil');
    assert.deepEqual(chevauchements(casse), ['aithan et femed']);
});

/* ─── Étiquettes à l'écran, sur un tour complet ────────────
   La scène de l'accueil tourne sur le vrai Three.js (realThree,
   helpers/scene.mjs : seul le moteur de rendu est doublé), dans le cadre
   de la bande à chaque largeur. Mouvement réduit, et la caméra fait un
   tour complet glissé 1 px à la fois (0,006 rad), deux images par angle :
   la première projette encore avec l'orientation de l'image d'avant,
   comme dans le navigateur. On lit la place que scene.js donne à chaque
   étiquette (style.left, style.top) et l'on vérifie deux choses : aucun
   texte d'étiquette n'en recouvre un autre, et chaque texte reste entier
   dans le cadre, le centre de son nœud aussi. camY et radius sont passés
   tels que l'accueil les passe, c'est-à-dire absents : scene.js prend ses
   valeurs (112, 400), et runScene ne pose pas sa pose de repos.

   Approximations, faute de navigateur :
   - la boîte du texte est calculée, pas mesurée. Police à chasse fixe de
     11 px depuis le lot 3 (spec 5.4 ; 10 px avant), interlettrage 0,09 em
     (.node-link, accueil.css) : 7,59 px par caractère avec une chasse de
     0,6 em, celle des polices de téléphone (SF Mono, Roboto Mono, Droid
     Sans Mono) ; Consolas, sous Windows, n'en fait que 0,55 em. Hauteur
     13 px (12 px mesurés dans Edge à 10 px, à l'échelle) ; centrée
     horizontalement sur le nœud, de 18 à 5 px au-dessus du `top` que
     scene.js pose (padding de 6 px sous le texte).
   - les cadres sont ceux de #labels mesurés dans Edge à chaque largeur.
   - seuls les textes comptent : les zones cliquables (padding de 6 et
     9 px) de deux étiquettes se touchent encore sous certains angles à
     238 px de haut, comme celles de FEMED et BATTLE OF ROLES avant ce lot.
   - la respiration n'est pas jouée : en mouvement réduit chaque nœud
     reste à sa hauteur h. Dans le navigateur, il monte et descend de 7
     unités, soit 3 à 8 px dans la bande de 238 px selon sa profondeur, à
     une phase tirée au hasard : deux nœuds en opposition de phase peuvent
     se rapprocher d'une douzaine de px. Aucune place d'AITHAN gardée dans
     le cadre ne laisse cette marge au repos (7,4 px au mieux, au bord du
     cadre) ; la sienne laisse au moins 4,7 px, FEMED et BATTLE OF ROLES
     6,9 entre eux. Des frôlements restent possibles en mouvement, AITHAN
     et FEMED surtout : mesurés dans Edge sur un tour en temps réel,
     phases forcées en opposition, au plus 0,9 % des échantillons et
     19 px². */
const three = await import('../assets/vendor/three.module.min.js');
// Bande de galaxie du lot 3 (spec 5.3) : clamp(240px, 26vw, 330px) au-dessus de 820 px
// (360 px au plus dans la spec, ramené à 330 par la mesure d'acceptation).
const CADRES = [[375, 329, 238], [768, 696.9, 238], [820, 744.2, 238], [1024, 1024, 266.2], [1440, 1440, 330]];
const CHASSE = 7.59;   // 11 px × (0,6 + 0,09)
const HAUT_TEXTE = 18, BAS_TEXTE = 5;   // au-dessus du top posé par scene.js
const PAS_PAR_TOUR = Math.ceil(2 * Math.PI / .006);   // pas de 1 px glissé

/* Le nœud de Line (identifiant sniper) était à x -235 et sortait du
   cadre de 329 px à 375 px (écart antérieur au lot 2, l'étiquette plus
   courte n'y suffisait pas). Rapproché du centre le 27/11 (spec 5.8), il
   y rentre : plus aucune exception, tout nœud hors cadre est signalé. */
const HORS_CADRE_CONNU = [];

function tourDeCamera(src = moduleAccueil()) {
    const appel = optionsAccueil(src);
    const recouvrements = new Set(), horsCadre = new Set();
    for (const [largeur, w, h] of CADRES) {
        const scene = runScene({ camY: undefined, radius: undefined, ...appel },
            { reduce: true, three: realThree(three), size: { width: w, height: h } });
        if (scene.labels.length !== appel.nodes.length) {
            const ecart = `${largeur} px : ${scene.labels.length} étiquettes pour ${appel.nodes.length} nœuds`;
            return { recouvrements: [ecart], horsCadre: [ecart] };
        }
        pointer(scene.host, 'pointerdown', 0);
        for (let k = 0; k < PAS_PAR_TOUR; k++) {
            pointer(scene.win, 'pointermove', k);
            scene.step(); scene.step();
            const boites = scene.labels.map((a, i) => {
                const x = parseFloat(a.style.left), top = parseFloat(a.style.top), demi = a.textContent.length * CHASSE / 2;
                const b = { id: appel.nodes[i].id, gauche: x - demi, droite: x + demi, haut: top - HAUT_TEXTE, bas: top - BAS_TEXTE };
                // Texte entier dans le cadre (côtés et haut), centre du nœud au-dessus du bas.
                if (!(b.gauche >= 0 && b.droite <= w && b.haut >= 0 && top + 12 <= h)) horsCadre.add(`${largeur} px : ${b.id}`);
                return b;
            });
            boites.forEach((a, i) => boites.slice(i + 1).forEach(b => {
                if (Math.min(a.droite, b.droite) > Math.max(a.gauche, b.gauche) && Math.min(a.bas, b.bas) > Math.max(a.haut, b.haut))
                    recouvrements.add(`${largeur} px : ${a.id} et ${b.id}`);
            }));
        }
    }
    return { recouvrements: [...recouvrements], horsCadre: [...horsCadre] };
}

test('étiquettes de la galaxie, scène exécutée sur un tour complet : aucun texte n\'en recouvre un autre, de 375 à 1440 px', () => {
    assert.deepEqual(tourDeCamera().recouvrements, []);
});

test('nœuds de la galaxie, scène exécutée sur un tour complet : chaque nœud et le texte de son étiquette restent dans le cadre, de 375 à 1440 px', () => {
    assert.deepEqual(tourDeCamera().horsCadre, HORS_CADRE_CONNU);
});

// Témoins : AITHAN déplacé dans le module de l'accueil (`de` : texte remplacé).
const aithanEn = (vers, de = PLACE_AITHAN) => {
    const src = moduleAccueil(), casse = src.replace(de, vers);
    assert.notEqual(casse, src, 'le défaut doit modifier le module de l\'accueil');
    return tourDeCamera(casse);
};
const LARGEURS = CADRES.map(([largeur]) => largeur);
const aithanHorsCadre = ({ horsCadre }) => horsCadre.filter(p => !HORS_CADRE_CONNU.includes(p));

// Bande de 266 px à 1024 px depuis le lot 3 : le recouvrement s'y voit aussi.
test('témoin des étiquettes à l\'écran : AITHAN remis à x 150, z 95 (bande de 240 px), son texte recouvre celui de BATTLE OF ROLES', () => {
    assert.deepEqual(aithanEn('x:  150, z:  95').recouvrements, ['375 px : aithan et battle', '768 px : aithan et battle', '820 px : aithan et battle', '1024 px : aithan et battle']);
});

/* Tout Night (03/12) : posé haut, près du centre. À la hauteur des autres
   nœuds, son étiquette en croise une sur un tour de caméra : avec cinq
   étiquettes dans la bande de 238 px du téléphone, il n'y avait pas de place
   au niveau des quatre autres (recherche sur tout le plan, 03/12). */
const PLACE_TOUTNIGHT = 'x:  -60, z:   0, h: 114';
test('témoin des étiquettes : TOUT NIGHT redescendu à h 48, au niveau des autres, recouvre une étiquette', () => {
    const src = moduleAccueil(), casse = src.replace(PLACE_TOUTNIGHT, 'x:  -60, z:   0, h: 48');
    assert.notEqual(casse, src, 'le défaut doit modifier le module de l\x27accueil');
    assert.ok(tourDeCamera(casse).recouvrements.some(p => p.includes('toutnight')), 'recouvrement non signalé');
});

test('témoin du cadre : AITHAN posé hors champ (x 2500, z 2500) est signalé à chaque largeur', () => {
    assert.deepEqual(aithanHorsCadre(aithanEn('x: 2500, z: 2500')), LARGEURS.map(l => `${l} px : aithan`));
});

// Sort par le haut ou par le bas seulement : un cadre qui ne lirait que la
// largeur, ou qu'un bord sur deux, le laisserait passer.
for (const [h, bord] of [[400, 'au-dessus'], [-400, 'au-dessous']]) {
    test(`témoin du cadre : AITHAN posé à h ${h}, ${bord} du cadre, est signalé à chaque largeur`, () => {
        assert.deepEqual(aithanHorsCadre(aithanEn(`${PLACE_AITHAN}, h: ${h},`, `${PLACE_AITHAN}, h: 40,`)), LARGEURS.map(l => `${l} px : aithan`));
    });
}

// Le centre du nœud reste dans le cadre, à 6 px du bord, mais le texte de
// l'étiquette, centré sur lui, est coupé par le bord de la bande à 375 px.
test('témoin du cadre : AITHAN poussé à x 60, z 200, texte coupé par le bord à 375 px, est signalé', () => {
    assert.deepEqual(aithanHorsCadre(aithanEn('x:   60, z: 200')), ['375 px : aithan']);
});
