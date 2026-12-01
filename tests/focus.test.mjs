import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAGES, loadPage, all, byTag, hasClass, text, norm, readText } from './helpers/html.mjs';
import { pageRules } from './helpers/css.mjs';
import { cascaded } from './helpers/cascade.mjs';
import { resoudre } from './helpers/valeurs.mjs';
import { fondsDesHalos } from './helpers/fond.mjs';
import { rgb, rgba, composer, contraste } from './helpers/couleurs.mjs';

/* Revue finale du lot 3 : focus clavier invisible sur trois éléments du
   premier écran. Leurs règles retiraient le contour (outline: none) pour ne
   laisser qu'un changement discret : aucun sur le lien de la page courante
   (« Accueil », déjà rose et souligné), une bordure à 1,31:1 de l'ancienne
   sur la pastille de la barre, 2 px de levée et une ombre sur le bouton
   plein (mesuré dans Edge, Tab depuis le chargement).

   Ici, chaque lien de la barre (logo, menu, pastille) et chaque bouton .btn
   des trois pages : le contour qu'il reçoit au focus clavier, lu dans la
   cascade où :focus-visible est tenu pour vrai (remplacé par une
   pseudo-classe toujours vraie de même spécificité). Il doit être plein, de
   2 px au moins, et sa couleur à 3:1 au moins (non-texte) sur ce qui
   l'entoure : le fond de la barre posé sur chaque halo pour la barre, chaque
   halo du fond d'ambiance, --bg et --surface pour les boutons. */
const LARGEURS = [375, 1440];
const TOUJOURS = ':not(.jamais-cette-classe)';
const auFocus = rules => rules.map(r => ({ ...r, selectors: r.selectors.map(s => s.replaceAll(':focus-visible', TOUJOURS)) }));
const nom = n => `<${n.tag}${n.attrs.class ? '.' + n.attrs.class.trim().split(/\s+/).join('.') : ''}> « ${norm(text(n))} »`;

export function focusInvisibles(page, doc = loadPage(page), rules = pageRules(doc)) {
    const [html] = byTag(doc, 'html'), [header] = byTag(doc, 'header'), focus = auFocus(rules), halos = fondsDesHalos(rules);
    const cibles = all(doc, n => (n.tag === 'a' && all(header, x => x === n).length > 0) || ((n.tag === 'a' || n.tag === 'button') && hasClass(n, 'btn')));
    const out = [];
    for (const el of cibles) {
        const dansLaBarre = all(header, x => x === el).length > 0;
        for (const width of LARGEURS) {
            const jeton = v => resoudre(rules, html, v, width);
            const contour = cascaded(focus, el, 'outline', { width });
            const m = /^(\d*\.?\d+)px solid (.+)$/.exec(contour ?? '');
            if (!m || Number(m[1]) < 2) { out.push(`${width} px, ${nom(el)} : contour au focus « ${contour ?? 'aucun'} »`); continue; }
            const trait = rgb(jeton(m[2]));
            if (!trait) { out.push(`${width} px, ${nom(el)} : couleur du contour non gérée (${m[2]})`); continue; }
            const barre = rgba(jeton(cascaded(rules, header, 'background', { width }) ?? ''));
            if (dansLaBarre && !barre) { out.push(`${width} px, ${nom(el)} : fond de la barre non géré`); continue; }
            const fonds = dansLaBarre ? halos.map(h => composer(barre, h)) : [...halos, rgb(jeton('var(--bg)')), rgb(jeton('var(--surface)'))];
            const r = Math.min(...fonds.map(f => contraste(trait, f)));
            if (!(r >= 3)) out.push(`${width} px, ${nom(el)} : contour à ${r.toFixed(2)}:1 sur son entourage`);
        }
    }
    return { lus: cibles.length, ecarts: out };
}

// Liens de la barre (logo, trois liens, pastille) et boutons .btn de chaque page.
const ATTENDUS = { 'index.html': 7, 'mesprojets.html': 5, 'contact.html': 7 };

for (const page of PAGES) {
    test(`${page} : liens de la barre et boutons, contour plein de 2 px au moins au focus clavier, à 3:1 sur leur entourage`, () => {
        assert.deepEqual(focusInvisibles(page), { lus: ATTENDUS[page], ecarts: [] });
    });
}

const BASE = 'assets/css/base.css';
const avecBase = (page, ajout) => {
    const doc = loadPage(page);
    return focusInvisibles(page, doc, pageRules(doc, { [BASE]: `${readText(BASE)}\n${ajout}\n` })).ecarts;
};

test('témoin : contour retiré au focus sur le lien courant, la pastille ou le bouton plein (règles d\'avant la revue), signalé', () => {
    assert.deepEqual(avecBase('index.html', '.nav-links a:focus-visible { outline: none; }'),
        ['<a.active> « Accueil »', '<a> « Projets »', '<a> « Contact »'].flatMap(a => LARGEURS.map(w => `${w} px, ${a} : contour au focus « none »`)));
    assert.deepEqual(avecBase('mesprojets.html', '.nav-status:hover, .nav-status:focus-visible { outline: none; }'),
        LARGEURS.map(w => `${w} px, <a.nav-status> « En alternance · Maestro Media » : contour au focus « none »`));
    assert.deepEqual(avecBase('contact.html', '.btn:hover, .btn:focus-visible { outline: none; }'),
        ['<button.btn.submit-btn> « Envoyer »', '<a.btn.btn-ghost> « Télécharger »'].flatMap(b => LARGEURS.map(w => `${w} px, ${b} : contour au focus « none »`)));
});

test('témoin : contour d\'un pixel, ou trop peu contrasté (--line), signalé', () => {
    assert.deepEqual(avecBase('mesprojets.html', '.logo:focus-visible { outline: 1px solid var(--accent); }'),
        LARGEURS.map(w => `${w} px, <a.logo> « RM » : contour au focus « 1px solid var(--accent) »`));
    assert.deepEqual(avecBase('mesprojets.html', '.logo:focus-visible { outline: 2px solid var(--line); }'),
        LARGEURS.map(w => `${w} px, <a.logo> « RM » : contour à 1.22:1 sur son entourage`));
});
