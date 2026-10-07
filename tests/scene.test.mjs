import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
import { PAGES, loadPage, parseHTML, byTag, byId, descendants, text, readText } from './helpers/html.mjs';
import { loadCSS, rulesFor, pageRules } from './helpers/css.mjs';
import { cascaded } from './helpers/cascade.mjs';

const moduleScript = page => byTag(loadPage(page), 'script').filter(s => s.attrs.type === 'module').map(text).join('\n');

test('accueil : glisser activé', () => {
    assert.match(moduleScript('index.html'), /drag:\s*true/);
});

test('Projets et Contact : scène décorative, sans glisser', () => {
    for (const page of ['mesprojets.html', 'contact.html']) assert.doesNotMatch(moduleScript(page), /drag:/, page);
});

/* ─── Glisser : l'option que la scène reçoit vraiment ─────
   Les deux tests ci-dessus cherchent « drag: » dans le texte du module :
   `// drag: true,` passait sur l'accueil. Ici le module de chaque page
   est exécuté, initScene et document remplacés par des doublures, et
   l'on lit l'option drag que la scène reçoit. Seule la ligne d'import de
   la scène est retirée ; tout autre import fait échouer le test. */
const SCENE_IMPORT = "import { initScene } from './assets/js/scene.js';";
function sceneCalls(src) {
    const body = src.replace(SCENE_IMPORT, '');
    if (body === src) throw new Error('import de initScene introuvable dans le module');
    const calls = [];
    runInNewContext(`'use strict';\n${body}`, {
        initScene: o => { calls.push(o); return null; },
        document: { getElementById: id => ({ id }), querySelectorAll: () => [] }
    });
    return calls;
}

/* Spec 3.6 : à l'accueil, pointerdown est écouté sur #scene-band, la
   bande qui reçoit touch-action: pan-y pinch-zoom (tests de la cascade,
   plus bas, sur le même identifiant BAND_ID). scene.js écoute o.host :
   l'hôte reçu par la scène doit donc être cette bande. Sur #hero, voisin
   de la bande, glisser sur la galaxie ne la tournerait plus et un glissé
   de souris sur le texte d'accueil tournerait la caméra. La doublure de
   getElementById rend { id } : l'hôte se lit par son identifiant. */
const BAND_ID = 'scene-band';
function dragProblems(page, src = moduleScript(page)) {
    const calls = sceneCalls(src);
    if (calls.length !== 1) return [`${page} : ${calls.length} appel(s) à initScene, 1 attendu`];
    const { drag, host } = calls[0], home = page === 'index.html', out = [];
    if (!(home ? drag === true : !drag)) out.push(`${page} : drag = ${drag}, attendu ${home ? 'true' : 'absent ou faux'}`);
    if (home && host?.id !== BAND_ID) out.push(`${page} : hôte = ${host?.id ?? host}, attendu ${BAND_ID}`);
    return out;
}

test('glisser : la scène de l\'accueil reçoit drag: true et l\'hôte #scene-band, celles de Projets et Contact pas de drag', () => {
    assert.deepEqual(PAGES.flatMap(page => dragProblems(page)), []);
});

const BAND_HOST = "host: document.getElementById('scene-band')";
const DRAG_DEFECTS = [
    ['accueil : drag: true commenté par //', 'index.html', s => s.replace(/drag: true,/, '// drag: true,')],
    ['accueil : drag: true dans un bloc de commentaire', 'index.html', s => s.replace(/drag: true,/, '/*\n            drag: true,\n            */')],
    ['accueil : drag: false', 'index.html', s => s.replace(/drag: true,/, 'drag: false,')],
    ['accueil : drag: true sorti de l\'appel à initScene', 'index.html',
        s => s.replace(/drag: true,/, '').replace('const galaxy = initScene(', 'const reglages = { drag: true };\n        const galaxy = initScene(')],
    ['accueil : second appel à initScene, sans drag', 'index.html',
        s => s.replace('// Survoler', "initScene({ canvas: document.getElementById('scene'), host: document.getElementById('scene-band'), nodes: [] });\n\n        // Survoler")],
    ['accueil : glisser écouté sur #hero', 'index.html', s => s.replace(BAND_HOST, "host: document.getElementById('hero')")],
    ['accueil : glisser écouté sur le canevas', 'index.html', s => s.replace(BAND_HOST, "host: document.getElementById('scene')")],
    ['accueil : hôte retiré de l\'appel', 'index.html', s => s.replace(`${BAND_HOST},`, '')],
    ['Projets : drag: true ajouté', 'mesprojets.html', s => s.replace('camY:', 'drag: true,\n            camY:')],
    ['Contact : drag: true ajouté', 'contact.html', s => s.replace('camY:', 'drag: true,\n            camY:')]
];
for (const [name, page, defect] of DRAG_DEFECTS) {
    test(`témoin : ${name} est signalé`, () => {
        const src = moduleScript(page), broken = defect(src);
        assert.notEqual(broken, src, `le défaut doit modifier le module de ${page}`);
        const found = dragProblems(page, broken);
        assert.ok(found.length > 0 && found.every(p => p.startsWith(`${page} : `)), `signalé : ${JSON.stringify(found)}`);
    });
}

test('scene.js délègue le glisser à drag.js', () => {
    const js = readText('assets/js/scene.js');
    assert.match(js, /import \{ attachDrag \} from '\.\/drag\.js';/);
    assert.match(js, /if \(o\.drag\) attachDrag\(o\.host, window,/);
    assert.doesNotMatch(js, /addEventListener\('pointerdown'/);
});

test('plongée de caméra coupée en mouvement réduit', () => {
    assert.match(readText('assets/js/scene.js'), /if \(o\.dive && !reduceMotion\)/);
});

test('bande de galaxie : défilement vertical et zoom laissés au navigateur', () => {
    assert.ok(rulesFor(loadCSS('assets/css/accueil.css'), '.scene-band', { media: null })
        .some(r => r.decls['touch-action'] === 'pan-y pinch-zoom'));
});

/* ─── Glisser : l'écart fait tourner la caméra ─────────────
   Le branchement ci-dessus s'arrête à `window,` : un rappel vide ou un
   angle qui ignore `drag` passaient. Chaque ligne doit être du code vivant :
   en début de ligne (rien devant, donc pas derrière //) et hors d'un
   commentaire de bloc resté ouvert. */
function liveLine(js, re) {
    const m = re.exec(js);
    if (!m) return false;
    const before = js.slice(0, m.index);
    return before.lastIndexOf('/*') <= before.lastIndexOf('*/');
}

const DRAG_CALL = /^[ \t]*if \(o\.drag\) attachDrag\(o\.host, window, dx => \{ drag \+= dx \* \.006; \}\);/m;

function rotationProblems(js) {
    const out = [];
    if (!liveLine(js, DRAG_CALL)) out.push('écart du glisser non ajouté à drag');
    if (!liveLine(js, /^[ \t]*angle = clock \* TOUR \+ drag;/m)) out.push('drag absent de l\'angle de caméra');
    return out;
}

test('glisser sur l\'accueil : l\'écart s\'ajoute à l\'angle de la caméra', () => {
    assert.deepEqual(rotationProblems(readText('assets/js/scene.js')), []);
});

const ROTATION_DEFECTS = [
    ['rappel du glisser vide', /dx => \{ drag \+= dx \* \.006; \}/, 'dx => {}'],
    ['écart multiplié par zéro', /drag \+= dx \* \.006;/, 'drag += dx * 0;'],
    ['angle sans drag', /angle = clock \* TOUR \+ drag;/, 'angle = clock * TOUR;'],
    ['ligne du glisser commentée', /if \(o\.drag\) attachDrag/, '// if (o.drag) attachDrag'],
    ['ligne de l\'angle commentée', /angle = clock \* TOUR \+ drag;/, '// angle = clock * TOUR + drag;'],
    ['ligne du glisser dans un bloc de commentaire', /if \(o\.drag\) attachDrag[^\n]*/, '/*\n    $&\n    */'],
    ['ligne de l\'angle dans un bloc de commentaire', /angle = clock \* TOUR \+ drag;/, '/*\n        $&\n        */']
];
for (const [name, from, to] of ROTATION_DEFECTS) {
    test(`témoin : ${name} est signalé`, () => {
        const js = readText('assets/js/scene.js'), broken = js.replace(from, to);
        assert.notEqual(broken, js, 'le défaut doit modifier scene.js');
        assert.ok(rotationProblems(broken).length > 0, 'défaut non signalé');
    });
}

/* ─── Glisser : un seul branchement, celui que garde o.drag ──
   rotationProblems prouve que l'appel gardé existe, pas qu'il est le seul :
   un second attachDrag sans garde, posé dessous, ferait tourner la scène
   de toutes les pages et capterait les gestes au-dessus du formulaire de
   contact. Le nom attachDrag n'apparaît donc que deux fois, dans l'import
   et dans l'appel gardé, tous deux du code vivant : un second appel, un
   alias ou un .call comptent, même en commentaire (un faux rouge se voit,
   un faux vert non). Et la scène ne réécrit pas o.drag : la garde lirait
   alors une valeur que la page n'a pas donnée. */
const DRAG_IMPORT = /^import \{ attachDrag \} from '\.\/drag\.js';/m;
function dragWiringProblems(js) {
    const out = [];
    if (!liveLine(js, DRAG_IMPORT)) out.push('import de attachDrag absent ou commenté');
    if (!liveLine(js, DRAG_CALL)) out.push('appel de attachDrag gardé par if (o.drag) absent ou commenté');
    const uses = js.match(/\battachDrag\b/g)?.length ?? 0;
    if (uses !== 2) out.push(`attachDrag cité ${uses} fois, 2 attendus (import et appel gardé)`);
    if (/\bo\.drag\s*[|&?]*=(?!=)/.test(js)) out.push('o.drag réécrit dans scene.js');
    return out;
}

test('glisser : scene.js ne branche les gestes que si la page passe drag', () => {
    assert.deepEqual(dragWiringProblems(readText('assets/js/scene.js')), []);
});

const unguarded = target => `$&\n    attachDrag(${target}, window, dx => { drag += dx * .006; });`;
const DRAG_WIRING_DEFECTS = [
    ['second appel sans garde, sur l\'hôte', DRAG_CALL, unguarded('o.host')],
    ['second appel sans garde, sur le canevas', DRAG_CALL, unguarded('o.canvas')],
    ['second appel par un alias', DRAG_CALL, '$&\n    const brancher = attachDrag;\n    brancher(o.canvas, window, () => {});'],
    ['garde toujours vraie : if (o.drag || true)', 'if (o.drag) attachDrag', 'if (o.drag || true) attachDrag'],
    ['garde retirée', 'if (o.drag) attachDrag', 'attachDrag'],
    ['o.drag forcé à true avant la garde', 'if (o.drag) attachDrag', 'o.drag = true;\n    if (o.drag) attachDrag'],
    ['o.drag forcé par ??=', 'if (o.drag) attachDrag', 'o.drag ??= true;\n    if (o.drag) attachDrag'],
    ['import commenté', DRAG_IMPORT, '// $&']
];
for (const [name, from, to] of DRAG_WIRING_DEFECTS) {
    test(`témoin : ${name} est signalé`, () => {
        const js = readText('assets/js/scene.js'), broken = js.replace(from, to);
        assert.notEqual(broken, js, 'le défaut doit modifier scene.js');
        assert.ok(dragWiringProblems(broken).length > 0, 'défaut non signalé');
    });
}

/* ─── Plongée en mouvement réduit : la garde doit être du code vivant ──
   Le test du brief, plus haut, trouve aussi la garde laissée dans un
   commentaire, en fin de ligne ou en bloc, derrière un `if (o.dive) {`. */
const diveProblems = js => liveLine(js, /^[ \t]*if \(o\.dive && !reduceMotion\) \{/m) ? [] : ['plongée non coupée en mouvement réduit'];

test('plongée coupée en mouvement réduit : la garde est du code vivant', () => {
    assert.deepEqual(diveProblems(readText('assets/js/scene.js')), []);
});

const DIVE_GUARD_TEXT = /if \(o\.dive && !reduceMotion\) \{/;
const DIVE_DEFECTS = [
    ['garde ramenée à if (o.dive)', 'if (o.dive) {'],
    ['garde gardée en commentaire de fin de ligne', 'if (o.dive) { // if (o.dive && !reduceMotion) {'],
    ['garde gardée dans un bloc de commentaire', '/*\n        if (o.dive && !reduceMotion) {\n        */\n        if (o.dive) {']
];
for (const [name, to] of DIVE_DEFECTS) {
    test(`témoin : ${name} est signalé`, () => {
        const js = readText('assets/js/scene.js'), broken = js.replace(DIVE_GUARD_TEXT, to);
        assert.notEqual(broken, js, 'le défaut doit modifier scene.js');
        assert.deepEqual(diveProblems(broken), ['plongée non coupée en mouvement réduit']);
    });
}

/* ─── Mouvement réduit : reduceMotion lit bien la préférence ──
   La garde de plongée, l'horloge de rotation et la respiration des nœuds
   lisent toutes reduceMotion ; les tests ci-dessus ne voient que le nom.
   Lue sur no-preference, ou forcée à false, la scène bougerait pour qui a
   demandé le contraire. La définition est du code vivant au niveau du
   module, et chaque autre mention est une lecture !reduceMotion : une
   réaffectation, une constante ou un paramètre du même nom qui la masque,
   une lecture inversée ou doublement niée sont signalés. Une lecture
   légitime écrite autrement serait un faux rouge, visible. */
const REDUCE_DEF = /^const reduceMotion = matchMedia\('\(prefers-reduced-motion: reduce\)'\)\.matches;/m;
function reduceMotionProblems(js) {
    const out = [];
    if (!liveLine(js, REDUCE_DEF)) out.push('reduceMotion ne lit pas prefers-reduced-motion: reduce au niveau du module');
    const bare = [...js.matchAll(/(!*)\breduceMotion\b/g)].filter(m => m[1] !== '!').length;
    if (bare !== 1) out.push(`reduceMotion cité ${bare} fois sans être lu en !reduceMotion, 1 attendu (sa définition)`);
    return out;
}

test('mouvement réduit : reduceMotion lit prefers-reduced-motion: reduce et n\'est jamais réécrit', () => {
    assert.deepEqual(reduceMotionProblems(readText('assets/js/scene.js')), []);
});

const SCENE_START = 'export function initScene(o) {';
const REDUCE_DEFECTS = [
    ['préférence lue sur no-preference', '(prefers-reduced-motion: reduce)', '(prefers-reduced-motion: no-preference)'],
    ['reduceMotion forcé à false au niveau du module', REDUCE_DEF, 'const reduceMotion = false;'],
    ['reduceMotion masqué par une constante dans initScene', SCENE_START, `${SCENE_START}\n    const reduceMotion = false;`],
    ['reduceMotion masqué par un paramètre de initScene', SCENE_START, 'export function initScene(o, reduceMotion = false) {'],
    ['définition dans un bloc de commentaire', REDUCE_DEF, '/*\n$&\n*/'],
    ['lecture inversée dans la boucle', 'if (!reduceMotion) clock', 'if (reduceMotion) clock'],
    ['lecture doublement niée dans la boucle', 'if (!reduceMotion) clock', 'if (!!reduceMotion) clock']
];
for (const [name, from, to] of REDUCE_DEFECTS) {
    test(`témoin : ${name} est signalé`, () => {
        const js = readText('assets/js/scene.js'), broken = js.replace(from, to);
        assert.notEqual(broken, js, 'le défaut doit modifier scene.js');
        assert.ok(reduceMotionProblems(broken).length > 0, 'défaut non signalé');
    });
}

/* ─── Bande de galaxie au toucher ──────────────────────────
   Le navigateur combine la touch-action de l'élément touché et celle de
   tous ses ancêtres : un geste parti du canevas, d'une étiquette ou du
   HUD est bloqué dès que l'un d'eux retire le défilement vertical ou le
   zoom. Valeurs données par la cascade, toutes feuilles liées comprises,
   à chaque largeur, avec et sans JS, mouvement réduit ou non : une @media,
   une règle posée plus loin ou un sélecteur plus fort comptent comme dans
   le navigateur. Le test du brief, plus haut, ne lit que la règle de base. */
const ACCUEIL = 'assets/css/accueil.css', BASE_CSS = 'assets/css/base.css';
const TOUCH_WIDTHS = [360, 820, 821, 1280];
const tokensOf = v => v.trim().split(/\s+/);
// La bande elle-même : exactement pan-y et pinch-zoom, le glisser
// horizontal reste à la scène.
const bandValue = v => v !== undefined && tokensOf(v).length === 2
    && tokensOf(v).includes('pan-y') && tokensOf(v).includes('pinch-zoom');
// Ancêtres et contenu : auto (ou ce qui y revient) et manipulation laissent
// tout ; sinon pan-y et pinch-zoom doivent figurer dans la liste.
const keepsScrollAndZoom = v => v === undefined
    || /^(auto|manipulation|initial|unset|revert|revert-layer)$/i.test(v.trim())
    || (tokensOf(v).includes('pan-y') && tokensOf(v).includes('pinch-zoom'));
const who = n => `<${n.tag}${n.attrs.id ? '#' + n.attrs.id : n.attrs.class ? '.' + n.attrs.class : ''}>`;

// Largeurs lues dans les @media de la page, en plus de TOUCH_WIDTHS : la
// cascade ne change de valeur qu'à un seuil (min-width ou max-width), donc
// chaque seuil, un point au milieu de chaque intervalle entre deux seuils
// et un point de chaque côté des extrêmes couvrent toutes les largeurs.
// Une plage ajoutée entre deux largeurs fixes est vue à son propre seuil.
function touchWidths(rules) {
    const cuts = [...new Set(rules.flatMap(r => r.at)
        .flatMap(a => [...a.matchAll(/(?:min|max)-width:\s*(\d+(?:\.\d+)?)px/gi)].map(m => Number(m[1]))))]
        .sort((a, b) => a - b);
    const between = cuts.slice(1).map((c, i) => (cuts[i] + c) / 2);
    const outside = cuts.length ? [cuts[0] - 1, cuts.at(-1) + 1] : [];
    return [...new Set([...TOUCH_WIDTHS, ...cuts, ...between, ...outside])].sort((a, b) => a - b);
}

// `html` : source de index.html (témoins qui y posent un bloc <style>).
function touchProblems(replace = {}, html = readText('index.html')) {
    const out = [];
    for (const js of [false, true]) {
        const doc = parseHTML(html);
        byTag(doc, 'html')[0].attrs.class = js ? 'js' : '';
        const band = byId(doc, BAND_ID), labels = byId(doc, 'labels');
        if (!band || !labels) return ['index.html : #scene-band et #labels attendus'];
        // Étiquette telle que scene.js la crée dans #labels
        if (js) labels.children.push({ tag: 'a', attrs: { class: 'node-link', href: 'mesprojets.html' }, children: [], parent: labels });
        const rules = pageRules(doc, replace);
        const above = [];
        for (let n = band.parent; n && n.tag !== '#root'; n = n.parent) above.push(n);
        for (const width of touchWidths(rules)) {
            for (const reducedMotion of [false, true]) {
                const ta = el => cascaded(rules, el, 'touch-action', { width, reducedMotion });
                const at = `${width}px${js ? ', JS' : ''}${reducedMotion ? ', mouvement réduit' : ''}`;
                if (!bandValue(ta(band))) out.push(`${at}, ${who(band)} : touch-action = ${ta(band)}, attendu pan-y pinch-zoom`);
                for (const el of [...above, ...descendants(band)]) {
                    if (!keepsScrollAndZoom(ta(el))) out.push(`${at}, ${who(el)} : touch-action = ${ta(el)}`);
                }
            }
        }
    }
    return out;
}

// Un script qui pose touch-action passerait outre la feuille, quelle que
// soit la forme : style.touchAction, setProperty, cssText, attribut style.
// Aucun script n'en parle aujourd'hui, donc toute mention compte, même
// en commentaire : un faux rouge se voit, un faux vert non. Scripts lus :
// chaque fichier sous assets/js, sous-dossiers compris, et chaque <script>
// en ligne de index.html, module ou classique (celui du <head> en est un).
const SETS_TOUCH_ACTION = /touchAction|touch-action/;
const inlineScripts = html => byTag(parseHTML(html), 'script').filter(s => !('src' in s.attrs))
    .map((s, i) => [`index.html (script en ligne n°${i + 1}, ${s.attrs.type === 'module' ? 'module' : 'classique'})`, text(s)]);
// `dir` : dossier lu à la place de assets/js (témoin du sous-dossier).
const JS_DIR = new URL('../assets/js/', import.meta.url);
const siteScripts = (html = readText('index.html'), dir = JS_DIR) => [
    ...readdirSync(dir, { recursive: true })
        .map(f => f.replaceAll('\\', '/')).filter(f => f.endsWith('.js'))
        .map(f => [`assets/js/${f}`, readFileSync(new URL(f, dir), 'utf8')]),
    ...inlineScripts(html)
];
const scriptProblems = scripts => scripts.filter(([, src]) => SETS_TOUCH_ACTION.test(src)).map(([file]) => `${file} pose touch-action`);

test('bande de galaxie : défilement vertical et zoom laissés au navigateur partout où le geste peut partir', () => {
    assert.deepEqual(touchProblems(), []);
});

test('bande de galaxie : aucun script ne pose touch-action', () => {
    assert.deepEqual(scriptProblems(siteScripts()), []);
});

// Témoins : chaque défaut, appliqué à une feuille de la page, doit être signalé.
const phone = rule => css => `${css}\n@media (max-width: 820px) { ${rule} }\n`;
const later = rule => css => `${css}\n${rule}\n`;
const TOUCH_DEFECTS = [
    ['touch-action: none sur la bande dans la @media téléphone', ACCUEIL, phone('.scene-band { touch-action: none; }'), '360px, <div#scene-band>'],
    ['touch-action: none sur la bande posée plus loin', ACCUEIL, later('.scene-band { touch-action: none; }'), '<div#scene-band>'],
    ['touch-action: pan-x sur #scene-band dans base.css', BASE_CSS, later('#scene-band { touch-action: pan-x; }'), '<div#scene-band>'],
    ['touch-action: none sur le canevas', ACCUEIL, later('#scene { touch-action: none; }'), '<canvas#scene>'],
    ['touch-action: pan-y sans zoom sur le canevas', ACCUEIL, later('#scene { touch-action: pan-y; }'), '<canvas#scene>'],
    ['touch-action: none sur les étiquettes', ACCUEIL, later('.node-link { touch-action: none; }'), '<a.node-link>'],
    ['touch-action: none sur le HUD avec JS', ACCUEIL, later('.js .hud { touch-action: none; }'), 'JS, <div#hud-l>'],
    ['touch-action: none sur <main>', BASE_CSS, later('main { touch-action: none; }'), '<main>'],
    ['touch-action: none sur la bande en mouvement réduit', ACCUEIL,
        later('@media (prefers-reduced-motion: reduce) { .scene-band { touch-action: none; } }'), 'mouvement réduit, <div#scene-band>'],
    ['touch-action retiré de la règle de base', ACCUEIL, css => css.replace(/touch-action: pan-y pinch-zoom;/, ''), '<div#scene-band>'],
    // Plages qu'une liste fixe de largeurs ne voit pas : entre deux largeurs
    // du test, au-dessus de la plus grande, au-dessous de la plus petite.
    ['touch-action: none sur la bande entre 900 et 1100 px', ACCUEIL,
        later('@media (min-width: 900px) and (max-width: 1100px) { .scene-band { touch-action: none; } }'), '900px, <div#scene-band>'],
    ['touch-action: none sur la bande en très grand écran', ACCUEIL,
        later('@media (min-width: 1440px) { .scene-band { touch-action: none; } }'), '1440px, <div#scene-band>'],
    ['touch-action: none sur la bande en très petit écran', ACCUEIL,
        later('@media (max-width: 340px) { .scene-band { touch-action: none; } }'), '340px, <div#scene-band>']
];
for (const [name, sheet, defect, expected] of TOUCH_DEFECTS) {
    test(`témoin : ${name} est signalé`, () => {
        const css = defect(readText(sheet));
        assert.notEqual(css, readText(sheet), 'le défaut doit modifier la feuille');
        const found = touchProblems({ [sheet]: css });
        assert.ok(found.some(p => p.includes(expected)), `attendu « ${expected} », signalé : ${JSON.stringify(found)}`);
    });
}

// Un bloc <style> de la page compte comme une feuille, à sa place dans le
// document : après les <link>, il l'emporte ; avant, accueil.css garde le
// dernier mot à spécificité égale (contre-témoin plus bas).
const INDEX = 'index.html';
const styleBefore = (anchor, css) => html => html.replace(anchor, `<style>${css}</style>\n    $&`);
const PAGE_STYLE_DEFECTS = [
    ['bloc <style> dans <head> qui pose touch-action: none sur la bande',
        styleBefore('</head>', '.scene-band { touch-action: none; }'), '<div#scene-band>'],
    ['bloc <style> en fin de page qui pose touch-action: none sur le canevas',
        styleBefore('<script src="assets/js/ui.js">', '#scene { touch-action: none; }'), '<canvas#scene>']
];
for (const [name, defect, expected] of PAGE_STYLE_DEFECTS) {
    test(`témoin : ${name} est signalé`, () => {
        const html = defect(readText(INDEX));
        assert.notEqual(html, readText(INDEX), 'le défaut doit modifier index.html');
        const found = touchProblems({}, html);
        assert.ok(found.some(p => p.includes(expected)), `attendu « ${expected} », signalé : ${JSON.stringify(found)}`);
    });
}

test('contre-témoin : bloc <style> posé avant les feuilles liées, accueil.css l\'emporte, rien de signalé', () => {
    const html = styleBefore('<link rel="stylesheet" href="assets/css/base.css">', '.scene-band { touch-action: none; }')(readText(INDEX));
    assert.notEqual(html, readText(INDEX), 'la retouche doit modifier index.html');
    assert.deepEqual(touchProblems({}, html), []);
});

// Chaque façon de poser touch-action depuis scene.js doit être signalée.
const SCRIPT_DEFECTS = [
    ['style.touchAction', "o.canvas.style.touchAction = 'none';"],
    ['style.setProperty', "o.canvas.style.setProperty('touch-action', 'none');"],
    ['style.cssText', "o.host.style.cssText += ';touch-action: none';"],
    ['attribut style', "o.host.setAttribute('style', 'touch-action:none');"]
];
for (const [name, line] of SCRIPT_DEFECTS) {
    test(`témoin : scene.js qui pose touch-action par ${name} est signalé`, () => {
        const scripts = siteScripts().map(([file, src]) => file === 'assets/js/scene.js'
            ? [file, src.replace(/(if \(o\.drag\) attachDrag)/, `${line}\n    $1`)] : [file, src]);
        assert.notEqual(scripts.find(([f]) => f === 'assets/js/scene.js')[1], readText('assets/js/scene.js'), 'le défaut doit modifier scene.js');
        assert.deepEqual(scriptProblems(scripts), ['assets/js/scene.js pose touch-action']);
    });
}

// Un <script> en ligne de index.html, classique ou module, doit être lu.
const TOUCH_SET = "document.getElementById('scene-band').style.touchAction = 'none';";
const PAGE_SCRIPT_DEFECTS = [
    ['script classique avant ui.js', '<script src="assets/js/ui.js">', `<script>${TOUCH_SET}</script>\n    $&`,
        'index.html (script en ligne n°2, classique) pose touch-action'],
    ['script classique du <head>', "classList.add('js');", `$& ${TOUCH_SET}`,
        'index.html (script en ligne n°1, classique) pose touch-action'],
    ['script module', 'const galaxy = initScene(', `${TOUCH_SET}\n        $&`,
        'index.html (script en ligne n°2, module) pose touch-action']
];
for (const [name, from, to, expected] of PAGE_SCRIPT_DEFECTS) {
    test(`témoin : ${name} de index.html qui pose touch-action est signalé`, () => {
        const html = readText(INDEX).replace(from, to);
        assert.notEqual(html, readText(INDEX), 'le défaut doit modifier index.html');
        assert.deepEqual(scriptProblems(siteScripts(html)), [expected]);
    });
}

test('témoin : script d\'un sous-dossier de assets/js qui pose touch-action est signalé', () => {
    const dir = mkdtempSync(join(tmpdir(), 'scene-test-'));
    try {
        mkdirSync(join(dir, 'galaxie'));
        writeFileSync(join(dir, 'galaxie', 'toucher.js'), TOUCH_SET);
        writeFileSync(join(dir, 'sain.js'), '// rien à signaler');
        assert.deepEqual(scriptProblems(siteScripts(undefined, pathToFileURL(dir + '/'))),
            ['assets/js/galaxie/toucher.js pose touch-action']);
    } finally {
        rmSync(dir, { recursive: true });
    }
});

// Contre-témoins : la même chose écrite autrement, rien de signalé.
const TOUCH_SAME = [
    ['valeur de la bande dans l\'autre ordre', ACCUEIL, css => css.replace(/touch-action: pan-y pinch-zoom;/, 'touch-action: pinch-zoom pan-y;')],
    ['canevas en touch-action: auto', ACCUEIL, later('#scene { touch-action: auto; }')],
    ['étiquettes en touch-action: manipulation', ACCUEIL, later('.node-link { touch-action: manipulation; }')]
];
for (const [name, sheet, change] of TOUCH_SAME) {
    test(`contre-témoin : ${name}, rien de signalé`, () => {
        const css = change(readText(sheet));
        assert.notEqual(css, readText(sheet), 'la retouche doit modifier la feuille');
        assert.deepEqual(touchProblems({ [sheet]: css }), []);
    });
}
