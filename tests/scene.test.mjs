import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { loadPage, byTag, byId, descendants, text, readText } from './helpers/html.mjs';
import { loadCSS, rulesFor, pageRules } from './helpers/css.mjs';
import { cascaded } from './helpers/cascade.mjs';

const moduleScript = page => byTag(loadPage(page), 'script').filter(s => s.attrs.type === 'module').map(text).join('\n');

test('accueil : glisser activé', () => {
    assert.match(moduleScript('index.html'), /drag:\s*true/);
});

test('Projets et Contact : scène décorative, sans glisser', () => {
    for (const page of ['mesprojets.html', 'contact.html']) assert.doesNotMatch(moduleScript(page), /drag:/, page);
});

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

function rotationProblems(js) {
    const out = [];
    if (!liveLine(js, /^[ \t]*if \(o\.drag\) attachDrag\(o\.host, window, dx => \{ drag \+= dx \* \.006; \}\);/m)) {
        out.push('écart du glisser non ajouté à drag');
    }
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

function touchProblems(replace = {}) {
    const out = [];
    for (const js of [false, true]) {
        const doc = loadPage('index.html');
        byTag(doc, 'html')[0].attrs.class = js ? 'js' : '';
        const band = byId(doc, 'scene-band'), labels = byId(doc, 'labels');
        if (!band || !labels) return ['index.html : #scene-band et #labels attendus'];
        // Étiquette telle que scene.js la crée dans #labels
        if (js) labels.children.push({ tag: 'a', attrs: { class: 'node-link', href: 'mesprojets.html' }, children: [], parent: labels });
        const rules = pageRules(doc, replace);
        const above = [];
        for (let n = band.parent; n && n.tag !== '#root'; n = n.parent) above.push(n);
        for (const width of TOUCH_WIDTHS) {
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
// en commentaire : un faux rouge se voit, un faux vert non.
const SETS_TOUCH_ACTION = /touchAction|touch-action/;
const siteScripts = () => [
    ...readdirSync(new URL('../assets/js/', import.meta.url)).filter(f => f.endsWith('.js'))
        .map(f => [`assets/js/${f}`, readText(`assets/js/${f}`)]),
    ['index.html (module)', moduleScript('index.html')]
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
    ['touch-action retiré de la règle de base', ACCUEIL, css => css.replace(/touch-action: pan-y pinch-zoom;/, ''), '<div#scene-band>']
];
for (const [name, sheet, defect, expected] of TOUCH_DEFECTS) {
    test(`témoin : ${name} est signalé`, () => {
        const css = defect(readText(sheet));
        assert.notEqual(css, readText(sheet), 'le défaut doit modifier la feuille');
        const found = touchProblems({ [sheet]: css });
        assert.ok(found.some(p => p.includes(expected)), `attendu « ${expected} », signalé : ${JSON.stringify(found)}`);
    });
}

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
