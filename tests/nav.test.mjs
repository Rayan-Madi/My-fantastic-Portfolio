import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadCSS, rulesFor } from './helpers/css.mjs';

const rules = loadCSS('assets/css/base.css');
const M = '(max-width: 720px)';

test('menu replié seulement avec JS, panneau pleine largeur', () => {
    assert.ok(rulesFor(rules, '.js .nav-links', { media: M })
        .some(r => r.decls.display === 'none' && r.decls['justify-self'] === 'stretch'));
    assert.ok(rulesFor(rules, '.js .nav-links.open', { media: M }).some(r => r.decls.display === 'flex'));
    assert.deepEqual(rulesFor(rules, '.nav-links', { media: M }).filter(r => r.decls.display === 'none'), [],
        'sans JS, .nav-links ne doit jamais être masquée');
});

test('hamburger affiché seulement avec JS', () => {
    assert.ok(rulesFor(rules, '.js .hamburger', { media: M }).some(r => r.decls.display === 'block'));
    assert.deepEqual(rulesFor(rules, '.hamburger', { media: M }).filter(r => r.decls.display === 'block'), []);
});

test('liens du menu mobile en 16 px', () => {
    assert.ok(rulesFor(rules, '.nav-links a', { media: M }).some(r => r.decls['font-size'] === '16px'));
});

test('sans JS, les liens passent sous le logo s\'ils ne tiennent pas', () => {
    assert.ok(rulesFor(rules, 'html:not(.js) .navbar', { media: M }).some(r => r.decls['flex-wrap'] === 'wrap'));
});
