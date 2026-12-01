import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAGES, loadPage, byTag, descendants, hasClass, norm, readText } from './helpers/html.mjs';
import { pageRules } from './helpers/css.mjs';
import { lecteur } from './helpers/valeurs.mjs';
import { fondsDesHalos } from './helpers/fond.mjs';
import { decodeEntities } from './helpers/entites.mjs';
import { rgba, composer, contraste } from './helpers/couleurs.mjs';

/* Revue finale du lot 3 : contraste AA sur le fond réellement peint.
   Les jetons --muted, --dim et --accent tiennent 4,5:1 sur --bg et
   --surface, mais les pages sont posées sur les halos fixes de body::before :
   en défilant, chaque texte de la colonne passe sur le halo turquoise (centre
   à 18 % de la hauteur de la fenêtre) ou sous le halo rose du haut. Mesuré
   dans Edge avant correction (.superpowers/sdd/lot3/fin-contraste-defile.mjs,
   9 largeurs de 320 à 1440 px, une prise tous les 64 px) : dates du Parcours
   à 3,42:1, sur-titres des fiches à 3,31:1, ligne d'état du héros à 3,99:1.

   Modèle, sans mise en page : pour chaque élément des trois pages qui porte
   du texte, la couleur qu'il reçoit (cascade, héritage, var()) et le fond
   sur lequel il est posé, lu en remontant ses ancêtres :
   - un fond opaque (pastille sur --bg, carte sur --surface, bouton plein)
     arrête la remontée ;
   - un fond translucide (barre, carte profil, formulaire) est composé sur
     ce qu'il y a dessous ;
   - arrivé à <body>, le dessous est le fond d'ambiance : le centre de
     chaque halo, au pire (helpers/fond.mjs).
   Seuil : 4,5:1 sans arrondi, 3:1 pour un grand texte (24 px au moins, ou
   18,66 px en gras). Un flou d'arrière-plan (backdrop-filter) n'est pas
   modélisé : il lisse le fond, il ne l'éclaircit pas.
   Hors modèle, et mesurés dans Edge par le script ci-dessus : les textes
   posés sur une image (titres des vignettes de l'accueil, dans
   .project-cover) ; le badge des vignettes, à 4,5:1 même sur du blanc, est
   gardé par tests/projects-page.test.mjs. Les étiquettes de la galaxie et le
   HUD, créés par scene.js, ne sont pas dans la page lue ici. La barre est
   lue comme posée sur les halos : ce qui défile dessous (une vignette
   claire) n'est pas modélisé. */
const LARGEURS = [375, 768, 900, 1440];   // une par plage des @media des feuilles (720, 820, 980 px)
const SUR_IMAGE = 'project-cover';
const MUETS = new Set(['script', 'style', 'template', 'noscript']);
const GRAS_PAR_DEFAUT = new Set(['h1', 'h2', 'h3', 'h4', 'strong', 'b', 'th']);
const nom = n => `<${n.tag}${n.attrs.class ? '.' + n.attrs.class.trim().split(/\s+/)[0] : ''}>`;

const TRANSPARENT = new Set([undefined, 'none', 'transparent']);
const HERITE = new Set([undefined, 'inherit']);

/** Textes sous le seuil sur leur fond, au pire : ['<p.x> « texte » : couleur à r:1 sur … (seuil s)']. */
export function textesFaibles(page, doc = loadPage(page), rules = pageRules(doc)) {
    const { get, resoudre } = lecteur(rules), halos = fondsDesHalos(rules);
    const [body] = byTag(doc, 'body'), constats = new Map();
    const noter = (cle, width) => constats.set(cle, (constats.get(cle) ?? new Set()).add(width));
    const ancetres = el => { const out = []; for (let n = el; n && n.tag !== '#root'; n = n.parent) out.push(n); return out; };
    for (const el of [body, ...descendants(body)]) {
        const lignee = ancetres(el);
        if (lignee.some(n => MUETS.has(n.tag) || 'hidden' in n.attrs)) continue;
        const texte = norm(decodeEntities(el.children.filter(c => c.tag === '#text').map(c => c.text).join(' '), { strict: true }));
        if (!texte) continue;
        const ou = `${el !== body && el.parent !== body ? nom(el.parent) + ' > ' : ''}${nom(el)} « ${texte.slice(0, 40)} »`;
        for (const width of LARGEURS) {
            if (lignee.some(n => get(n, 'display', width) === 'none' || get(n, 'visibility', width) === 'hidden')) continue;
            // Couleur reçue. Un lien ou un bouton sans couleur à lui prend
            // celle du navigateur, pas celle de son parent.
            const porteur = lignee.find(n => !HERITE.has(get(n, 'color', width)));
            const sansCouleur = lignee.slice(0, lignee.indexOf(porteur)).find(n => (n.tag === 'a' && 'href' in n.attrs) || n.tag === 'button');
            if (sansCouleur) { noter(`${ou} : ${nom(sansCouleur)} sans couleur déclarée (couleur par défaut du navigateur)`, width); continue; }
            const declaree = get(porteur, 'color', width), encre = rgba(resoudre(declaree));
            if (!encre) throw new Error(`${page}, ${ou} : couleur non gérée (${declaree})`);
            // Fond : couches translucides, jusqu'au premier fond opaque ou à <body>.
            const couches = [];
            let dessous = null, image = false;
            for (const n of lignee) {
                if (hasClass(n, SUR_IMAGE)) { image = true; break; }
                if (n === body) { dessous = halos; break; }
                const declare = get(n, 'background-color', width) ?? get(n, 'background', width);
                if (TRANSPARENT.has(declare)) continue;
                const c = rgba(resoudre(declare));
                if (!c) throw new Error(`${page}, ${ou} : fond non géré sur ${nom(n)} (${declare})`);
                if (c[3] === 1) { dessous = [c.slice(0, 3)]; break; }
                couches.push(c);
            }
            if (image) continue;
            const fonds = dessous.map(f => couches.reduceRight((sous, c) => composer(c, sous), f));
            // Taille et graisse reçues : grand texte, seuil de 3:1.
            const declTaille = lignee.map(n => get(n, 'font-size', width)).find(v => !HERITE.has(v)) ?? '16px';
            const px = /^(?:clamp\(\s*)?(\d*\.?\d+)px\b/.exec(declTaille);
            if (!px) throw new Error(`${page}, ${ou} : taille non gérée (${declTaille})`);
            const iGraisse = lignee.findIndex(n => !HERITE.has(get(n, 'font-weight', width)));
            const iDefaut = lignee.findIndex(n => GRAS_PAR_DEFAUT.has(n.tag));
            const declGraisse = iGraisse >= 0 && (iDefaut < 0 || iGraisse <= iDefaut) ? get(lignee[iGraisse], 'font-weight', width) : iDefaut >= 0 ? 'bold' : 'normal';
            const graisse = { normal: 400, bold: 700 }[declGraisse] ?? Number(declGraisse);
            if (Number.isNaN(graisse)) throw new Error(`${page}, ${ou} : graisse non gérée (${declGraisse})`);
            const taille = Number(px[1]), seuil = taille >= 24 || (taille >= 18.66 && graisse >= 700) ? 3 : 4.5;
            const r = Math.min(...fonds.map(f => contraste(composer(encre, f), f)));
            if (!(r >= seuil)) {
                const sur = dessous !== halos ? 'son fond' : couches.length ? 'son fond translucide posé sur le plus clair des halos' : 'le plus clair des halos du fond';
                noter(`${ou} : ${declaree} à ${r.toFixed(2)}:1 sur ${sur} (seuil ${seuil})`, width);
            }
        }
    }
    return [...constats].map(([cle, ws]) => `${cle}${ws.size === LARGEURS.length ? '' : `, à ${[...ws].join(', ')} px`}`);
}

for (const page of PAGES) {
    test(`${page} : chaque texte à 4,5:1 au moins (3:1 pour un grand texte) sur son fond, halos du fond d'ambiance compris`, () => {
        assert.deepEqual(textesFaibles(page), []);
    });
}

/* ─── Textes posés sur une image : vignettes de l'accueil ───
   Hors du modèle (aucune image n'est décodée ici). Mesuré dans Edge sur
   l'image réellement peinte, de 320 à 1440 px, au repos puis au survol, qui
   éclaircit l'image (.superpowers/sdd/lot3/fin-vignettes-contraste.mjs) :
   sur la carte claire de FEMED, la ligne de technologies en --muted était à
   3,40:1 au pire ; en #b6c0cd, le gris des pastilles, à 5,61:1 au repos et
   4,93:1 au survol (#a8b2c0 : 4,81:1 et 4,23:1). Le test garde ce que la
   mesure a établi : une ligne au moins aussi claire que #b6c0cd, et un titre
   dans la couleur du texte. */
const SEUIL_VIGNETTE = '#b6c0cd';
export function vignettesTropSombres(doc = loadPage('index.html'), rules = pageRules(doc)) {
    const { recu, resoudre } = lecteur(rules), out = [];
    const clarte = v => { const c = rgba(resoudre(v)); return c && c[3] === 1 ? contraste(c.slice(0, 3), [0, 0, 0]) : NaN; };
    const cadres = [...descendants(byTag(doc, 'body')[0])].filter(n => hasClass(n, SUR_IMAGE));
    for (const cadre of cadres) for (const el of [...descendants(cadre)].filter(n => hasClass(n.parent, 'project-title'))) {
        const attendu = el.tag === 'h3' ? 'var(--text)' : SEUIL_VIGNETTE;
        for (const width of LARGEURS) {
            const v = recu(el, 'color', width)?.v ?? '';
            if (!(clarte(v) >= clarte(attendu))) out.push(`${nom(el)} « ${norm(el.children.map(c => c.text ?? '').join(' '))} », ${width} px : ${v}, plus sombre que ${attendu}`);
        }
    }
    return { lus: cadres.length, sombres: out };
}

test('accueil : sur chaque vignette, titre dans la couleur du texte et ligne de technologies au moins aussi claire que #b6c0cd (4,5:1 mesuré sur les images, survol compris)', () => {
    assert.deepEqual(vignettesTropSombres(), { lus: 4, sombres: [] });
});

/* ─── Témoins : les couleurs d'avant la revue, remises une à une ─── */
const ACCUEIL = 'assets/css/accueil.css', PROJETS = 'assets/css/projets.css', BASE = 'assets/css/base.css';
// La page avec une feuille modifiée (ajout en fin de feuille, ou fonction).
const avec = (page, feuille, edit) => {
    const doc = loadPage(page), src = readText(feuille), casse = typeof edit === 'function' ? edit(src) : `${src}\n${edit}\n`;
    assert.notEqual(casse, src, 'le défaut doit modifier la feuille');
    return textesFaibles(page, doc, pageRules(doc, { [feuille]: casse }));
};
const HALO = 'sur le plus clair des halos du fond (seuil 4.5)';
const DATES = ['Sept. 2026 – 2027', '2026 – 2027', 'Mars – Mai 2026', '2024 – 2026', 'Juin – Août 2025', '2024'];
const SUR_TITRES = ['JEU 3D · CAMPAGNE ET MULTIJOUEUR 1V1', 'ASSISTANT VOCAL · FORK DE MARK-XLIX', 'STAGE · ONG INTERNATIONALE · EN PRODUCTI', 'JEU MULTIJOUEUR · BASE DE DONNÉES', 'PLATEFORME TEMPS RÉEL · PROJET SOLO'];

test('témoin : ligne d\'état en --muted, dates du Parcours en --accent, étiquettes en --dim (mesurés sous 4,5:1 dans Edge avant la revue), signalés', () => {
    assert.deepEqual(avec('index.html', ACCUEIL, '.hero-status a { color: var(--muted); }'),
        [`<p.hero-status> > <a> « En alternance chez Maestro Media · Paris » : var(--muted) à 3.83:1 ${HALO}`]);
    assert.deepEqual(avec('index.html', ACCUEIL, '.timeline-date { color: var(--accent); }'),
        DATES.map(d => `<div.timeline-item> > <span.timeline-date> « ${d} » : var(--accent) à 3.27:1 ${HALO}`));
    assert.deepEqual(avec('index.html', ACCUEIL, '.timeline-tag { color: var(--dim); }'),
        ['ALTERNANCE · EN COURS', '3ᵉ ANNÉE · EN COURS', 'STAGE', 'DIPLÔMÉ'].map(t => `<h3> > <span.timeline-tag> « ${t} » : var(--dim) à 3.23:1 ${HALO}`));
});

test('témoin : sur-titres des fiches en --dim, ligne de compte en --muted, pied de page en --dim, signalés', () => {
    assert.deepEqual(avec('mesprojets.html', PROJETS, '.project-kicker { color: var(--dim); }'),
        SUR_TITRES.map(t => `<div.project-body> > <p.project-kicker> « ${t} » : var(--dim) à 3.23:1 ${HALO}`));
    assert.deepEqual(avec('mesprojets.html', PROJETS, '.page-head .count { color: var(--muted); }'),
        [`<div.page-head-inner> > <p.count> « 5 PROJETS · 3 DÉMOS VIDÉO · 1 EN PRODUCT » : var(--muted) à 3.83:1 ${HALO}`]);
    assert.deepEqual(avec('contact.html', BASE, '.footer-links a { color: var(--dim); }'),
        ['LinkedIn', 'GitHub'].map(t => `<div.footer-links> > <a> « ${t} » : var(--dim) à 3.23:1 ${HALO}`));
});

test('témoin : carte profil à .62 d\'opacité (avant la revue), libellés en --dim et ligne en --accent signalés sur leur fond translucide', () => {
    const TRANSLUCIDE = 'sur son fond translucide posé sur le plus clair des halos (seuil 4.5)';
    assert.deepEqual(avec('index.html', ACCUEIL, '.profile-card { background: rgba(20, 23, 28, .62); }'), [
        `<div> > <p.rl> « PARIS · EN ALTERNANCE » : var(--accent) à 4.40:1 ${TRANSLUCIDE}`,
        ...['Front', 'Back & données', 'Outils'].map(t => `<div.profile-card> > <p.lab> « ${t} » : var(--dim) à 4.35:1 ${TRANSLUCIDE}`)]);
});

test('témoin : halo turquoise renforcé, tout le gris des textes posés sur le fond tombe ; titre rose ramené à 18 px (plus un grand texte), signalé au seuil de 4,5:1', () => {
    const fort = avec('contact.html', BASE, s => s.replace('rgba(53, 214, 232, .17)', 'rgba(53, 214, 232, .40)'));
    const TRANSLUCIDE = 'sur son fond translucide posé sur le plus clair des halos (seuil 4.5)';
    assert.deepEqual(fort, [
        // Sous la barre et sous la carte du formulaire, translucides, le halo compte aussi.
        `<li> > <a.active> « Contact » : var(--accent) à 4.02:1 ${TRANSLUCIDE}`,
        ...['NOM', 'EMAIL', 'MESSAGE'].map(t => `<div.form-group> > <label> « ${t} » : var(--muted) à 4.25:1 ${TRANSLUCIDE}`),
        `<div.footer-content> > <span> « © Rayan Madi 2026 » : #a8b2c0 à 3.00:1 ${HALO}`,
        ...['LinkedIn', 'GitHub'].map(t => `<div.footer-links> > <a> « ${t} » : #a8b2c0 à 3.00:1 ${HALO}`)]);
    // « qui tiennent. » : en rose à 30 px au moins, grand texte, 3:1 suffit ;
    // à 18 px, même en gras (18,66 px au moins), ce n'en est plus un.
    assert.deepEqual(avec('index.html', ACCUEIL, '.hero h1 { font-size: 18px; }'),
        ['<h1> > <em> « qui tiennent. » : var(--accent) à 3.27:1 sur le plus clair des halos du fond (seuil 4.5)']);
});

test('témoin : ligne de technologies des vignettes en --muted (avant la revue) ou en #a8b2c0 (4,23:1 au survol sur FEMED), signalée', () => {
    const doc = loadPage('index.html'), src = readText(ACCUEIL);
    for (const couleur of ['var(--muted)', '#a8b2c0']) {
        const { sombres } = vignettesTropSombres(doc, pageRules(doc, { [ACCUEIL]: `${src}\n.project-title p { color: ${couleur}; }\n` }));
        assert.deepEqual(sombres, ['THREE.JS · WEBGL', 'PYTHON · OLLAMA', 'PHP · WORDPRESS', 'PYTHON · FLASK'].flatMap(t => LARGEURS.map(w => `<p> « ${t} », ${w} px : ${couleur}, plus sombre que #b6c0cd`)));
    }
});

test('témoin : lien sans couleur à lui (bleu du navigateur) signalé ; fond opaque sous le texte, plus rien à signaler ; fond en dégradé, erreur', () => {
    assert.deepEqual(avec('index.html', ACCUEIL, s => s.replace(/(\.sec-head a \{[^}]*?)\s*color: #a8b2c0;[^\n]*/, '$1')),
        ['<div.sec-head> > <a> « TOUT VOIR » : <a> sans couleur déclarée (couleur par défaut du navigateur)']);
    // Dates en --accent, mais la frise sur --surface : 4,60:1, rien à dire.
    assert.deepEqual(avec('index.html', ACCUEIL, '.timeline-date { color: var(--accent); } .timeline { background: var(--surface); }'), []);
    assert.throws(() => avec('index.html', ACCUEIL, '.timeline { background: linear-gradient(#14171c, #1c2027); }'), /fond non géré sur <div\.timeline>/);
});

test('témoin : texte en --dim sur --surface dans une carte opaque à 4,54:1, rien à signaler ; le même sur --line-2, signalé « sur son fond »', () => {
    assert.deepEqual(avec('contact.html', 'assets/css/contact.css', '.side-card p { color: var(--dim); }'), []);
    assert.deepEqual(avec('contact.html', 'assets/css/contact.css', '.side-card { background: var(--line-2); } .side-card .lab { color: var(--dim); }').slice(0, 1),
        ['<div.side-card> > <p.lab> « En alternance » : var(--dim) à 2.82:1 sur son fond (seuil 4.5)']);
});
