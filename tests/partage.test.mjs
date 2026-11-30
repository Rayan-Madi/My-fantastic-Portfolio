import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, parseHTML, all, byTag, readBytes, readText } from './helpers/html.mjs';
import { jetons } from './helpers/css.mjs';
import { rgb, luminance } from './helpers/couleurs.mjs';
import { fauxPng, pngPixels } from './helpers/png.mjs';
import { HAUTEUR, LARGEUR, gabarit, jetons as jetonsDeLOutil, main } from '../tools/banniere.mjs';

/* Spec 5.5 : favicon.svg et og-banner.png refaits avec l'identité actuelle,
   accent rose sur fond sombre ; ils gardaient l'ancienne identité violette.
   Couleurs de référence : les jetons de base.css. */

/* ─── Icône ────────────────────────────────────────────────
   Le carré d'accent du logo (.logo::before) sur une tuile --bg : seules
   ces deux couleurs, l'accent présent, pas de texte (illisible en 16 px).
   L'icône de la page 404, en data: (page autonome), est le même dessin. */
export function ecartsIcone(svg, j = jetons()) {
    const doc = parseHTML(svg), [racine] = byTag(doc, 'svg');
    if (!racine) return ['pas de <svg>'];
    const out = [], permises = [j['--bg'], j['--accent']];
    if (racine.attrs.viewbox !== '0 0 64 64') out.push(`viewBox ${racine.attrs.viewbox}`);
    const couleurs = all(doc, n => n.attrs.fill !== undefined).map(n => n.attrs.fill.toLowerCase());
    for (const c of couleurs) if (!permises.includes(c)) out.push(`couleur ${c} hors de l'identité (${permises.join(', ')})`);
    if (!couleurs.includes(j['--accent'])) out.push(`accent ${j['--accent']} absent`);
    if (byTag(doc, 'text').length) out.push('texte dans l\'icône');
    return out;
}
const icone404 = () => decodeURIComponent(byTag(loadPage('404.html'), 'link').find(l => l.attrs.rel === 'icon').attrs.href.replace(/^data:image\/svg\+xml,/, ''));
const forme = svg => svg.replace(/'/g, '"').replace(/>\s+</g, '><').trim();

test('favicon.svg : carré d\'accent sur fond sombre, aux couleurs de base.css, sans texte', () => {
    assert.deepEqual(ecartsIcone(readText('assets/img/favicon.svg')), []);
});

test('404.html : son icône en data: est le dessin de favicon.svg', () => {
    assert.equal(forme(icone404()), forme(readText('assets/img/favicon.svg')));
});

test('témoin : l\'ancienne icône violette « </> » est signalée', () => {
    const ancienne = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#131030"/><text x="32" y="43" fill="#cd94cb">&lt;/&gt;</text></svg>';
    assert.deepEqual(ecartsIcone(ancienne), [
        'couleur #131030 hors de l\'identité (#14171c, #f5436f)',
        'couleur #cd94cb hors de l\'identité (#14171c, #f5436f)',
        'accent #f5436f absent',
        'texte dans l\'icône'
    ]);
});

/* ─── Bannière ─────────────────────────────────────────────
   Pixels lus un sur deux dans chaque sens : 1200 x 630 ; 85 % au moins
   sombres (luminance sous 0,05) ; 0,2 % au moins à l'accent (à 40 près,
   distance dans l'espace RVB) ; moins de 1 % de violets (bleu au-dessus du
   rouge et du vert de plus de 20, l'ancien fond #131030 en est) ; coins
   du bas sur --bg (à 8 près). */
const loin = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export function ecartsBanniere(buf, j = jetons()) {
    let img;
    try { img = pngPixels(buf); } catch (e) { return [e.message]; }
    const out = [], accent = rgb(j['--accent']), fond = rgb(j['--bg']);
    if (img.width !== 1200 || img.height !== 630) out.push(`${img.width}x${img.height}, attendu 1200x630`);
    let n = 0, sombres = 0, accents = 0, violets = 0;
    for (let y = 0; y < img.height; y += 2) {
        for (let x = 0; x < img.width; x += 2) {
            const c = img.rgb(x, y);
            n++;
            if (luminance(c) < 0.05) sombres++;
            if (loin(c, accent) <= 40) accents++;
            if (c[2] - Math.max(c[0], c[1]) > 20) violets++;
        }
    }
    const pc = k => (100 * k / n).toFixed(1);
    if (sombres / n < 0.85) out.push(`${pc(sombres)} % de pixels sombres, 85 % au moins attendus`);
    if (accents / n < 0.002) out.push(`${(100 * accents / n).toFixed(2)} % de pixels à l'accent ${j['--accent']}, 0,2 % au moins attendus`);
    if (violets / n >= 0.01) out.push(`${pc(violets)} % de pixels violets (ancienne identité)`);
    for (const [x, y] of [[0, img.height - 1], [img.width - 1, img.height - 1]]) {
        if (loin(img.rgb(x, y), fond) > 8) out.push(`coin (${x}, ${y}) en rgb(${img.rgb(x, y).join(', ')}), pas sur le fond ${j['--bg']}`);
    }
    return out;
}

test('og-banner.png : 1200x630, fond sombre, accent rose, plus de violet', () => {
    assert.deepEqual(ecartsBanniere(readBytes('assets/img/og-banner.png')), []);
});

test('témoin : bannière violette signalée ; fond --bg et bande d\'accent acceptés', () => {
    assert.deepEqual(ecartsBanniere(fauxPng(1200, 630, () => [19, 16, 48])), [
        '0.00 % de pixels à l\'accent #f5436f, 0,2 % au moins attendus',
        '100.0 % de pixels violets (ancienne identité)',
        'coin (0, 629) en rgb(19, 16, 48), pas sur le fond #14171c',
        'coin (1199, 629) en rgb(19, 16, 48), pas sur le fond #14171c'
    ]);
    assert.deepEqual(ecartsBanniere(fauxPng(1200, 630, (x, y) => y >= 300 && y < 310 ? [245, 67, 111] : [20, 23, 28])), []);
    assert.deepEqual(ecartsBanniere(Buffer.from('pas une image')), ['pas un PNG']);
});

/* ─── Outil de la bannière (tools/banniere.mjs) ────────────
   Couleurs lues dans base.css comme les tests les lisent, gabarit aux
   textes du premier écran (spec 5.1), polices du site, sans tiret
   cadratin. L'outil est lancé à la main (il charge Space Grotesk sur
   Google Fonts) ; son résultat est jugé par le test de og-banner.png. */
test('outil de la bannière : jetons de base.css lus comme par les tests', () => {
    assert.deepEqual(jetonsDeLOutil(readText('assets/css/base.css')), jetons());
});

test('outil de la bannière : gabarit 1200x630 aux couleurs et aux textes du site', () => {
    const j = jetons(), html = gabarit(j);
    assert.deepEqual([LARGEUR, HAUTEUR], [1200, 630]);
    for (const k of ['--bg', '--text', '--muted', '--dim', '--accent', '--orange']) assert.ok(html.includes(j[k]), `${k} absent du gabarit`);
    for (const t of ['Rayan Madi · Développeur full-stack', 'Je construis des applications <em>qui tiennent.</em>',
        'En alternance chez Maestro Media · Paris', 'madirayanportfolio.netlify.app', 'family=Space+Grotesk']) assert.ok(html.includes(t), t);
    assert.doesNotMatch(html, /\u2014/);
    assert.throws(() => gabarit({ ...j, '--accent': undefined }), /--accent absent/);
});

test('outil de la bannière : cible autre qu\'un .png ou argument en trop, le mode d\'emploi, Edge pas lancé', async () => {
    const lancer = () => { throw new Error('Edge lancé'); };
    for (const args of [['x.webp'], ['a.png', 'b.png']]) {
        await assert.rejects(main(args, { lancer }), /usage : node tools\/banniere\.mjs/, args.join(' '));
    }
});
