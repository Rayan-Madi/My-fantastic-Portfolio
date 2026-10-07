import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { attachDrag } from '../assets/js/drag.js';

function setup(attach = attachDrag) {
    const target = new EventTarget(), win = new EventTarget(), deltas = [];
    const drag = attach(target, win, dx => deltas.push(dx));
    const fire = (where, type, clientX = 0, isPrimary = true) =>
        where.dispatchEvent(Object.assign(new Event(type), { clientX, isPrimary }));
    return { target, win, deltas, drag, fire };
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

test('glissé horizontal du pointeur principal : écarts transmis', () => primaryDrag(attachDrag));

test('pointercancel (défilement repris par le navigateur) arrête le glissé', () => {
    const { target, win, deltas, drag, fire } = setup();
    fire(target, 'pointerdown', 100);
    fire(win, 'pointercancel', 100);
    fire(win, 'pointermove', 400);
    assert.deepEqual(deltas, []);
    assert.equal(drag.dragging, false);
});

test('pointerup arrête le glissé', () => {
    const { target, win, deltas, fire } = setup();
    fire(target, 'pointerdown', 100);
    fire(win, 'pointerup', 100);
    fire(win, 'pointermove', 150);
    assert.deepEqual(deltas, []);
});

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
const fireOn = (where, type, clientX, isPrimary = true) =>
    where.dispatchEvent(Object.assign(new Event(type), { clientX, isPrimary }));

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
    const unguarded = await brokenDrag(/if \(!e\.isPrimary\) return;\s*dragging = true;/, 'dragging = true;');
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
