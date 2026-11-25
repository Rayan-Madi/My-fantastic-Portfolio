import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { runInNewContext } from 'node:vm';
import { loadPage, parseHTML, all, byClass, byTag, byId, hasClass, descendants, text, norm, readText, idsIn } from './helpers/html.mjs';

export const ACCUEIL = ['sniper', 'aithan', 'femed', 'battle'];
const COULEURS = { sniper: '#35d6e8', aithan: '#9a58eb', femed: '#f5436f', battle: '#35d6e8' };
const SCENE_IMPORT = /import \{ initScene \} from '\.\/assets\/js\/scene\.js';/;

const moduleAccueil = () => byTag(loadPage('index.html'), 'script').filter(s => s.attrs.type === 'module').map(text).join('\n');

/* ─── Doublure de document ─────────────────────────────────
   querySelectorAll applique vraiment son sélecteur à l'arbre de
   index.html : une faute dans le sélecteur du survol ne rend plus aucune
   vignette. Sélecteurs gérés : balise, .classe, [attribut] et
   [attribut="valeur"], enchaînés sans espace. Tout autre sélecteur fait
   échouer le test plutôt que de rendre une réponse inventée. */
function filtre(sel) {
    if (typeof sel !== 'string') throw new Error(`sélecteur non géré par la doublure : ${sel}`);
    const balise = /^[a-z][\w-]*/i.exec(sel)?.[0].toLowerCase();
    const conditions = balise ? [n => n.tag === balise] : [];
    const partie = /\.([\w-]+)|\[([\w-]+)(?:="([^"]*)")?\]/y;
    partie.lastIndex = balise ? balise.length : 0;
    for (let m; partie.lastIndex < sel.length && (m = partie.exec(sel));) {
        const [, classe, attr, valeur] = m;
        conditions.push(classe ? n => hasClass(n, classe) : valeur === undefined ? n => attr in n.attrs : n => n.attrs[attr] === valeur);
    }
    if (partie.lastIndex !== sel.length || !conditions.length) throw new Error(`sélecteur non géré par la doublure : ${sel}`);
    return n => conditions.every(c => c(n));
}

// Élément doublé : dataset tiré des data-*, écouteurs notés, declencher(ev) les appelle.
function elementFactice(n) {
    const ecouteurs = {};
    const dataset = Object.fromEntries(Object.entries(n.attrs).filter(([k]) => k.startsWith('data-'))
        .map(([k, v]) => [k.slice(5).replace(/-(\w)/g, (_, c) => c.toUpperCase()), v]));
    return { dataset, addEventListener: (ev, fn) => { (ecouteurs[ev] ??= []).push(fn); }, declencher: ev => (ecouteurs[ev] ?? []).forEach(f => f()) };
}

// Un même élément de la page rend toujours la même doublure.
function documentFactice(doc = loadPage('index.html')) {
    const doublures = new Map();
    const doubler = n => { if (!doublures.has(n)) doublures.set(n, elementFactice(n)); return doublures.get(n); };
    return { doubler, document: { getElementById: id => ({ id }), querySelectorAll: sel => all(doc, filtre(sel)).map(doubler) } };
}

// Exécute le module de l'accueil avec une scène factice (objs) et un document doublé.
function executerAccueil(objs, document = documentFactice().document, src = moduleAccueil()) {
    const corps = src.replace(SCENE_IMPORT, '');
    if (corps === src) throw new Error('import de initScene introuvable');
    const appels = [];
    runInNewContext(`'use strict';\n${corps}`, {
        initScene: o => { appels.push(o); return objs ? { objs } : null; },
        document
    });
    return appels;
}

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
    ['vignette AITHAN avec l\'image de Sniper', s => s.replace('src="assets/img/aithan.webp"', 'src="assets/img/sniper.jpg"')],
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
    const [appel] = executerAccueil(null);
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

function survol(src) {
    const doc = loadPage('index.html');
    const objs = [...ACCUEIL].reverse().map(id => ({ d: { id }, hot: false }));
    const { document, doubler } = documentFactice(doc);
    executerAccueil(objs, document, src);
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

/* ─── Scène de l'accueil exécutée ──────────────────────────
   scene.js tourne dans un contexte vm avec les options que le module de
   l'accueil lui passe vraiment. THREE est une doublure qui garde la
   position et la taille des sphères et des halos ; createElement('a')
   rend un lien qui note ses attributs ; la boucle d'animation ne démarre
   pas. On lit ce que la page montrerait : les liens des étiquettes et la
   place des halos. Imports réécrits comme dans scene.test.mjs : un import
   inconnu fait échouer. */
const SCENE_JS = readText('assets/js/scene.js');
const IMPORTS = /import\s+(?:\*\s+as\s+(\w+)|(\{[^}]*\}))\s+from\s+'([^']+)';/g;
const enScript = src => `'use strict';\n${src
    .replace(IMPORTS, (_, ns, noms, spec) => `const ${ns ?? noms} = __import('${spec}');`)
    .replace('export function initScene(', 'function initScene(')}\n;initScene`;

// Doublure à tout faire : propriété, appel ou new rendent une doublure.
function doublure() {
    const props = new Map();
    return new Proxy(function () {}, {
        get(_, key) {
            if (key === Symbol.toPrimitive) return () => 0;
            if (key === 'then') return undefined;
            if (!props.has(key)) props.set(key, doublure());
            return props.get(key);
        },
        set(_, key, value) { props.set(key, value); return true; },
        apply: () => doublure(),
        construct: () => doublure()
    });
}

function executerScene(options, src = SCENE_JS) {
    const liens = [], halos = [];
    class Vec3 {
        constructor(x = 0, y = 0, z = 0) { this.set(x, y, z); }
        set(x, y, z) { Object.assign(this, { x, y, z }); return this; }
        copy(v) { return this.set(v.x, v.y, v.z); }
    }
    class Objet3D {
        constructor() { this.position = new Vec3(); this.taille = 1; this.scale = { setScalar: s => { this.taille = s; } }; this.material = doublure(); }
        computeLineDistances() {}
    }
    const propres = { Vector3: Vec3, Mesh: Objet3D, LineSegments: Objet3D, Sprite: class extends Objet3D { constructor() { super(); halos.push(this); } } };
    const THREE = new Proxy(propres, { get: (t, k) => t[k] ?? doublure() });
    const lien = () => {
        const attrs = {};
        return { style: {}, setAttribute: (k, v) => { attrs[k] = String(v); }, getAttribute: k => attrs[k] ?? null, addEventListener() {} };
    };
    const modules = { '../vendor/three.module.min.js': THREE, './drag.js': { attachDrag() {} } };
    const MEDIA = ['(prefers-reduced-motion: reduce)', '(max-width: 820px)'];
    const initScene = runInNewContext(enScript(src), {
        __import: spec => { if (!(spec in modules)) throw new Error(`import inattendu : ${spec}`); return modules[spec]; },
        matchMedia: q => { if (!MEDIA.includes(q)) throw new Error(`matchMedia : requête inattendue ${q}`); return { matches: false }; },
        document: { hidden: false, addEventListener() {}, createElement: tag => tag === 'a' ? lien() : doublure() },
        window: {}, addEventListener() {}, requestAnimationFrame() {},
        IntersectionObserver: class { observe() {} },
        performance: { now: () => 0 }, devicePixelRatio: 1
    }, { filename: 'assets/js/scene.js' });
    const surface = { style: {}, addEventListener() {}, getBoundingClientRect: () => ({ top: 0, width: 1000, height: 600 }) };
    initScene({ ...options, canvas: surface, host: surface, labelBox: { appendChild: a => liens.push(a) } });
    return { liens, halos };
}

/* Étiquettes : un lien par nœud, vers la fiche, dont le nom accessible
   est « nom, technologies ». Lu sur les liens que scene.js crée, donc un
   tiret cadratin remis par concaténation ou par — se voit aussi. */
function etiquettes(src = SCENE_JS) {
    const [appel] = executerAccueil(null);
    const vues = executerScene(appel, src).liens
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
        const casse = SCENE_JS.replace(ARIA, remplacement);
        assert.notEqual(casse, SCENE_JS, 'le défaut doit modifier scene.js');
        const { vues, attendues } = etiquettes(casse);
        assert.notDeepEqual(vues, attendues);
    });
}

/* Halos : deux halos qui se chevauchent se fondent en une seule tache et
   l'on ne voit plus qu'un nœud. Rayon d'un halo : la moitié de la taille
   du sprite que scene.js pose ; distance mesurée au sol (x, z). */
function chevauchements(src = moduleAccueil()) {
    const [appel] = executerAccueil(null, undefined, src);
    const { halos } = executerScene(appel);
    if (halos.length !== appel.nodes.length) return [`${halos.length} halos pour ${appel.nodes.length} nœuds`];
    const out = [];
    halos.forEach((a, i) => halos.forEach((b, j) => {
        if (j > i && Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z) < (a.taille + b.taille) / 2)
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
