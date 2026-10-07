import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAGES, parseHTML, loadPage, all, byId, byTag, text, norm, readText } from './helpers/html.mjs';

const form = byId(loadPage('contact.html'), 'contact-form');
const named = name => all(form, n => ['input', 'textarea', 'select'].includes(n.tag) && n.attrs.name === name);

test('le message part dans un champ "message" étiqueté', () => {
    const [field] = named('message');
    assert.equal(field?.tag, 'textarea');
    assert.equal(field.attrs.id, 'message');
    assert.ok(byTag(form, 'label').some(l => l.attrs.for === 'message'));
});

test('objet fixe dans un champ caché "subject"', () => {
    const fields = named('subject');
    assert.equal(fields.length, 1);
    assert.equal(fields[0].tag, 'input');
    assert.equal(fields[0].attrs.type, 'hidden');
    assert.equal(fields[0].attrs.value, 'Nouveau message depuis le portfolio');
});

test('champ piège _gotcha invisible et hors tabulation', () => {
    const [field] = named('_gotcha');
    assert.equal(field?.attrs.type, 'text');
    assert.equal(field.attrs.tabindex, '-1');
    assert.equal(field.attrs.autocomplete, 'off');
    assert.match(field.attrs.style ?? '', /display:\s*none/);
});

test('message d\'erreur au vouvoiement', () => {
    const js = readText('assets/js/contact.js');
    assert.match(js, /Écrivez-moi directement à/);
    assert.doesNotMatch(js, /Écris-moi/);
});

// 3.4 : le texte affiché d'un lien LinkedIn est son adresse sans schéma, www. ni barre finale
const linkedinMismatch = doc => byTag(doc, 'a')
    .filter(a => /linkedin\.com/.test(a.attrs.href ?? '') && /linkedin\.com/.test(text(a)))
    .filter(a => norm(text(a)) !== a.attrs.href.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, ''));

test('témoin : texte LinkedIn tronqué détecté', () => {
    const doc = parseHTML('<a href="https://www.linkedin.com/in/rayan-madi-/">linkedin.com/in/rayan-madi</a>');
    assert.equal(linkedinMismatch(doc).length, 1);
});

for (const page of PAGES) {
    test(`${page} : texte LinkedIn identique au lien`, () => {
        assert.deepEqual(linkedinMismatch(loadPage(page)).map(a => norm(text(a))), []);
    });
}
