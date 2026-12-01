import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAGES, loadPage, parseHTML, byClass, byTag, text, norm, readText } from './helpers/html.mjs';
import { pageRules } from './helpers/css.mjs';
import { cascaded } from './helpers/cascade.mjs';
import { resoudre } from './helpers/valeurs.mjs';
import { pointDEtat, pointEcrase } from './helpers/point.mjs';
import { rgb, rgba, composer, contraste } from './helpers/couleurs.mjs';
import { textesLus, passagesLus } from './helpers/textes.mjs';
import { parseMarkdown, inline } from './helpers/markdown.mjs';

/* Spec 5.7 (26/11) : Rayan est en alternance chez Maestro Media depuis
   septembre 2026. Le portfolio devient une vitrine, sans appel à
   l'embauche. */

/* ─── Pastille de la barre, sur les trois pages ────────────
   « En alternance · Maestro Media », vers le Parcours, précédée d'un point
   orange décoratif (span aria-hidden, sans texte) à 3:1 au moins sur le
   fond de la barre (fond du header composé sur --bg) ; texte à 4,5:1. Plus
   de point vert dessiné par .nav-status::before. Le point, de 6 px et rond
   (la pastille, conteneur flex, lui donne cette taille), précède le texte et
   reste fixe : ni pulsation ni halo. La pastille est masquée sous 980 px :
   elle est lue à 1024 et 1440 px. */
const PASTILLE = 'En alternance · Maestro Media';
// Depuis l'accueil, l'ancre seule : « index.html#parcours » y est une autre
// adresse que « / », et le navigateur rechargeait la page avant de défiler
// (revue finale du lot 3, mesuré dans Edge depuis l'adresse canonique).
const PARCOURS = page => page === 'index.html' ? '#parcours' : 'index.html#parcours';
const LARGES = [1024, 1440];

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
    const [a] = liens, [html] = byTag(doc, 'html'), out = [];
    // var(--x) remplacées par leur valeur sur :root (jetons de base.css).
    const resolue = (v, width) => resoudre(rules, html, v, width);
    if (norm(text(a)) !== PASTILLE) out.push(`${page} : « ${norm(text(a))} »`);
    if (a.attrs.href !== PARCOURS(page)) out.push(`${page} : mène à ${a.attrs.href}`);
    const { point, ecarts } = pointDEtat(a, 'la pastille');
    out.push(...ecarts.map(e => `${page} : ${e}`));
    if (rules.some(r => r.selectors.some(s => /\.nav-status::?before/.test(s)))) out.push(`${page} : .nav-status::before encore là (ancien point vert)`);
    const [header] = byTag(doc, 'header');
    for (const width of LARGES) {
        const barre = composer(rgba(resolue(fondDe(rules, header, width), width)), rgb(resolue('var(--bg)', width)));
        const texte = rgb(resolue(cascaded(rules, a, 'color', { width }), width));
        if (contraste(texte, barre) < 4.5) out.push(`${page}, ${width} px : texte à ${contraste(texte, barre).toFixed(2)}:1`);
        if (!point) continue;
        // Point visible, de 6 px, rond et fixe : ni pulsation ni halo (un
        // point qui pulse dirait « joignable tout de suite »).
        const du = prop => { const v = cascaded(rules, point, prop, { width }); return v === undefined ? undefined : resolue(v, width); };
        if (du('display') === 'none') out.push(`${page}, ${width} px : point masqué (display: none)`);
        // Un <span> en ligne ignore width et height : le point n'a ses 6 px
        // que dans le conteneur flex de la pastille (helpers/point.mjs).
        const ecrase = pointEcrase(rules, point, width, 'la pastille');
        if (ecrase) out.push(`${page}, ${width} px : point écrasé (${ecrase})`);
        const [large, haut] = [du('width') ?? 'auto', du('height') ?? 'auto'];
        if (large !== '6px' || haut !== '6px') out.push(`${page}, ${width} px : point de ${large} × ${haut}, 6 × 6 px attendus`);
        if (du('border-radius') !== '50%') out.push(`${page}, ${width} px : point pas rond (border-radius: ${du('border-radius') ?? 'aucun'})`);
        for (const prop of ['animation', 'animation-name']) {
            if (![undefined, 'none'].includes(du(prop))) out.push(`${page}, ${width} px : point animé (${prop}: ${du(prop)})`);
        }
        if (![undefined, 'none'].includes(du('box-shadow'))) out.push(`${page}, ${width} px : point avec un halo (box-shadow: ${du('box-shadow')})`);
        const fond = rgb(resolue(fondDe(rules, point, width) ?? 'transparent', width));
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

// Revue de la tâche 6 : `display: inline-flex` retiré de `.nav-status`
// laissait tout vert, alors que le point (un <span> en ligne, qui ignore
// width et height) passe de 6 × 6 px à 0 × 15 px dans Edge.
test('témoin : pastille qui n\'est plus un conteneur flex, point écrasé signalé', () => {
    const sansFlex = s => {
        const casse = s.replace(/(\.nav-status \{[^}]*?)display: inline-flex;/, '$1');
        assert.notEqual(casse, s, 'le défaut doit modifier la feuille');
        return casse;
    };
    assert.deepEqual(avecCss(sansFlex), auxDeux('point écrasé (display: aucun sur la pastille, flex ou inline-flex attendu)'));
    assert.deepEqual(avecCss(s => `${s}\n.nav-status { display: inline-block; }\n`),
        auxDeux('point écrasé (display: inline-block sur la pastille, flex ou inline-flex attendu)'));
});

test('témoin : point montré aux lecteurs d\'écran, point après le texte, pastille vers Contact, signalés', () => {
    assert.deepEqual(avecPage(s => s.replace('<span class="status-dot" aria-hidden="true"></span>En alternance · Maestro Media',
        '<span class="status-dot"></span>En alternance · Maestro Media')), ['index.html : point sans aria-hidden="true"']);
    assert.deepEqual(avecPage(s => s.replace('<span class="status-dot" aria-hidden="true"></span>En alternance · Maestro Media',
        'En alternance · Maestro Media<span class="status-dot" aria-hidden="true"></span>')), ['index.html : le point doit précéder le texte']);
    assert.deepEqual(avecPage(s => s.replace('class="nav-status" href="#parcours"', 'class="nav-status" href="contact.html"')),
        ['index.html : mène à contact.html']);
    // Sur l'accueil, la pastille qui nomme sa propre page recharge le document.
    assert.deepEqual(avecPage(s => s.replace('class="nav-status" href="#parcours"', 'class="nav-status" href="index.html#parcours"')),
        ['index.html : mène à index.html#parcours']);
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

// Premier bloc de la colonne de Contact, comme le visiteur le lit : son
// libellé, puis chaque ligne de texte visible de la carte, coupée aux <br> et
// aux paragraphes (un paragraphe en trop se voit). Un attribut (title…) n'est
// pas du texte à l'écran. Les espaces au bord d'une balise en ligne sont
// gardés : « Media , 2026 » n'est pas « Media, 2026 ».
const carteAlternance = doc => byClass(doc, 'side-card')[0];
export function blocAlternance(doc = loadPage('contact.html')) {
    const carte = carteAlternance(doc);
    return carte ? passagesLus(carte, { lignes: true }).map(t => t.texte) : null;
}
// Ce que le bloc met en gras : l'entreprise, seule.
const enGras = doc => byTag(carteAlternance(doc), 'strong').map(s => norm(text(s)));

for (const page of Object.keys(META)) {
    test(`${page} : description et og:description disent l'alternance chez Maestro Media`, () => {
        assert.deepEqual(ecartsMeta(page), []);
    });
}

test('Contact : accroche et bloc « En alternance » (spec 5.7, mot pour mot), « Maestro Media » en gras', () => {
    const doc = loadPage('contact.html');
    assert.equal(norm(text(byClass(byClass(doc, 'contact-form-card')[0], 'lead')[0])), ACCROCHE);
    assert.deepEqual(blocAlternance(doc), BLOC);
    assert.deepEqual(enGras(doc), ['Maestro Media']);
});

/* ─── Plus d'appel à l'embauche, nulle part ────────────────
   Spec 5.7 : aucune page ne dit plus « recherche d'alternance »,
   « En recherche », « Disponible » ni « disponible immédiatement », ni dans
   le texte visible, ni dans un <title>, une <meta> ou un attribut lu.
   Casse et apostrophe indifférentes. Chaque page est lue deux fois : morceau
   par morceau (textesLus : texte, title, meta, attributs) et par passages
   entiers (passagesLus), pour qu'une balise en ligne ou un <br> ne cache pas
   une phrase. Un même constat n'est dit qu'une fois. Le README, qui présente
   le dépôt, suit la même règle et dit l'alternance (plan, tâche 5). */
const SITE = [...PAGES, '404.html'];
const INTERDITS = [/recherche d['’]alternance/i, /\ben recherche\b/i, /\bdisponible/i];
const interdit = t => INTERDITS.some(m => m.test(t));
export const appelsALEmbauche = (pages = SITE.map(p => [p, loadPage(p)])) => pages.flatMap(([page, doc]) =>
    [...new Set([...textesLus(doc), ...passagesLus(doc)].filter(t => interdit(t.texte)).map(t => `${page}, ${t.ou} : « ${t.texte} »`))]);

const ALTERNANCE = 'en alternance chez Maestro Media';
// README comme GitHub le rend : titres, paragraphes et puces, hors code ;
// lignes d'un paragraphe réunies, marques d'emphase retirées (ni un retour à
// la ligne ni « **recherche** » ne cachent une phrase).
export function ecartsReadme(md = readText('README.md')) {
    const lus = parseMarkdown(md).filter(b => b.type !== 'code').map(b => norm(inline(b.text).text.replace(/[*_]/g, '')));
    const out = lus.filter(interdit).map(t => `README.md : « ${t} »`);
    if (!lus.some(t => t.includes(ALTERNANCE))) out.push(`README.md : ne dit pas « ${ALTERNANCE} »`);
    return out;
}

test('plus aucun appel à l\'embauche sur les quatre pages (texte, title, meta, attributs lus) ni dans le README, qui dit l\'alternance chez Maestro Media', () => {
    assert.deepEqual(appelsALEmbauche(), []);
    assert.deepEqual(ecartsReadme(), []);
});

// Défaut posé dans un texte : il doit le modifier, sinon le témoin est périmé.
const abimer = (src, de, vers) => {
    const casse = src.replace(de, () => vers);
    assert.notEqual(casse, src, `témoin périmé : « ${de} » n'est plus dans le texte`);
    return casse;
};

test('témoin : appels à l\'embauche (title, meta, attribut ; chaque motif seul, capitales, apostrophe typographique ; phrase coupée par une balise), README, meta et bloc de Contact abîmés : signalés', () => {
    const src = readText('contact.html');
    const lead = `<p class="lead">${ACCROCHE}</p>`, og = `<meta property="og:description" content="${ACCROCHE}">`;
    const appels = casse => appelsALEmbauche([['contact.html', parseHTML(casse)]]);
    const accroche = html => appels(abimer(src, lead, `<p class="lead">${html}</p>`));

    // Partout où le visiteur lit : <title>, <meta>, texte, attribut.
    let casse = abimer(src, '<title>Contact | Rayan Madi</title>', "<title>EN RECHERCHE D'ALTERNANCE</title>");
    casse = abimer(casse, og, '<meta property="og:description" content="En recherche d\'alternance 2026-2027.">');
    casse = abimer(casse, lead, '<p class="lead">Disponible immédiatement.</p>');
    casse = abimer(casse, 'placeholder="Votre nom"', 'placeholder="Disponible immédiatement"');
    assert.deepEqual(appels(casse), ["contact.html, <title> : « EN RECHERCHE D'ALTERNANCE »", "contact.html, meta og:description : « En recherche d'alternance 2026-2027. »",
        'contact.html, <p.lead> : « Disponible immédiatement. »', 'contact.html, <input> placeholder : « Disponible immédiatement »']);

    // Chaque motif seul (aucun autre ne voit la phrase), dans une casse que la
    // spec n'écrit pas, avec l'apostrophe droite puis la typographique.
    for (const phrase of ['Disponible immédiatement.', 'En recherche', "RECHERCHE D'ALTERNANCE 2026-2027", 'recherche d’alternance']) {
        const vue = INTERDITS.filter(m => m.test(phrase)).length;
        assert.equal(vue, 1, `« ${phrase} » : vue par ${vue} motif(s), un seul attendu`);
        assert.deepEqual(accroche(phrase), [`contact.html, <p.lead> : « ${phrase} »`]);
    }

    // Une balise en ligne, un <br> ou une espace insécable écrite en entité
    // ne cachent pas une phrase ; deux éléments en ligne collés
    // (« StageDisponible », lu d'un trait) non plus. Un script n'est pas lu.
    const coupee = b => accroche(`En <${b}>recherche</${b}> d'alternance.`).join() !== "contact.html, <p.lead> : « En recherche d'alternance. »";
    assert.deepEqual(['a', 'b', 'em', 'i', 'span', 'strong'].filter(coupee), [], 'balises en ligne qui cachent la phrase');
    assert.deepEqual(accroche('En<br>recherche'), ['contact.html, <p.lead> : « En recherche »']);
    assert.deepEqual(accroche('En&nbsp;<strong>recherche</strong>'), ['contact.html, <p.lead> : « En recherche »']);
    // Apostrophe écrite en entité (revue finale du lot 3) : lue comme le
    // navigateur l'affiche, dans un texte comme dans un attribut ou une meta.
    for (const entite of ['&rsquo;', '&#8217;', '&#x2019;', '&apos;', '&#39;']) {
        assert.equal(accroche(`Recherche d${entite}alternance 2026-2027`).length, 1, `apostrophe ${entite} dans un texte`);
        assert.equal(appels(abimer(src, 'placeholder="Votre nom"', `placeholder="Recherche d${entite}alternance"`)).length, 1, `apostrophe ${entite} dans un attribut`);
    }
    assert.deepEqual(appelsALEmbauche([['mesprojets.html', parseHTML(abimer(readText('mesprojets.html'), '© Rayan Madi 2026', 'Recherche d&rsquo;alternance 2026-2027'))]]),
        ['mesprojets.html, <span> : « Recherche d’alternance 2026-2027 »', 'mesprojets.html, <div.footer-content> : « Recherche d’alternance 2026-2027 »']);
    assert.deepEqual(accroche('<span>Stage</span><span>Disponible</span>'), ['contact.html, <span> : « Disponible »']);
    assert.deepEqual(accroche('Un projet ?<script>const disponible = true;</script>'), []);

    // README : la ligne d'avant la tâche 5 remise, l'alternance retirée, une
    // phrase coupée par un retour à la ligne, puis par une marque d'emphase.
    const readme = readText('README.md').replace(/\r\n/g, '\n'), PAS_DIT = `README.md : ne dit pas « ${ALTERNANCE} »`;
    assert.deepEqual(ecartsReadme(abimer(readme, `${ALTERNANCE}.`, "en recherche d'alternance 2026-2027.")),
        ["README.md : « Site personnel : projets, parcours et contact. Développeur full-stack à Paris, en recherche d'alternance 2026-2027. »", PAS_DIT]);
    assert.deepEqual(ecartsReadme(abimer(readme, `,\n${ALTERNANCE}.`, '.')), [PAS_DIT]);
    assert.deepEqual(ecartsReadme(`${readme}\nToujours en\nrecherche.\n`), ['README.md : « Toujours en recherche. »']);
    assert.deepEqual(ecartsReadme(`${readme}\nEn **recherche** d'alternance.\n`), ["README.md : « En recherche d'alternance. »"]);

    // Meta : l'alternance retirée de la description, og:description en double, puis absente.
    const meta = (page, de, vers) => ecartsMeta(page, parseHTML(abimer(readText(page), de, vers)));
    assert.deepEqual(meta('index.html', `, ${ALTERNANCE}. Applications`, '. Applications'),
        ['index.html, description : ["Rayan Madi, développeur full-stack à Paris. Applications web complètes, du front au back : interfaces, API, bases de données, mise en production."]']);
    assert.deepEqual(meta('contact.html', og, og + og), [`contact.html, og:description : ${JSON.stringify([ACCROCHE, ACCROCHE])}`]);
    assert.deepEqual(meta('contact.html', og, ''), ['contact.html, og:description : []']);

    // Bloc de Contact, lu comme le visiteur le lit : une ligne ou un paragraphe
    // en trop, un espace glissé avant la virgule (au bord du <strong>), un
    // texte passé dans un attribut, l'entreprise qui n'est plus en gras.
    const bloc = (de, vers) => blocAlternance(parseHTML(abimer(src, de, vers)));
    assert.deepEqual(bloc('1 semaine école</p>', '1 semaine école<br>Paris et Île-de-France</p>'), [...BLOC, 'Paris et Île-de-France']);
    assert.deepEqual(bloc('1 semaine école</p>', '1 semaine école</p><p>Paris et Île-de-France</p>'), [...BLOC, 'Paris et Île-de-France']);
    assert.deepEqual(bloc('</strong>, 2026-2027', '</strong> , 2026-2027'), [BLOC[0], 'Maestro Media , 2026-2027', BLOC[2]]);
    assert.deepEqual(bloc('<strong>Maestro Media</strong>', '<strong title="Maestro Media"></strong>'), [BLOC[0], ', 2026-2027', BLOC[2]]);
    assert.deepEqual(enGras(parseHTML(abimer(src, '<strong>Maestro Media</strong>', 'Maestro Media'))), []);
});
