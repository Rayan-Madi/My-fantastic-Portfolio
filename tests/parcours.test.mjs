import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, byId, byTag, text, norm } from './helpers/html.mjs';

// Spec 5.6 : la section Parcours de l'accueil porte id="parcours", cible de
// la pastille de la barre, de la ligne d'état du héros et de Dédale (lot 4).
test('Parcours : la section porte id="parcours", titre « Parcours »', () => {
    const section = byId(loadPage('index.html'), 'parcours');
    assert.equal(section?.tag, 'section', 'aucune <section id="parcours">');
    assert.equal(norm(text(byTag(section, 'h2')[0])), 'Parcours');
});
