import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { loadPage, parseHTML, all, byClass, byTag, byId, descendants, text, norm, readText, idsIn } from './helpers/html.mjs';
import { matches } from './helpers/cascade.mjs';
import { SCENE, pageModule, runPageModule, runScene } from './helpers/scene.mjs';

export const ACCUEIL = ['sniper', 'aithan', 'femed', 'battle'];
const COULEURS = { sniper: '#35d6e8', aithan: '#9a58eb', femed: '#f5436f', battle: '#35d6e8' };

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

// Élément doublé : dataset tiré des data-*, écouteurs notés, declencher(ev) les appelle.
function elementFactice(n) {
    const ecouteurs = {};
    const dataset = Object.fromEntries(Object.entries(n.attrs).filter(([k]) => k.startsWith('data-'))
        .map(([k, v]) => [k.slice(5).replace(/-(\w)/g, (_, c) => c.toUpperCase()), v]));
    return { dataset, addEventListener: (ev, fn) => { (ecouteurs[ev] ??= []).push(fn); }, declencher: ev => (ecouteurs[ev] ?? []).forEach(f => f()) };
}

// Un même élément de la page rend toujours la même doublure.
function documentFactice(doc) {
    const doublures = new Map();
    const doubler = n => { if (!doublures.has(n)) doublures.set(n, elementFactice(n)); return doublures.get(n); };
    return { doubler, document: { getElementById: id => ({ id }), querySelectorAll: sel => all(doc, selecteur(sel)).map(doubler) } };
}

// Options que le module de l'accueil passe à initScene (runPageModule,
// helpers/scene.mjs : sans WebGL, initScene rend null).
const optionsAccueil = (src = moduleAccueil()) => runPageModule(src)[0];

test('vignettes : quatre projets dans l\'ordre, data-project et lien vers la fiche', () => {
    const cartes = byClass(loadPage('index.html'), 'project-card');
    assert.deepEqual(cartes.map(c => c.attrs['data-project']), ACCUEIL);
    assert.deepEqual(cartes.map(c => c.attrs.href), ACCUEIL.map(id => `mesprojets.html#${id}`));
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
        const vue = { titre: titreDe(byTag(carte, 'h3')[0]), ...imageDe(carte) };
        const attendue = { titre: titreDe(byTag(fiche, 'h2')[0]), ...imageDe(byClass(fiche, 'project-media')[0] ?? fiche) };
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
    ['tiret cadratin dans la ligne des technologies', s => s.replace('<p>PYTHON · OLLAMA</p>', '<p>PYTHON — OLLAMA</p>')]
];
for (const [nom, defaut] of DEFAUTS_VIGNETTES) {
    test(`témoin des vignettes : ${nom} est signalé`, () => {
        const src = readText('index.html'), casse = defaut(src);
        assert.notEqual(casse, src, 'le défaut doit modifier index.html');
        assert.ok(ecartsVignettes(parseHTML(casse), loadPage('mesprojets.html')).length > 0, 'défaut non signalé');
    });
}

test('nœuds de galaxie : mêmes identifiants, liens vers les fiches, couleur par catégorie', () => {
    const appel = optionsAccueil();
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

const DEFAUTS_SURVOL = [
    ['lien par position (galaxy.objs[i])', s => s.replace('.forEach(card => {', '.forEach((card, i) => {').replace(/galaxy\.objs\.find\([^;]+;/, 'galaxy.objs[i];')],
    ['faute dans le sélecteur des vignettes', s => s.replace("'.project-card[data-project]'", "'.project-card[data-projet]'")],
    ['blur retiré', s => s.replace("['mouseleave', 'blur']", "['mouseleave']")],
    ['mouseleave retiré', s => s.replace("['mouseleave', 'blur']", "['blur']")]
];
for (const [nom, defaut] of DEFAUTS_SURVOL) {
    test(`témoin du survol : ${nom} est signalé`, () => {
        const src = moduleAccueil(), casse = defaut(src);
        assert.notEqual(casse, src, 'le défaut doit modifier le module de l\'accueil');
        assert.notDeepEqual(survol(casse), ATTENDU);
    });
}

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
   (x, z). */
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

test('nœuds de galaxie, scène exécutée : un halo par nœud, aucun ne chevauche un autre', () => {
    assert.deepEqual(chevauchements(), []);
});

test('témoin des halos : AITHAN posé sur FEMED est signalé', () => {
    const src = moduleAccueil(), casse = src.replace('x:  150, z:  95', 'x:  -80, z:  85');
    assert.notEqual(casse, src, 'le défaut doit modifier le module de l\'accueil');
    assert.deepEqual(chevauchements(casse), ['aithan et femed']);
});
