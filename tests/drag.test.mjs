import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { attachDrag } from '../assets/js/drag.js';

/* Évènements tels que le navigateur les envoie pour le bouton gauche de
   la souris, le doigt ou le stylet : button à 0 à l'appui et au relâché,
   buttons à 1 tant que le contact dure, à 0 au relâché et à l'annulation.
   Un pointermove sans précision est donc un mouvement bouton enfoncé :
   les tests de pointerup et de pointercancel prouvent leur écouteur, pas
   la règle « plus aucun bouton » (témoins en fin de fichier). `keys`
   remplace ces valeurs : clic droit, survol sans bouton. */
const PRESSED = {
    pointerdown: { button: 0, buttons: 1 },
    pointermove: { button: -1, buttons: 1 },
    pointerup: { button: 0, buttons: 0 },
    pointercancel: { button: -1, buttons: 0 }
};
const fireOn = (where, type, clientX = 0, isPrimary = true, keys = {}) =>
    where.dispatchEvent(Object.assign(new Event(type), { clientX, isPrimary, ...PRESSED[type], ...keys }));

function setup(attach = attachDrag) {
    const target = new EventTarget(), win = new EventTarget(), deltas = [];
    const drag = attach(target, win, dx => deltas.push(dx));
    return { target, win, deltas, drag, fire: fireOn };
}

// Les tests 1 et 4 lisent aussi dragging pendant le glissé. Écrits en
// fonctions de attach : le témoin « dragging figé », en fin de fichier,
// les rejoue sur un drag.js défectueux.
const DRAGGING_AFTER_DOWN = 'dragging vrai après le pointerdown principal';
const DRAGGING_AFTER_CANCEL = 'dragging toujours vrai après l\'annulation du second doigt';

function primaryDrag(attach) {
    const { target, win, deltas, drag, fire } = setup(attach);
    fire(target, 'pointerdown', 100);
    assert.equal(drag.dragging, true, DRAGGING_AFTER_DOWN);
    fire(win, 'pointermove', 130);
    fire(win, 'pointermove', 110);
    assert.deepEqual(deltas, [30, -20]);
}

function nonPrimaryIgnored(attach) {
    const { target, win, deltas, drag, fire } = setup(attach);
    fire(target, 'pointerdown', 100, false);
    fire(win, 'pointermove', 150, false);
    assert.deepEqual(deltas, []);
    fire(target, 'pointerdown', 100);
    fire(win, 'pointermove', 300, false);
    fire(win, 'pointercancel', 300, false);
    assert.equal(drag.dragging, true, DRAGGING_AFTER_CANCEL);
    fire(win, 'pointermove', 120);
    assert.deepEqual(deltas, [20]);
}

// Tests 2 et 3 en fonctions de attach : les témoins de fin de fichier les
// rejouent sur un drag.js privé de son écouteur.
function cancelStops(attach) {
    const { target, win, deltas, drag, fire } = setup(attach);
    fire(target, 'pointerdown', 100);
    fire(win, 'pointercancel', 100);
    fire(win, 'pointermove', 400);
    assert.deepEqual(deltas, []);
    assert.equal(drag.dragging, false);
}

function upStops(attach) {
    const { target, win, deltas, fire } = setup(attach);
    fire(target, 'pointerdown', 100);
    fire(win, 'pointerup', 100);
    fire(win, 'pointermove', 150);
    assert.deepEqual(deltas, []);
}

test('glissé horizontal du pointeur principal : écarts transmis', () => primaryDrag(attachDrag));

test('pointercancel (défilement repris par le navigateur) arrête le glissé', () => cancelStops(attachDrag));

test('pointerup arrête le glissé', () => upStops(attachDrag));

test('pointeurs non principaux ignorés (second doigt)', () => nonPrimaryIgnored(attachDrag));

test('pas de glissé sans pointerdown sur la cible', () => {
    const { win, deltas, fire } = setup();
    fire(win, 'pointerdown', 100);
    fire(win, 'pointermove', 150);
    assert.deepEqual(deltas, []);
});

/* ─── Second doigt posé sur la galaxie ─────────────────────
   Le test précédent sur les pointeurs non principaux ne fait bouger que
   ces pointeurs : le filtre de pointermove les écarte, celui de
   pointerdown n'y est jamais mis à l'épreuve. Ici le doigt principal
   bouge après la pose du second. */
// Glissé en cours, second doigt posé loin à gauche, le premier continue.
function secondFingerMidDrag(attach) {
    const target = new EventTarget(), win = new EventTarget(), deltas = [];
    attach(target, win, dx => deltas.push(dx));
    fireOn(target, 'pointerdown', 100);
    fireOn(win, 'pointermove', 110);
    fireOn(target, 'pointerdown', -270, false);
    fireOn(win, 'pointermove', 120);
    return deltas;
}

// Premier doigt hors de la galaxie, second doigt posé dessus, le premier bouge.
function secondFingerAlone(attach) {
    const target = new EventTarget(), win = new EventTarget(), deltas = [];
    const drag = attach(target, win, dx => deltas.push(dx));
    fireOn(target, 'pointerdown', 100, false);
    const dragging = drag.dragging;
    fireOn(win, 'pointermove', 150);
    return { dragging, deltas };
}

test('second doigt posé pendant le glissé : la caméra ne saute pas', () => {
    assert.deepEqual(secondFingerMidDrag(attachDrag), [10, 10]);
});

test('second doigt posé seul sur la galaxie : aucun glissé', () => {
    assert.deepEqual(secondFingerAlone(attachDrag), { dragging: false, deltas: [] });
});

/* ─── Boutons de la souris : seul le principal fait tourner ──
   Un clic droit ouvre le menu contextuel (dès l'appui sur macOS et
   Linux), qui garde le pointerup ; le clic du milieu lance le défilement
   automatique de Windows. Sans filtre, dragging restait vrai et la
   galaxie suivait le simple survol. Le bouton reste tenu pendant le
   mouvement (buttons non nul) : seul le filtre de pointerdown est mis à
   l'épreuve, pas la règle « plus aucun bouton » plus bas. */
const OTHER_BUTTONS = [['droit', 2, 2], ['du milieu', 1, 4]];

function otherButton(attach, button, buttons) {
    const { target, win, deltas, drag, fire } = setup(attach);
    fire(target, 'pointerdown', 100, true, { button, buttons });
    const dragging = drag.dragging;
    fire(win, 'pointermove', 160, true, { buttons });
    return { dragging, deltas };
}

for (const [name, button, buttons] of OTHER_BUTTONS) {
    test(`bouton ${name} de la souris : aucun glissé`, () => {
        assert.deepEqual(otherButton(attachDrag, button, buttons), { dragging: false, deltas: [] });
    });
}

/* ─── pointerup perdu ──────────────────────────────────────
   Un pointermove sans aucun bouton enfoncé (buttons à 0) prouve que le
   pointerup n'est pas arrivé (menu contextuel, bouton relâché ailleurs) :
   le glissé s'arrête là et ce mouvement ne tourne rien. Ensuite, un
   glissé parti ailleurs dans la page (sélection de texte) ne tourne rien
   non plus, et le geste suivant sur la galaxie repart de son propre
   appui : la caméra ne saute pas. */
function missedPointerup(attach) {
    const { target, win, deltas, drag, fire } = setup(attach);
    fire(target, 'pointerdown', 100);
    fire(win, 'pointermove', 130);
    fire(win, 'pointermove', 400, true, { buttons: 0 });
    const dragging = drag.dragging;
    fire(win, 'pointerdown', 450);
    fire(win, 'pointermove', 500);
    fire(win, 'pointerup', 500);
    fire(target, 'pointerdown', 600);
    fire(win, 'pointermove', 610);
    return { dragging, deltas };
}

test('pointerup perdu : le premier mouvement sans bouton arrête le glissé et ne tourne rien', () => {
    assert.deepEqual(missedPointerup(attachDrag), { dragging: false, deltas: [30, 10] });
});

/* ─── Gestes successifs ────────────────────────────────────
   Les tests de pointercancel et de pointerup ne voient que le premier
   geste d'une instance neuve : un écouteur qui ne sert qu'une fois
   ({ once: true }, ou stop qui se retire lui-même) les passait. Ici deux
   gestes complets sur la galaxie, puis un doigt posé ailleurs dans la page
   qui bouge : le glissé est fini et rien ne tourne (le saut de caméra que
   l'écoute de pointercancel évite, spec 3.6). Le mouvement garde buttons à
   1 : seul l'écouteur est mis à l'épreuve, pas la règle des boutons. */
const STOPS = ['pointercancel', 'pointerup'];

function successiveGestures(attach, stopType) {
    const { target, win, deltas, drag, fire } = setup(attach);
    for (const x of [100, 200]) {
        fire(target, 'pointerdown', x);
        fire(win, stopType, x);
    }
    const dragging = drag.dragging;
    fire(win, 'pointerdown', 300);
    fire(win, 'pointermove', 350);
    return { dragging, deltas };
}

for (const type of STOPS) {
    test(`${type} arrête aussi le glissé des gestes suivants`, () => {
        assert.deepEqual(successiveGestures(attachDrag, type), { dragging: false, deltas: [] });
    });
}

// drag.js avec un défaut, chargé tel quel par URL data:.
async function brokenDrag(from, to) {
    const src = readFileSync(new URL('../assets/js/drag.js', import.meta.url), 'utf8');
    const broken = src.replace(from, to);
    assert.notEqual(broken, src, 'le défaut doit modifier drag.js');
    return (await import(`data:text/javascript,${encodeURIComponent(broken)}`)).attachDrag;
}

// Témoin : drag.js sans le filtre isPrimary de pointerdown ; les deux
// scénarios doivent alors donner autre chose.
test('témoin : pointerdown sans filtre isPrimary est signalé par les deux scénarios', async () => {
    const unguarded = await brokenDrag(/if \(!e\.isPrimary \|\| e\.button !== 0\) return;/, 'if (e.button !== 0) return;');
    assert.notDeepEqual(secondFingerMidDrag(unguarded), [10, 10], 'saut de caméra non signalé');
    assert.notDeepEqual(secondFingerAlone(unguarded), { dragging: false, deltas: [] }, 'glissé du second doigt non signalé');
});

/* ─── dragging lu en direct ────────────────────────────────
   L'interface promet { readonly dragging } qui suit le glissé. scene.js
   ne le lit pas aujourd'hui ; une copie prise à la création
   ({ dragging }, toujours faux) passait tous les tests, qui n'attendaient
   que faux. Témoin : les tests 1 et 4, rejoués sur cette copie, doivent
   tomber sur leur lecture de dragging, et pas ailleurs. */
// Node ajoute l'écart (« false !== true ») après le message donné.
const failsWith = message => err => err instanceof assert.AssertionError && err.message.startsWith(message);

test('témoin : dragging figé à la création est signalé par les tests 1 et 4', async () => {
    const frozen = await brokenDrag(/return \{ get dragging\(\) \{ return dragging; \} \};/, 'return { dragging };');
    assert.throws(() => primaryDrag(frozen), failsWith(DRAGGING_AFTER_DOWN));
    assert.throws(() => nonPrimaryIgnored(frozen), failsWith(DRAGGING_AFTER_CANCEL));
});

/* ─── Boutons et pointerup perdu : témoins ─────────────────
   Chaque garde de drag.js retirée doit faire tomber le test qui la
   concerne. Ceux de pointerup et de pointercancel aussi : la règle
   « plus aucun bouton » ne doit pas les rendre verts à leur place. */
test('témoin : pointerdown sans filtre de bouton est signalé par les tests des boutons droit et du milieu', async () => {
    const anyButton = await brokenDrag(/if \(!e\.isPrimary \|\| e\.button !== 0\) return;/, 'if (!e.isPrimary) return;');
    for (const [name, button, buttons] of OTHER_BUTTONS) {
        assert.notDeepEqual(otherButton(anyButton, button, buttons), { dragging: false, deltas: [] }, `bouton ${name} non signalé`);
    }
});

const MISSED_UP = { dragging: false, deltas: [30, 10] };
const BUTTONS_RULE = /\n[ \t]*if \(e\.buttons === 0\) \{ dragging = false; return; \}/;

test('témoin : mouvement sans bouton non contrôlé est signalé par le test du pointerup perdu', async () => {
    assert.notDeepEqual(missedPointerup(await brokenDrag(BUTTONS_RULE, '')), MISSED_UP);
});

test('témoin : mouvement sans bouton écarté sans arrêter le glissé est signalé par le test du pointerup perdu', async () => {
    const kept = await brokenDrag(/\{ dragging = false; return; \}/, 'return;');
    assert.notDeepEqual(missedPointerup(kept), MISSED_UP);
});

test('témoin : sans écouteur pointerup, le test du pointerup tombe malgré la règle des boutons', async () => {
    const noUp = await brokenDrag(/win\.addEventListener\('pointerup', stop\);/, '');
    assert.throws(() => upStops(noUp), assert.AssertionError);
});

test('témoin : sans écouteur pointercancel, le test du pointercancel tombe malgré la règle des boutons', async () => {
    const noCancel = await brokenDrag(/win\.addEventListener\('pointercancel', stop\);/, '');
    assert.throws(() => cancelStops(noCancel), assert.AssertionError);
});

/* ─── Gestes successifs : témoins ──────────────────────────
   Un arrêt qui ne sert qu'au premier geste doit faire tomber le test des
   gestes suivants, pour l'écouteur concerné. */
const ONCE_DEFECTS = STOPS.map(type => [`{ once: true } sur l'écouteur ${type}`, [type],
    `win.addEventListener('${type}', stop);`, `win.addEventListener('${type}', stop, { once: true });`]);
ONCE_DEFECTS.push(['stop qui retire son propre écouteur', STOPS,
    'const stop = e => { if (e.isPrimary) dragging = false; };',
    'const stop = e => { if (e.isPrimary) dragging = false; win.removeEventListener(e.type, stop); };']);

for (const [name, types, from, to] of ONCE_DEFECTS) {
    test(`témoin : ${name} est signalé par le test des gestes suivants`, async () => {
        const once = await brokenDrag(from, to);
        for (const type of types) {
            assert.notDeepEqual(successiveGestures(once, type), { dragging: false, deltas: [] }, `${type} non signalé`);
        }
    });
}
