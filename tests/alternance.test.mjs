import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAGES, loadPage, parseHTML, all, byClass, byTag, hasClass, text, norm, readText } from './helpers/html.mjs';
import { pageRules } from './helpers/css.mjs';
import { cascaded } from './helpers/cascade.mjs';
import { rgb, rgba, composer, contraste } from './helpers/couleurs.mjs';
import { textesLus } from './helpers/textes.mjs';

/* Spec 5.7 (26/11) : Rayan est en alternance chez Maestro Media depuis
   septembre 2026. Le portfolio devient une vitrine, sans appel à
   l'embauche. */

/* ─── Pastille de la barre, sur les trois pages ────────────
   « En alternance · Maestro Media », vers le Parcours, précédée d'un point
   orange décoratif (span aria-hidden, sans texte) à 3:1 au moins sur le
   fond de la barre (fond du header composé sur --bg) ; texte à 4,5:1. Plus
   de point vert dessiné par .nav-status::before. Le point, de 6 px et rond,
   précède le texte et reste fixe : ni pulsation ni halo. La pastille est masquée
   sous 980 px : elle est lue à 1024 et 1440 px. */
const PASTILLE = 'En alternance · Maestro Media';
const PARCOURS = 'index.html#parcours';
const LARGES = [1024, 1440];

const racine = doc => byTag(doc, 'html')[0];
// var(--x) remplacées par leur valeur sur :root (jetons de base.css).
const resoudre = (rules, doc, v, width) => v.replace(/var\((--[\w-]+)\)/g, (_, nom) => {
    const r = cascaded(rules, racine(doc), nom, { width });
    if (r === undefined) throw new Error(`${nom} jamais définie`);
    return resoudre(rules, doc, r, width);
});
const fondDe = (rules, el, width) => cascaded(rules, el, 'background-color', { width }) ?? cascaded(rules, el, 'background', { width });
// Teinte en degrés d'une couleur [r, g, b] ; orange : de 20 à 45°.
function teinte([r, g, b]) {
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    if (max === min) return 0;
    const h = max === r ? (g - b) / (max - min) : max === g ? 2 + (b - r) / (max - min) : 4 + (r - g) / (max - min);
    return (h * 60 + 360) % 360;
}

export function ecartsPastille(page, doc = loadPage(page), rules = pageRules(doc)) {
    const liens = byClass(doc, 'nav-status');
    if (liens.length !== 1) return [`${page} : ${liens.length} pastilles dans la barre`];
    const [a] = liens, out = [];
    if (norm(text(a)) !== PASTILLE) out.push(`${page} : « ${norm(text(a))} »`);
    if (a.attrs.href !== PARCOURS) out.push(`${page} : mène à ${a.attrs.href}`);
    const enfants = all(a, n => !n.tag.startsWith('#'));
    const point = enfants.length === 1 && enfants[0].tag === 'span' && hasClass(enfants[0], 'status-dot') ? enfants[0] : null;
    if (!point) out.push(`${page} : un seul élément attendu dans la pastille, le point (span.status-dot)`);
    else {
        if (point.attrs['aria-hidden'] !== 'true') out.push(`${page} : point sans aria-hidden="true"`);
        if (norm(text(point))) out.push(`${page} : point avec du texte`);
        if (a.children.find(n => n.tag !== '#text' || norm(n.text)) !== point) out.push(`${page} : le point doit précéder le texte`);
    }
    if (rules.some(r => r.selectors.some(s => /\.nav-status::?before/.test(s)))) out.push(`${page} : .nav-status::before encore là (ancien point vert)`);
    const [header] = byTag(doc, 'header');
    for (const width of LARGES) {
        const barre = composer(rgba(resoudre(rules, doc, fondDe(rules, header, width), width)), rgb(resoudre(rules, doc, 'var(--bg)', width)));
        const texte = rgb(resoudre(rules, doc, cascaded(rules, a, 'color', { width }), width));
        if (contraste(texte, barre) < 4.5) out.push(`${page}, ${width} px : texte à ${contraste(texte, barre).toFixed(2)}:1`);
        if (!point) continue;
        // Point visible, de 6 px, rond et fixe : ni pulsation ni halo (un
        // point qui pulse dirait « joignable tout de suite »).
        const du = prop => { const v = cascaded(rules, point, prop, { width }); return v === undefined ? undefined : resoudre(rules, doc, v, width); };
        if (du('display') === 'none') out.push(`${page}, ${width} px : point masqué (display: none)`);
        const [large, haut] = [du('width') ?? 'auto', du('height') ?? 'auto'];
        if (large !== '6px' || haut !== '6px') out.push(`${page}, ${width} px : point de ${large} × ${haut}, 6 × 6 px attendus`);
        if (du('border-radius') !== '50%') out.push(`${page}, ${width} px : point pas rond (border-radius: ${du('border-radius') ?? 'aucun'})`);
        for (const prop of ['animation', 'animation-name']) {
            if (![undefined, 'none'].includes(du(prop))) out.push(`${page}, ${width} px : point animé (${prop}: ${du(prop)})`);
        }
        if (![undefined, 'none'].includes(du('box-shadow'))) out.push(`${page}, ${width} px : point avec un halo (box-shadow: ${du('box-shadow')})`);
        const fond = rgb(resoudre(rules, doc, fondDe(rules, point, width) ?? 'transparent', width));
        if (!fond) { out.push(`${page}, ${width} px : point sans couleur de fond opaque`); continue; }
        // Couleur vue : le fond, estompé par l'opacité du point, sur la barre.
        const o = du('opacity') ?? '1', opacite = /%$/.test(o) ? parseFloat(o) / 100 : Number(o);
        if (!(opacite >= 0 && opacite <= 1)) throw new Error(`opacité du point non gérée : ${o}`);
        const c = composer([...fond, opacite], barre);
        if (contraste(c, barre) < 3) out.push(`${page}, ${width} px : point à ${contraste(c, barre).toFixed(2)}:1 sur la barre`);
        const h = teinte(c);
        if (h < 20 || h > 45) out.push(`${page}, ${width} px : point en teinte ${Math.round(h)}°, pas orange`);
    }
    return out;
}

for (const page of PAGES) {
    test(`${page} : pastille « ${PASTILLE} » vers le Parcours, point orange décoratif à 3:1`, () => {
        assert.deepEqual(ecartsPastille(page), []);
    });
}

const avecCss = (css, page = 'index.html') => {
    const doc = loadPage(page);
    return ecartsPastille(page, doc, pageRules(doc, { 'assets/css/base.css': css(readText('assets/css/base.css')) }));
};
const avecPage = (edit, page = 'index.html') => {
    const src = readText(page), casse = edit(src);
    assert.notEqual(casse, src, 'le défaut doit modifier la page');
    return ecartsPastille(page, parseHTML(casse));
};

// Les deux largeurs lues, pour un même écart.
const auxDeux = e => LARGES.map(w => `index.html, ${w} px : ${e}`);

test('témoin : point vert (ancien « disponible »), trop pâle, estompé, masqué, sans taille, carré, qui pulse avec son halo : signalés', () => {
    assert.deepEqual(avecCss(s => `${s}\n.status-dot { background: var(--green); }\n`),
        ['index.html, 1024 px : point en teinte 133°, pas orange', 'index.html, 1440 px : point en teinte 133°, pas orange']);
    assert.deepEqual(avecCss(s => `${s}\n.status-dot { background: var(--line); }\n`).filter(e => e.includes(':1')),
        ['index.html, 1024 px : point à 1.35:1 sur la barre', 'index.html, 1440 px : point à 1.35:1 sur la barre']);
    // Revue de la tâche 3 : ces défauts passaient. L'ancien halo et sa
    // pulsation, remis sur le point orange :
    assert.deepEqual(avecCss(s => `${s}\n.status-dot { box-shadow: 0 0 0 0 rgba(245, 165, 36, .55); animation: pulse 2.6s ease-out infinite; }\n`
        + '@keyframes pulse { 70% { box-shadow: 0 0 0 7px rgba(245, 165, 36, 0); } }\n'),
        LARGES.flatMap(w => [`index.html, ${w} px : point animé (animation: pulse 2.6s ease-out infinite)`,
            `index.html, ${w} px : point avec un halo (box-shadow: 0 0 0 0 rgba(245, 165, 36, .55))`]));
    assert.deepEqual(avecCss(s => `${s}\n.status-dot { animation-name: pulse; animation-duration: 2.6s; }\n`), auxDeux('point animé (animation-name: pulse)'));
    assert.deepEqual(avecCss(s => `${s}\n.status-dot { opacity: .2; }\n`), auxDeux('point à 1.47:1 sur la barre'));
    assert.deepEqual(avecCss(s => `${s}\n.status-dot { display: none; }\n`), auxDeux('point masqué (display: none)'));
    assert.deepEqual(avecCss(s => s.replace('width: 6px; height: 6px;', '')), auxDeux('point de auto × auto, 6 × 6 px attendus'));
    assert.deepEqual(avecCss(s => `${s}\n.status-dot { border-radius: 0; }\n`), auxDeux('point pas rond (border-radius: 0)'));
});

test('témoin : point montré aux lecteurs d\'écran, point après le texte, pastille vers Contact, signalés', () => {
    assert.deepEqual(avecPage(s => s.replace('<span class="status-dot" aria-hidden="true"></span>En alternance · Maestro Media',
        '<span class="status-dot"></span>En alternance · Maestro Media')), ['index.html : point sans aria-hidden="true"']);
    assert.deepEqual(avecPage(s => s.replace('<span class="status-dot" aria-hidden="true"></span>En alternance · Maestro Media',
        'En alternance · Maestro Media<span class="status-dot" aria-hidden="true"></span>')), ['index.html : le point doit précéder le texte']);
    assert.deepEqual(avecPage(s => s.replace('class="nav-status" href="index.html#parcours"', 'class="nav-status" href="contact.html"')),
        ['index.html : mène à contact.html']);
});

/* ─── Contact et métadonnées ───────────────────────────────
   Textes de la spec 5.7, mot pour mot ; description et og:description de
   l'accueil (5.5) : nouvelles, à faire valider par Rayan (tâche 12). */
const META = {
    'index.html': {
        description: 'Rayan Madi, développeur full-stack à Paris, en alternance chez Maestro Media. Applications web complètes, du front au back : interfaces, API, bases de données, mise en production.',
        'og:description': 'Je construis des applications qui tiennent, du front au back. En alternance chez Maestro Media.'
    },
    'contact.html': {
        description: 'Contacter Rayan Madi, développeur full-stack à Paris, en alternance chez Maestro Media.',
        'og:description': "Un projet, une question technique, ou juste envie d'échanger."
    }
};
const ACCROCHE = "Un projet, une question technique, ou juste envie d'échanger.";
const BLOC = ['En alternance', 'Maestro Media, 2026-2027', '3 semaines entreprise / 1 semaine école'];

export function ecartsMeta(page, doc = loadPage(page)) {
    return Object.entries(META[page]).flatMap(([nom, attendu]) => {
        const vus = byTag(doc, 'meta').filter(m => (m.attrs.name ?? m.attrs.property) === nom).map(m => m.attrs.content);
        return vus.length === 1 && vus[0] === attendu ? [] : [`${page}, ${nom} : ${JSON.stringify(vus)}`];
    });
}

// Premier bloc de la colonne de Contact : son libellé, puis ses lignes (coupées aux <br>).
// textesLus rogne chaque texte : l'espace d'un bord (« Media , 2026 ») est repris du texte brut.
export function blocAlternance(doc = loadPage('contact.html')) {
    const [carte] = byClass(doc, 'side-card');
    if (!carte) return null;
    const [lab, p] = all(carte, n => n.tag === 'p');
    const lignes = [''];
    for (const n of p?.children ?? []) {
        if (n.tag === 'br') { lignes.push(''); continue; }
        const brut = text(n), lu = textesLus({ tag: '#root', attrs: {}, children: [n] }).map(t => t.texte).join(' ');
        lignes[lignes.length - 1] += (/^\s/.test(brut) ? ' ' : '') + lu + (/\s$/.test(brut) ? ' ' : '');
    }
    return [lab ? norm(text(lab)) : null, ...lignes.map(norm).filter(Boolean)];
}

for (const page of Object.keys(META)) {
    test(`${page} : description et og:description disent l'alternance chez Maestro Media`, () => {
        assert.deepEqual(ecartsMeta(page), []);
    });
}

test('Contact : accroche et bloc « En alternance » (spec 5.7, mot pour mot)', () => {
    const doc = loadPage('contact.html');
    assert.equal(norm(text(byClass(byClass(doc, 'contact-form-card')[0], 'lead')[0])), ACCROCHE);
    assert.deepEqual(blocAlternance(doc), BLOC);
});

/* ─── Plus d'appel à l'embauche, nulle part ────────────────
   Spec 5.7 : aucune page ne dit plus « recherche d'alternance »,
   « En recherche », « Disponible » ni « disponible immédiatement », ni dans
   le texte visible, ni dans un <title>, une <meta> ou un attribut lu.
   Casse et apostrophe indifférentes. */
const SITE = [...PAGES, '404.html'];
const INTERDITS = [/recherche d['’]alternance/i, /\ben recherche\b/i, /\bdisponible/i];
export const appelsALEmbauche = (pages = SITE.map(p => [p, loadPage(p)])) => pages.flatMap(([page, doc]) =>
    textesLus(doc).filter(t => INTERDITS.some(m => m.test(t.texte))).map(t => `${page}, ${t.ou} : « ${t.texte} »`));

test('plus aucun appel à l\'embauche sur les quatre pages (texte, title, meta, attributs lus)', () => {
    assert.deepEqual(appelsALEmbauche(), []);
});

test('témoin : « Disponible immédiatement » dans une accroche, « EN RECHERCHE D\'ALTERNANCE » en capitales, signalés ; bloc de Contact avec une ligne en trop ou un espace avant la virgule, lu tel quel', () => {
    const src = readText('contact.html');
    const casse = src.replace(`<p class="lead">${ACCROCHE}</p>`, '<p class="lead">Disponible immédiatement.</p>')
        .replace('<title>Contact | Rayan Madi</title>', "<title>EN RECHERCHE D'ALTERNANCE</title>");
    assert.notEqual(casse, src, 'le défaut doit modifier la page');
    assert.deepEqual(appelsALEmbauche([['contact.html', parseHTML(casse)]]),
        ["contact.html, <title> : « EN RECHERCHE D'ALTERNANCE »", 'contact.html, <p.lead> : « Disponible immédiatement. »']);
    // Le bloc est lu comme le visiteur le lit : la ligne « Paris et
    // Île-de-France » remise, ou un espace glissé avant la virgule (au bord du
    // <strong>, là où textesLus rogne), ne passent pas pour le texte validé.
    const bloc = (de, vers) => {
        const defaut = src.replace(de, vers);
        assert.notEqual(defaut, src, 'le défaut doit modifier la page');
        return blocAlternance(parseHTML(defaut));
    };
    assert.deepEqual(bloc('1 semaine école</p>', '1 semaine école<br>Paris et Île-de-France</p>'), [...BLOC, 'Paris et Île-de-France']);
    assert.deepEqual(bloc('</strong>, 2026-2027', '</strong> , 2026-2027'), [BLOC[0], 'Maestro Media , 2026-2027', BLOC[2]]);
});
