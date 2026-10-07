import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, byId, byClass, readText } from './helpers/html.mjs';
import { loadCSS, rulesFor } from './helpers/css.mjs';

test('lightbox = <dialog> nommé par son titre, sans ARIA superflu', () => {
    const dialog = byId(loadPage('mesprojets.html'), 'video-lightbox');
    assert.equal(dialog?.tag, 'dialog');
    assert.equal(dialog.attrs['aria-labelledby'], 'video-lightbox-title');
    for (const attr of ['role', 'aria-modal', 'aria-hidden']) assert.equal(dialog.attrs[attr], undefined, attr);
    assert.ok(byClass(dialog, 'video-lightbox-backdrop').some(n => 'data-close' in n.attrs), 'fond cliquable');
    assert.ok(byId(dialog, 'video-lightbox-title'));
});

test('video-lightbox.js : showModal, nettoyage à close, Échap laissé au navigateur', () => {
    const js = readText('assets/js/video-lightbox.js');
    assert.match(js, /\.showModal\(\)/);
    assert.match(js, /addEventListener\('close'/);
    assert.doesNotMatch(js, /keydown|Escape/);
    assert.doesNotMatch(js, /classList\.(add|remove)\('open'\)/);
});

test('projets.css : dialog neutralisé, ouvert en flex, fond du top layer transparent', () => {
    const rules = loadCSS('assets/css/projets.css');
    const base = rulesFor(rules, '.video-lightbox', { media: null });
    assert.ok(base.some(r => r.decls['max-width'] === 'none' && r.decls.margin === '0' && r.decls.border === '0'));
    assert.deepEqual(base.filter(r => r.decls.display === 'none'), []);
    assert.ok(rulesFor(rules, '.video-lightbox[open]').some(r => r.decls.display === 'flex'));
    assert.ok(rulesFor(rules, '.video-lightbox::backdrop').some(r => r.decls.background === 'transparent'));
});
