import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { parseMarkdown, inline } from './helpers/markdown.mjs';
import { PAGES, ROOT, EXTERNAL, parseHTML, loadPage, brokenRefs, localRefs, byTag, text, readText, fileExists, idsInFile } from './helpers/html.mjs';

const pages = [...PAGES, ...(fileExists('404.html') ? ['404.html'] : [])];

for (const page of pages) {
    test(`${page} : chaque lien local, fragment et média existe`, () => {
        assert.deepEqual(brokenRefs(page, loadPage(page)), []);
    });
    test(`${page} : chaque import des scripts module existe`, () => {
        for (const s of byTag(loadPage(page), 'script').filter(s => s.attrs.type === 'module')) {
            for (const [, path] of text(s).matchAll(/from\s+'\.\/([^']+)'/g)) assert.ok(fileExists(path), path);
        }
    });
}

/* Revue finale du lot 3 : une ancre de la page courante s'écrit « #x ».
   Écrite « index.html#x » sur l'accueil, elle désigne une autre adresse que
   « / », l'adresse canonique du site : au clic, le navigateur chargeait un
   autre document (page rechargée du haut, galaxie réinitialisée, barre
   d'adresse en /index.html) avant de défiler. Mesuré dans Edge : depuis
   « / », nouveau document ; depuis /index.html, simple défilement. Vaut
   pour chaque page et pour chaque façon de se nommer soi-même (« ./ »,
   « / », racine du site pour l'accueil). */
export function ancresParSonNom(page, doc = loadPage(page)) {
    // Chemin avant le « # », sans « ./ » ni « / » en tête : « / » et « ./ »
    // (chemin vide une fois nettoyé) sont la racine du site, donc l'accueil.
    const chemin = href => href.split('#')[0].replace(/^\.?\//, '');
    const soi = new Set([page, ...(page === 'index.html' ? [''] : [])]);
    return localRefs(doc).filter(r => r.attr === 'href' && r.value.includes('#') && r.value.split('#')[0] !== '' && soi.has(chemin(r.value)))
        .map(r => r.value);
}

for (const page of PAGES) {
    test(`${page} : une ancre de la page elle-même s'écrit « #x », sans le nom de la page (sinon le navigateur recharge)`, () => {
        assert.deepEqual(ancresParSonNom(page), []);
    });
}

test('témoin : ancre de l\'accueil écrite index.html#parcours, ./index.html#parcours, /#parcours ou ./#parcours, signalée ; vers une autre page, ou #parcours seul, non', () => {
    const src = readText('index.html');
    const avec = href => {
        const casse = src.replace('class="nav-status" href="#parcours"', `class="nav-status" href="${href}"`);
        assert.notEqual(casse, src, 'le défaut doit modifier la page');
        return ancresParSonNom('index.html', parseHTML(casse));
    };
    for (const href of ['index.html#parcours', './index.html#parcours', '/index.html#parcours', '/#parcours', './#parcours']) assert.deepEqual(avec(href), [href]);
    assert.deepEqual(avec('mesprojets.html#sniper'), []);
    assert.deepEqual(ancresParSonNom('mesprojets.html', parseHTML('<a href="mesprojets.html#battle">x</a><a href="index.html#parcours">y</a><a href="#femed">z</a>')), ['mesprojets.html#battle']);
});

// Prototypes (non publiés, ouverts depuis proto/) : leurs liens relatifs
// partent de proto/. Un lien absolu (« / ») y serait lu depuis proto/ et
// signalé à tort : un échec bruyant, jamais un oubli muet.
const protoBroken = (file, src = readText(`proto/${file}`)) =>
    brokenRefs(file, parseHTML(src), rel => fileExists(`proto/${rel}`), rel => idsInFile(`proto/${rel}`));

for (const file of readdirSync(new URL('proto/', ROOT)).filter(f => f.endsWith('.html'))) {
    test(`proto/${file} : chaque lien local, fragment et média existe`, () => {
        assert.deepEqual(protoBroken(file), []);
    });
}

test('témoin : prototype remis sur l\'ancien CV supprimé, le lien est signalé', () => {
    const src = readText('proto/accueil.html');
    const old = '../assets/cv/CV-Rayan-Madi.pdf';
    assert.equal(src.split('../assets/cv/Rayan-Madi-CV-alternance.pdf').length, 2);
    assert.deepEqual(protoBroken('accueil.html', src.replace('../assets/cv/Rayan-Madi-CV-alternance.pdf', old)), [old]);
});

test('assets/js : chaque import relatif existe', () => {
    for (const file of readdirSync(new URL('assets/js/', ROOT)).filter(f => f.endsWith('.js'))) {
        for (const [, path] of readText(`assets/js/${file}`).matchAll(/from\s+'(\.{1,2}\/[^']+)'/g)) {
            const target = new URL(path, new URL(`assets/js/${file}`, ROOT));
            assert.ok(fileExists(target.href.slice(ROOT.href.length)), `${file} → ${path}`);
        }
    }
});

/* ─── Médias : aucun fichier laissé sans usage ─────────────
   Un média remplacé (sniper.jpg à la tâche 6) doit quitter le dépôt :
   resté là, il est encore publié et rien ne dit qu'il ne sert plus.
   Usages lus là où ils sont pris : liens des pages, publiées et
   prototypes (relatifs à leur dossier), balises meta vers le site
   (og:image), chemins écrits dans les scripts (relatifs à la page),
   url() des feuilles de style (relatifs à la feuille) et images du
   README. */
const SITE = 'https://madirayanportfolio.netlify.app/';
const MEDIAS = ['assets/img/', 'assets/video/'];
const dossier = rel => readdirSync(new URL(rel, ROOT)).map(f => rel + f);
const pagesDuDepot = () => [...pages, ...dossier('proto/').filter(f => f.endsWith('.html'))];

// Chemins depuis la racine que le dépôt utilise ; `lire` laisse les témoins changer un fichier.
export function usages(lire = readText) {
    const vus = new Set();
    const noter = (valeur, depuis) => {
        if (valeur.startsWith(SITE)) valeur = `/${valeur.slice(SITE.length)}`;
        else if (EXTERNAL.test(valeur)) return;
        const u = valeur.startsWith('/') ? new URL(valeur.slice(1), ROOT) : new URL(valeur, new URL(depuis, ROOT));
        vus.add(u.href.split(/[?#]/)[0].slice(ROOT.href.length));
    };
    for (const page of pagesDuDepot()) {
        const doc = parseHTML(lire(page));
        for (const { value } of localRefs(doc)) noter(value, page);
        for (const m of byTag(doc, 'meta')) if (m.attrs.content?.startsWith(SITE)) noter(m.attrs.content, page);
    }
    for (const js of dossier('assets/js/').filter(f => f.endsWith('.js'))) {
        for (const [chemin] of lire(js).matchAll(/assets\/(?:img|video)\/[\w.-]+/g)) noter(chemin, 'index.html');
    }
    for (const css of dossier('assets/css/').filter(f => f.endsWith('.css'))) {
        for (const [, chemin] of lire(css).matchAll(/url\(\s*["']?([^"')]+)/g)) noter(chemin.trim(), css);
    }
    for (const bloc of parseMarkdown(lire('README.md')).filter(b => b.type === 'text')) {
        for (const { src } of inline(bloc.text).images) noter(src, 'README.md');
    }
    return vus;
}

/* Médias des dossiers, par leur extension : Thumbs.db, .DS_Store ou
   desktop.ini (que .gitignore écarte déjà) ne sont pas des médias, et un
   sous-dossier non plus. */
const MEDIA = /\.(webp|png|jpe?g|gif|svg|avif|ico|mp4|webm|ogv|mov|vtt)$/i;
export const medias = (fichiers = MEDIAS.flatMap(dossier)) => fichiers.filter(f => MEDIA.test(f));

export function mediasSansUsage(lire = readText, fichiers = medias()) {
    const vus = usages(lire);
    return fichiers.filter(f => !vus.has(f));
}

test('assets/img et assets/video : chaque média sert à une page, un script, une feuille de style ou au README', () => {
    assert.deepEqual(mediasSansUsage(), []);
});

// Témoins : `lire` rend le fichier changé par `edits[fichier]`, les autres tels quels.
const avec = edits => rel => (edits[rel] ?? (s => s))(readText(rel));
const ogRetiree = s => s.replace(/<meta property="og:image"[^>]*>/, '');
const sansOg = Object.fromEntries(pages.filter(p => readText(p).includes('og:image')).map(p => [p, ogRetiree]));
const sansApercu = { 'README.md': s => s.replace('![Aperçu du portfolio](assets/img/og-banner.png)', '') };

// Nom inventé : le témoin ne dépend pas de ce que le dépôt cite aujourd'hui.
test('témoin : ancienne vignette laissée dans le dossier, elle est signalée', () => {
    assert.deepEqual(mediasSansUsage(readText, [...medias(), 'assets/img/ancienne-vignette.jpg']), ['assets/img/ancienne-vignette.jpg']);
});

test('témoin : fichiers système et sous-dossier dans assets/img, pas pris pour des médias', () => {
    assert.deepEqual(medias(['assets/img/Thumbs.db', 'assets/img/.DS_Store', 'assets/img/desktop.ini', 'assets/img/brouillons', 'assets/img/a.webp', 'assets/video/b.MP4']),
        ['assets/img/a.webp', 'assets/video/b.MP4']);
});

test('témoin : pages revenues à sniper.jpg, sniper.webp est signalé sans usage', () => {
    const versJpg = s => s.replaceAll('sniper.webp', 'sniper.jpg');
    assert.deepEqual(mediasSansUsage(avec({ 'index.html': versJpg, 'mesprojets.html': versJpg, 'proto/accueil.html': versJpg })),
        ['assets/img/sniper.webp']);
});

test('témoin : og:image retirée des pages et aperçu retiré du README, og-banner.png est signalé', () => {
    assert.deepEqual(mediasSansUsage(avec({ ...sansOg, ...sansApercu })), ['assets/img/og-banner.png']);
});

test('contre-témoin : og-banner.png gardé par og:image seule, ou par le README seul', () => {
    assert.deepEqual(mediasSansUsage(avec(sansApercu)), []);
    assert.deepEqual(mediasSansUsage(avec(sansOg)), []);
});

// Sous-titres (.vtt, revue finale du lot 2) : des médias comme les vidéos,
// gardés par le data-captions du bouton de démo.
test('sous-titres : un .vtt de assets/video est un média, aithan.vtt sert, un ancien .vtt est signalé', () => {
    assert.deepEqual(medias(['assets/video/a.vtt', 'assets/video/b.VTT']), ['assets/video/a.vtt', 'assets/video/b.VTT']);
    assert.ok(medias().includes('assets/video/aithan.vtt'), 'aithan.vtt absent des médias du dépôt');
    assert.deepEqual(mediasSansUsage(readText, ['assets/video/aithan.vtt', 'assets/video/ancienne-piste.vtt']), ['assets/video/ancienne-piste.vtt']);
});

/* Liens vers un autre site (http, https) : ouverts dans un nouvel onglet,
   avec rel="noopener" (la page ouverte ne peut pas piloter celle du site).
   Témoin manquant relevé à la revue finale du lot 2. mailto: et tel: ne
   sont pas concernés, ni le site lui-même en adresse absolue (le lien de
   retour de la page 404). `lire` laisse le témoin changer une page. */
export function liensExternesSansOnglet(lire = readText) {
    return pages.flatMap(page => byTag(parseHTML(lire(page)), 'a')
        .filter(a => /^https?:/i.test(a.attrs.href ?? '') && !a.attrs.href.startsWith(SITE))
        .filter(a => a.attrs.target !== '_blank' || !(a.attrs.rel ?? '').split(/\s+/).includes('noopener'))
        .map(a => `${page} : ${a.attrs.href} (target=${a.attrs.target}, rel=${a.attrs.rel})`));
}

test('liens externes des pages : target="_blank" et rel avec noopener', () => {
    assert.deepEqual(liensExternesSansOnglet(), []);
});

test('témoin : lien LinkedIn du pied de page ouvert sur place, lien GitHub sans noopener, signalés', () => {
    const lire = f => f === 'index.html' ? readText(f)
        .replace('<a href="https://www.linkedin.com/in/rayan-madi-/" target="_blank" rel="noopener">LinkedIn</a>', '<a href="https://www.linkedin.com/in/rayan-madi-/">LinkedIn</a>')
        .replace('<a href="https://github.com/Rayan-Madi" target="_blank" rel="noopener">GitHub</a>', '<a href="https://github.com/Rayan-Madi" target="_blank" rel="external">GitHub</a>') : readText(f);
    assert.deepEqual(liensExternesSansOnglet(lire), [
        'index.html : https://www.linkedin.com/in/rayan-madi-/ (target=undefined, rel=undefined)',
        'index.html : https://github.com/Rayan-Madi (target=_blank, rel=external)'
    ]);
});
