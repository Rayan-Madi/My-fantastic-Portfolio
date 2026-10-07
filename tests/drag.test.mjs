import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { attachDrag } from '../assets/js/drag.js';

function setup() {
    const target = new EventTarget(), win = new EventTarget(), deltas = [];
    const drag = attachDrag(target, win, dx => deltas.push(dx));
    const fire = (where, type, clientX = 0, isPrimary = true) =>
        where.dispatchEvent(Object.assign(new Event(type), { clientX, isPrimary }));
    return { target, win, deltas, drag, fire };
}

test('glissé horizontal du pointeur principal : écarts transmis', () => {
    const { target, win, deltas, fire } = setup();
    fire(target, 'pointerdown', 100);
    fire(win, 'pointermove', 130);
    fire(win, 'pointermove', 110);
    assert.deepEqual(deltas, [30, -20]);
});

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

test('pointeurs non principaux ignorés (second doigt)', () => {
    const { target, win, deltas, fire } = setup();
    fire(target, 'pointerdown', 100, false);
    fire(win, 'pointermove', 150, false);
    assert.deepEqual(deltas, []);
    fire(target, 'pointerdown', 100);
    fire(win, 'pointermove', 300, false);
    fire(win, 'pointercancel', 300, false);
    fire(win, 'pointermove', 120);
    assert.deepEqual(deltas, [20]);
});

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

// Témoin : drag.js sans le filtre isPrimary de pointerdown, chargé tel
// quel ; les deux scénarios doivent alors donner autre chose.
test('témoin : pointerdown sans filtre isPrimary est signalé par les deux scénarios', async () => {
    const src = readFileSync(new URL('../assets/js/drag.js', import.meta.url), 'utf8');
    const broken = src.replace(/if \(!e\.isPrimary\) return;\s*dragging = true;/, 'dragging = true;');
    assert.notEqual(broken, src, 'le défaut doit modifier drag.js');
    const { attachDrag: unguarded } = await import(`data:text/javascript,${encodeURIComponent(broken)}`);
    assert.notDeepEqual(secondFingerMidDrag(unguarded), [10, 10], 'saut de caméra non signalé');
    assert.notDeepEqual(secondFingerAlone(unguarded), { dragging: false, deltas: [] }, 'glissé du second doigt non signalé');
});
