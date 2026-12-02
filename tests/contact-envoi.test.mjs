import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { loadPage, all, byTag, hasClass, readText, idsInFile } from './helpers/html.mjs';
import { pageRules, rulesFor } from './helpers/css.mjs';
import { cascaded } from './helpers/cascade.mjs';

// Formulaire factice : contact.js tourne tel quel ; fetch et horloge sont des doublures.
// `pendant` est appelée par fetch, avant sa réponse : l'état du bouton le temps de l'envoi.
function formulaire({ ok = true, pendant = () => {} } = {}) {
    let envoi = null, maintenant = 0;
    const file = [], classes = new Set(['btn', 'submit-btn']), label = { textContent: 'Envoyer' };
    const btn = {
        disabled: false, classes,
        classList: { add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c) },
        querySelector: s => s === 'span' ? label : null
    };
    const status = { textContent: '', className: 'form-status', innerHTML: '' };
    const form = {
        action: 'https://formspree.io/f/test', reset() {},
        addEventListener: (t, f) => { if (t === 'submit') envoi = f; },
        querySelector: s => s === '.submit-btn' ? btn : null
    };
    runInNewContext(readText('assets/js/contact.js'), {
        document: { getElementById: id => ({ 'contact-form': form, 'form-status': status })[id] ?? null },
        fetch: async () => { pendant(); return { ok, status: ok ? 200 : 500 }; },
        FormData: class {},
        setTimeout: (f, ms) => file.push({ f, t: maintenant + ms }),
        clearTimeout: n => { if (file[n - 1]) file[n - 1].f = null; }
    });
    return {
        btn, label, status,
        envoyer: () => envoi({ preventDefault() {} }),
        avancer(ms) { maintenant += ms; for (const m of file) if (m.f && m.t <= maintenant) { const f = m.f; m.f = null; f(); } }
    };
}

test('envoi réussi : coche et « Envoyé » pendant 2,5 s, en plus du message, puis « Envoyer »', async () => {
    const f = formulaire();
    await f.envoyer();
    assert.deepEqual([f.btn.classes.has('ok'), f.label.textContent, f.btn.disabled], [true, 'Envoyé', false]);
    assert.deepEqual([f.status.textContent, f.status.className], ['Message envoyé. Je réponds sous 24 h.', 'form-status ok']);
    f.avancer(2499);
    assert.equal(f.label.textContent, 'Envoyé', 'encore là à 2,499 s');
    f.avancer(1);
    assert.deepEqual([f.btn.classes.has('ok'), f.label.textContent], [false, 'Envoyer']);
});

test('échec : pas d\'état « Envoyé », le bouton revient tout de suite, message d\'erreur', async () => {
    const f = formulaire({ ok: false });
    await f.envoyer();
    assert.deepEqual([f.btn.classes.has('ok'), f.label.textContent, f.status.className], [false, 'Envoyer', 'form-status err']);
});

test('nouvel envoi pendant l\'état « Envoyé » : l\'ancien minuteur ne coupe pas le nouveau', async () => {
    const f = formulaire();
    await f.envoyer();
    f.avancer(1000);
    await f.envoyer();
    f.avancer(1600);
    assert.deepEqual([f.btn.classes.has('ok'), f.label.textContent], [true, 'Envoyé'], '2,6 s après le premier, 1,6 s après le second');
    f.avancer(900);
    assert.equal(f.label.textContent, 'Envoyer');
});

test('pendant l\'envoi : bouton inactif, « Envoi… », sans coche, même relancé depuis l\'état « Envoyé »', async () => {
    const vus = [];
    const f = formulaire({ pendant: () => vus.push([f.btn.classes.has('ok'), f.label.textContent, f.btn.disabled]) });
    await f.envoyer();
    f.avancer(1000);
    await f.envoyer();
    assert.deepEqual(vus, [[false, 'Envoi…', true], [false, 'Envoi…', true]]);
});

test('icônes : i-check dans icons.svg, même famille que la flèche (trait arrondi, sans remplissage)', () => {
    assert.ok(idsInFile('assets/img/icons.svg').has('i-check'));
    const symbole = readText('assets/img/icons.svg').match(/<symbol id="i-check"[^>]*>/)?.[0] ?? '';
    for (const attr of ['fill="none"', 'stroke="currentColor"', 'stroke-linecap="round"']) assert.ok(symbole.includes(attr), attr);
});

test('bouton d\'envoi : flèche au repos, coche à l\'état ok, jamais les deux', () => {
    const doc = loadPage('contact.html'), rules = pageRules(doc);
    const btn = all(doc, n => hasClass(n, 'submit-btn'))[0];
    const icone = c => all(btn, n => hasClass(n, c))[0];
    const vues = () => ['i-go', 'i-ok'].map(c => cascaded(rules, icone(c), 'display', { width: 1440 }) !== 'none');
    assert.deepEqual(byTag(btn, 'use').map(u => u.attrs.href), ['assets/img/icons.svg#i-arrow', 'assets/img/icons.svg#i-check']);
    assert.deepEqual(vues(), [true, false], 'au repos');
    btn.attrs.class += ' ok';
    assert.deepEqual(vues(), [false, true], 'envoyé');
});

test('coche : un grossissement de 200 ms, rien d\'autre, coupé en mouvement réduit', () => {
    const doc = loadPage('contact.html'), rules = pageRules(doc);
    const coche = all(doc, n => hasClass(n, 'i-ok'))[0];
    assert.deepEqual(rulesFor(rules, '.submit-btn.ok .i-ok').map(r => r.decls), [{ animation: 'envoye .2s var(--ease)' }]);
    const images = rules.filter(r => r.at.includes('@keyframes envoye')).map(r => [r.selectors, r.decls]);
    assert.deepEqual(images, [[['from'], { transform: 'scale(.4)' }]], 'une seule image clé : la taille, jusqu\'à l\'état posé');
    const duree = reducedMotion => cascaded(rules, coche, 'animation-duration', { width: 1440, reducedMotion });
    assert.deepEqual([duree(false), duree(true)], [undefined, '.001ms'], 'base.css coupe l\'animation en mouvement réduit');
});
