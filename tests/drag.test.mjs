import { test } from 'node:test';
import assert from 'node:assert/strict';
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
