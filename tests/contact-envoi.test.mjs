import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { loadPage, parseHTML, all, byTag, byId, hasClass, readText, idsInFile } from './helpers/html.mjs';
import { pageRules, rulesFor } from './helpers/css.mjs';
import { cascaded } from './helpers/cascade.mjs';
import { herite } from './helpers/valeurs.mjs';
import { rgb, rgba, composer, contraste } from './helpers/couleurs.mjs';

// Formulaire factice : contact.js tourne tel quel ; fetch et horloge sont des doublures.
// `pendant` est appelée par fetch, avant sa réponse : l'état du bouton le temps de l'envoi.
// `requetes()` compte les appels à fetch, `retenus()` les envois dont la page a gardé la main (preventDefault).
function formulaire({ ok = true, pendant = () => {} } = {}) {
    let envoi = null, maintenant = 0, requetes = 0, retenus = 0;
    const file = [], classes = new Set(['btn', 'submit-btn']), label = {
        textContent: 'Envoyer', style: { minWidth: '' },
        // Largeur du libellé comme dans Edge (Envoyer 54,1 px, Envoi… 50, Envoyé 49,5), sa largeur minimale comprise.
        getBoundingClientRect() { return { width: Math.max({ Envoyer: 54.125, 'Envoi…': 50, 'Envoyé': 49.5 }[this.textContent], parseFloat(this.style.minWidth) || 0) }; }
    }, attrs = {};
    const btn = {
        disabled: false, classes, attrs,
        classList: { add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c) },
        setAttribute: (n, v) => { attrs[n] = String(v); }, removeAttribute: n => { delete attrs[n]; }, getAttribute: n => attrs[n] ?? null,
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
        fetch: async () => { requetes++; pendant(); return { ok, status: ok ? 200 : 500 }; },
        FormData: class {},
        setTimeout: (f, ms) => file.push({ f, t: maintenant + ms }),
        clearTimeout: n => { if (file[n - 1]) file[n - 1].f = null; }
    });
    return {
        btn, label, status, requetes: () => requetes, retenus: () => retenus,
        envoyer: () => envoi({ preventDefault() { retenus++; } }),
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

// Revue finale du lot 4 : l'adresse de repli du message d'échec est un lien, que contact.js écrit dans le message.
// Aucune règle ne lui donnait de couleur : il prenait le bleu du navigateur (rgb(0, 0, 238)), à 1,91:1 sur la carte
// sombre, alors que c'est la seule issue offerte à ce moment-là. Ici, la feuille : le lien reçoit la couleur du message
// (une règle le dit, la cascade seule ne connaît pas le bleu du navigateur) et se reconnaît à son soulignement.
// Mesuré dans Edge par tests/motion-site.test.mjs.
test('échec : l\'adresse de repli prend la couleur du message d\'erreur, à 4,5:1 au moins sur la carte, et reste soulignée', async () => {
    const f = formulaire({ ok: false });
    await f.envoyer();
    assert.match(f.status.innerHTML, /<a href="mailto:[^"]+">[^<]+<\/a>/, 'le message d\'échec porte un lien');
    const html = readText('contact.html'), vide = '<p class="form-status" id="form-status" role="status" aria-live="polite"></p>';
    assert.ok(html.includes(vide), 'ligne de statut de contact.html');
    const doc = parseHTML(html.replace(vide, () => vide.replace('form-status"', `${f.status.className}"`).replace('></p>', `>${f.status.innerHTML}</p>`)));
    const rules = pageRules(doc), statut = byId(doc, 'form-status'), [lien] = byTag(statut, 'a'), carte = all(doc, n => hasClass(n, 'contact-form-card'))[0];
    for (const width of [375, 1440]) {
        assert.equal(cascaded(rules, lien, 'color', { width }), 'inherit', `${width} px : couleur du lien`);
        assert.equal(cascaded(rules, lien, 'text-decoration', { width }), 'underline', `${width} px : lien souligné`);
        const encre = herite(rules, lien, 'color', width);
        assert.deepEqual([encre.el, encre.v], [statut, '#ff8b7a'], `${width} px : couleur reçue du message d'erreur`);
        // Carte en verre sur le fond de la page : sa couleur posée sur --bg.
        const fond = composer(rgba(cascaded(rules, carte, 'background', { width })), rgb('#14171c'));
        assert.ok(contraste(rgb(encre.v), fond) >= 4.5, `${width} px : ${contraste(rgb(encre.v), fond).toFixed(2)}:1`);
    }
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

// Un bouton désactivé (disabled) perd le focus dans Edge, qui ne le lui rend pas : après un clic ou Entrée sur le
// bouton, le focus était sur <body> pendant « Envoi… », pendant « Envoyé » et après (revue de la tâche 11). Le bouton
// est donc dit inactif (aria-disabled) sans être désactivé, et c'est le script qui refuse un second envoi.
test('pendant l\'envoi : bouton dit inactif (aria-disabled) sans être désactivé, « Envoi… », sans coche, même relancé depuis l\'état « Envoyé »', async () => {
    const vus = [];
    const f = formulaire({ pendant: () => vus.push([f.btn.classes.has('ok'), f.label.textContent, f.btn.attrs['aria-disabled'], f.btn.disabled]) });
    await f.envoyer();
    f.avancer(1000);
    await f.envoyer();
    assert.deepEqual(vus, [[false, 'Envoi…', 'true', false], [false, 'Envoi…', 'true', false]]);
});

for (const ok of [true, false]) {
    test(`après ${ok ? 'un envoi réussi' : 'un échec'} : le bouton n'est plus dit inactif, et un nouvel envoi part`, async () => {
        const f = formulaire({ ok });
        await f.envoyer();
        assert.deepEqual([f.btn.attrs, f.btn.disabled], [{}, false]);
        await f.envoyer();
        assert.equal(f.requetes(), 2);
    });
}

test('un seul envoi à la fois : un second envoi lancé pendant le premier ne part pas, et la page garde la main', async () => {
    const f = formulaire({ pendant: () => { if (f.requetes() === 1) f.envoyer(); } });
    await f.envoyer();
    assert.deepEqual([f.requetes(), f.retenus()], [1, 2], 'une requête ; preventDefault aux deux envois (sinon le navigateur quitterait la page pour Formspree)');
    assert.deepEqual([f.btn.classes.has('ok'), f.label.textContent, f.btn.attrs], [true, 'Envoyé', {}], 'le premier envoi finit comme d\'habitude');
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

// Base motion design, section 0 : zones de clic de 44 × 44 px au moins, « plus grandes que l'élément visible si
// besoin ». Le bouton fait 38,5 px de haut (taille des .btn du site, gardée) : un ::after sans contenu l'étend de 4 px
// au-dessus et au-dessous de sa boîte intérieure. Mesuré dans Edge par tests/motion-site.test.mjs ; ici la feuille.
test('bouton d\'envoi : zone de clic de 44 px de haut au moins, sans changer sa taille visible', () => {
    const doc = loadPage('contact.html'), rules = pageRules(doc);
    const btn = all(doc, n => hasClass(n, 'submit-btn'))[0];
    const lu = p => cascaded(rules, btn, p, { width: 375 });
    assert.deepEqual(rulesFor(rules, '.submit-btn::after').map(r => r.decls), [{ content: '""', position: 'absolute', inset: '-4px 0' }]);
    assert.equal(lu('position'), 'relative', 'le ::after se place par rapport au bouton');
    assert.deepEqual([lu('min-height'), lu('height')], [undefined, undefined], 'taille visible inchangée');
    const [, corps, interligne] = /^600 ([\d.]+)px\/([\d.]+) /.exec(lu('font')), [haut] = lu('padding').split(' ');
    const interieur = corps * interligne + 2 * parseFloat(haut);   // boîte intérieure, sans la bordure : 36,5 px
    assert.ok(interieur + 2 * 4 >= 44, `zone de ${interieur + 8} px`);
});

// Revue finale du lot 4 (C4) : le bouton changeait de largeur avec son libellé, son bord droit bougeait à l'envoi, à
// « Envoyé » et au retour. Le libellé garde la largeur qu'il avait au repos tant qu'il n'est pas revenu à « Envoyer » ;
// au repos, rien n'est posé (taille visible inchangée). Mesuré dans Edge par tests/motion-site.test.mjs.
test('libellé du bouton : largeur de repos gardée pendant « Envoi… » et « Envoyé », rien de posé au repos ; de même après un échec', async () => {
    let pendant = null;
    const f = formulaire({ pendant: () => { pendant = [f.label.textContent, f.label.style.minWidth]; } });
    assert.equal(f.label.style.minWidth, '', 'repos');
    await f.envoyer();
    assert.deepEqual(pendant, ['Envoi…', '54.125px']);
    assert.deepEqual([f.label.textContent, f.label.style.minWidth], ['Envoyé', '54.125px']);
    await f.envoyer();
    assert.equal(f.label.style.minWidth, '54.125px', 'second envoi pendant « Envoyé » : même largeur');
    f.avancer(2500);
    assert.deepEqual([f.label.textContent, f.label.style.minWidth], ['Envoyer', '']);
    const e = formulaire({ ok: false });
    await e.envoyer();
    assert.deepEqual([e.label.textContent, e.label.style.minWidth], ['Envoyer', ''], 'échec : retour immédiat au repos');
});
