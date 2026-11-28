import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readText, parseHTML, byClass } from './helpers/html.mjs';
import { loadCSS, rulesFor } from './helpers/css.mjs';
import { specificity, cascaded } from './helpers/cascade.mjs';
import { rgb, contraste } from './helpers/couleurs.mjs';

const CSS = 'assets/css/dedale.css';
const regles = loadCSS(CSS);
const ETROIT = '(max-width: 720px)', REDUIT = 'prefers-reduced-motion: reduce';
const d = (sel, prop, media = null) => rulesFor(regles, sel, { media })[0]?.decls[prop];
const racine = loadCSS('assets/css/base.css').find(r => r.selectors.includes(':root')).decls;
// Taille en px lue dans font-size ou dans le raccourci font (la graisse n'en est pas une).
const taillePx = decls => Number((decls['font-size'] ?? decls.font ?? '').match(/(\d+(?:\.\d+)?)px/)?.[1] ?? NaN);
const secondes = v => { const m = /(-?\d*\.?\d+)(m?s)\b/.exec(v ?? ''); return m ? Number(m[1]) / (m[2] === 'ms' ? 1000 : 1) : NaN; };
// Les quatre nombres de la courbe d'une transition : cubic-bezier() écrit, ou var(--ease) lu dans base.css.
const courbe = v => /cubic-bezier\(([^)]+)\)/.exec((v ?? '').replace('var(--ease)', racine['--ease']))?.[1].split(',').map(Number);
// DOM du contrat réduit à ce que le placement lit ; valeur gagnante d'une propriété par la cascade, à une largeur d'écran.
const contrat = attrs => parseHTML(`<div class="dedale" ${attrs}><div class="dedale-boite"><div class="dedale-bulle"></div><button class="dedale-robot"><svg class="dedale-marqueur"></svg></button></div></div>`);
const gagne = (doc, classe, prop, width) => cascaded(regles, byClass(doc, classe)[0], prop, { width });
// Longueur en px, et rien d'autre : parseFloat seul compterait 14vh ou 14 % pour 14 px dans un calcul.
const px = (valeur, quoi) => { assert.match(valeur ?? '', /^-?\d+(\.\d+)?px$/, `${quoi} : « ${valeur} », des px attendus`); return parseFloat(valeur); };

test('sprite 14 × 16 : échelle 4 sur ordinateur (56 × 64), 3 sous 720 px (42 × 48)', () => {
    assert.deepEqual([d('.dedale', '--s'), d('.dedale', '--u')], ['56px', '4px']);
    assert.deepEqual([d('.dedale', '--s', ETROIT), d('.dedale', '--u', ETROIT)], ['42px', '3px']);
    for (const m of [null, ETROIT]) assert.equal(parseFloat(d('.dedale', '--s', m)), 14 * parseFloat(d('.dedale', '--u', m)));
    assert.deepEqual([d('.dedale-robot', 'width'), d('.dedale-robot', 'height')], ['var(--s)', 'calc(16 * var(--u))']);
    assert.deepEqual([d('.dedale-marqueur', 'width'), d('.dedale-marqueur', 'height')], ['calc(4 * var(--u))', 'calc(6 * var(--u))']);
});

test('couleurs : corps --muted, visière --line, yeux --cyan, antenne et cœur --accent, rien en dur', () => {
    assert.equal(d('.dedale-sprite', 'fill'), 'var(--muted)');
    assert.equal(d('.dd-v', 'fill'), 'var(--line)');
    assert.equal(d('.dd-yeux', 'fill'), 'var(--cyan)');
    assert.equal(d('.dd-ant', 'fill'), 'var(--accent)');
    assert.equal(d('.dd-coeur', 'fill'), 'var(--accent)');
    assert.deepEqual([racine['--muted'], racine['--line'], racine['--cyan']], ['#8b95a3', '#2a3038', '#35d6e8']);
});

test('marqueur : jaune #f5c542, 11:1 au moins sur le fond ; « ! », « ? » ou rien selon data-m', () => {
    assert.equal(d('.dedale-marqueur', 'fill'), '#f5c542');
    assert.ok(contraste(rgb('#f5c542'), rgb(racine['--bg'])) >= 11);
    assert.equal(d('.dedale-marqueur g', 'display'), 'none');
    assert.equal(d('.dedale[data-m="!"] .dd-ex', 'display'), 'inline');
    assert.equal(d('.dedale[data-m="?"] .dd-qu', 'display'), 'inline');
    assert.equal(d('.dedale:not([data-etat="repos"]) .dedale-marqueur', 'display'), 'none', 'caché bulle ouverte');
});

test('marqueur au-dessus de la tête, centré ; au quart gauche quand Dédale est à moitié rentré, où il tient en entier', () => {
    for (const width of [375, 1024]) {
        const lu = attrs => { const doc = contrat(attrs); return p => gagne(doc, 'dedale-marqueur', p, width); };
        const repos = lu('data-etat="repos"'), rentre = lu('data-etat="repos" data-rentre');
        assert.deepEqual([repos('position'), repos('bottom')], ['absolute', 'calc(100% + var(--u))'], 'un pixel de sprite au-dessus de la tête');
        assert.deepEqual([repos('left'), repos('transform')], ['50%', 'translateX(-50%)'], 'centré sur le robot');
        assert.deepEqual([rentre('left'), rentre('bottom'), rentre('transform')], ['25%', 'calc(100% + var(--u))', 'translateX(-50%)']);
        // Rentré, le robot glisse de 50 % : seule sa moitié gauche reste à l'écran. Le marqueur (4 pixels sur 14, centré sur left) doit y tenir.
        const centre = parseFloat(rentre('left')), demi = 4 / 14 * 100 / 2;
        assert.ok(centre - demi >= 0 && centre + demi <= 50, `marqueur de ${centre - demi} % à ${centre + demi} % du robot`);
    }
});

test('empilement : au-dessus du contenu, sous la barre de navigation (z-index 30)', () => {
    const barre = Number(rulesFor(loadCSS('assets/css/base.css'), 'header', { media: null }).find(r => r.decls['z-index']).decls['z-index']);
    assert.equal(barre, 30);
    const z = Number(d('.dedale', 'z-index'));
    assert.ok(z > 3 && z < barre, `z-index ${z}`);
});

test('effacé et masqué : display none, quoi que pose le reste de la feuille', () => {
    assert.equal(d('.dedale[data-efface]', 'display'), 'none !important');
    assert.equal(d('.dedale [hidden]', 'display'), 'none !important');
});

test('durées : marche 400 ms, sortie par le bord 200 ms au plus, ressort en 150 ms ; chacun sur une courbe, jamais à vitesse constante', () => {
    assert.equal(secondes(d('.dedale-boite', 'transition')), .4);
    assert.ok(secondes(d('.dedale[data-sortie] .dedale-boite', 'transition')) <= .2);
    assert.equal(d('.dedale[data-sortie] .dedale-boite', 'transform'), 'translateX(100vw)');
    assert.equal(secondes(d('.dedale-robot', 'transition')), .15);
    assert.match(racine['--ease'], /^cubic-bezier\(/);
    for (const sel of ['.dedale-boite', '.dedale[data-sortie] .dedale-boite', '.dedale-robot']) {
        const t = d(sel, 'transition') ?? '', c = courbe(t);
        assert.doesNotMatch(t, /linear/, `${sel} : ${t}`);
        // Une courbe sur la diagonale (x1 = y1, x2 = y2) est une vitesse constante déguisée.
        assert.ok(c?.length === 4 && c.every(Number.isFinite) && !(c[0] === c[1] && c[2] === c[3]), `${sel} : ${t}`);
    }
});

test('sortie par le bord : à côté d\'une cible, la boîte qui part est rognée par la racine, sans défilement horizontal', () => {
    // Mode « cote » : boîte en coordonnées du document. Translatée de 100vw, elle élargirait la page (8.2) ;
    // la racine, large comme la page et de hauteur nulle, rogne ce qui dépasse en largeur seulement.
    assert.equal(d('.dedale[data-mode="cote"] .dedale-boite', 'position'), 'absolute');
    assert.deepEqual([d('.dedale', 'position'), d('.dedale', 'left'), d('.dedale', 'width'), d('.dedale', 'overflow-x')], ['absolute', '0', '100%', 'clip']);
    assert.deepEqual([d('.dedale', 'overflow'), d('.dedale', 'overflow-y'), d('.dedale', 'height')], [undefined, undefined, undefined], 'rien de rogné en hauteur');
});

test('rangé en bas de la fenêtre (mode bas, 6.5) : boîte en position fixe, à 8 px du bord droit et du bas, à toute largeur', () => {
    for (const width of [1440, 1024, 721, 720, 375]) {
        const doc = contrat('data-etat="visite" data-mode="bas"'), v = prop => gagne(doc, 'dedale-boite', prop, width);
        // left ou top posés en plus : la boîte quitterait le coin bas droit.
        assert.deepEqual([v('position'), v('right'), v('bottom'), v('left'), v('top')], ['fixed', '8px', '8px', undefined, undefined], `à ${width} px`);
    }
});

test('bulle au-dessus du robot (mode bas, et toujours sous 720 px) : elle reste sous la barre, à 8 px au moins', () => {
    // Le bas de la bulle est au-dessus du bas de l'écran de : bas de la boîte + robot (16 pixels de sprite) + écart.
    // Sa hauteur est bornée à 100vh - barre - retrait : le retrait doit couvrir cette somme, plus 8 px sous la barre (6.5).
    for (const [mode, width] of [['bas', 1024], ['bas', 721], ['bas', 720], ['bas', 375], ['repos', 375]]) {
        const doc = contrat(`data-etat="visite" data-mode="${mode}"`), v = (classe, prop) => gagne(doc, classe, prop, width), ou = `${mode} à ${width} px`;
        assert.deepEqual([v('dedale-boite', 'position'), v('dedale-bulle', 'top'), v('dedale-bulle', 'overflow')], ['fixed', 'auto', 'auto'], ou);
        const ecart = Number(/^calc\(100% \+ (\d+)px\)$/.exec(v('dedale-bulle', 'bottom'))?.[1] ?? NaN);
        const retrait = Number(/^calc\(100vh - var\(--header-h\) - (\d+)px\)$/.exec(v('dedale-bulle', 'max-height'))?.[1] ?? NaN);
        // Somme de px : chaque terme est exigé en px avant d'être compté.
        const sous = px(v('dedale-boite', 'bottom'), `${ou}, bottom de la boîte`) + 16 * px(v('dedale', '--u'), `${ou}, --u`) + ecart;
        assert.ok(retrait >= sous + 8, `${ou} : ${retrait} px retirés à la hauteur pour ${sous} px sous la bulle`);
    }
});

test('bulle à côté du robot (repos et à côté d\'une cible, au-dessus de 720 px) : vers l\'intérieur, décalée par --bulle-y, bornée entre la barre et le bas de l\'écran', () => {
    // placerBulle (dedale.js) la tient à 8 px sous la barre et à 8 px du bas de l'écran : sa hauteur doit laisser ces 16 px, le reste défile dedans.
    for (const [mode, etat, width] of [['repos', 'questions', 1024], ['repos', 'questions', 721], ['cote', 'visite', 1024], ['cote', 'visite', 721]]) {
        const doc = contrat(`data-etat="${etat}" data-mode="${mode}"`), v = prop => gagne(doc, 'dedale-bulle', prop, width), ou = `${mode} à ${width} px`;
        // À gauche du robot, lui-même au bord droit : vers l'intérieur. Un left l'emporterait sur right, un bottom étirerait la bulle.
        assert.deepEqual([v('position'), v('right'), v('left'), v('bottom')], ['absolute', 'calc(100% + 12px)', undefined, undefined], ou);
        assert.equal(v('top'), 'var(--bulle-y, 0px)', `${ou} : décalage vertical posé par le script`);
        const retrait = Number(/^calc\(100vh - var\(--header-h\) - (\d+)px\)$/.exec(v('max-height'))?.[1] ?? NaN);
        assert.ok(retrait >= 16, `${ou} : max-height ${v('max-height')}`);
        assert.equal(v('overflow'), 'auto', ou);
    }
});

test('repos : bord droit dans la marge, tiers bas de 600 à 1200 px de haut, en bas à droite sous 720 px', () => {
    assert.match(d('.dedale-boite', 'right'), /var\(--marge/);
    assert.match(d('.dedale-boite', 'bottom'), /^\d+(\.\d+)?vh$/);
    const vh = parseFloat(d('.dedale-boite', 'bottom'));
    // Haut du marqueur : 64 px de robot, 4 px d'écart, 24 px de marqueur.
    for (const h of [600, 800, 1200]) assert.ok(h - h * vh / 100 - 92 >= h * 2 / 3, `${h} px de haut`);
    assert.equal(d('.dedale-boite', 'bottom', ETROIT), '8px');
    assert.equal(d('.dedale[data-rentre][data-etat="repos"] .dedale-robot:not(:hover):not(:focus-visible)', 'transform'), 'translateX(50%)');
});

test('languette : 18 px visibles au bord droit, zone de clic de 22 px', () => {
    assert.deepEqual([d('.dedale-languette', 'right'), d('.dedale-languette', 'width')], ['0', '22px']);
    assert.equal(d('.dedale-languette::before', 'inset'), '0 0 0 4px', '22 - 4 = 18 px visibles');
});

test('cibles de clic de 44 px au moins dans la bulle', () => {
    assert.equal(d('.dedale-choix > *', 'min-height'), '44px');
    assert.deepEqual([d('.dedale-x', 'width'), d('.dedale-x', 'height')], ['44px', '44px']);
    assert.equal(d('.dedale-pied', 'min-height'), '44px');
});

test('croix : anneau de focus rentré dans le bouton, la bulle (overflow) ne le coupe pas', () => {
    // La croix touche le coin de la bulle, qui coupe ce qui dépasse : l'anneau du site (base.css) y perdrait deux côtés.
    assert.deepEqual([d('.dedale-bulle', 'overflow'), d('.dedale-x', 'top'), d('.dedale-x', 'right')], ['auto', '0', '0']);
    const anneau = rulesFor(loadCSS('assets/css/base.css'), ':focus-visible', { media: null })[0].decls.outline;
    const epaisseur = px(anneau.split(' ')[0], 'épaisseur de l\'anneau du site'), decalage = px(d('.dedale-x:focus-visible', 'outline-offset'), 'outline-offset de la croix');
    assert.equal(epaisseur, 2, anneau);
    assert.ok(decalage <= -epaisseur, `outline-offset ${decalage}px pour un anneau de ${epaisseur}px`);
});

test('bulle sans compteur ni texte (questions) : le premier choix commence sous la croix', () => {
    // Vides, compteur et texte sont retirés : sans marge, la croix recouvrirait le coin du premier choix et prendrait ses clics.
    assert.deepEqual([d('.dedale-compteur:empty', 'display'), d('.dedale-texte:empty', 'display')], ['none', 'none']);
    const haut = px(d('.dedale-bulle', 'padding')?.split(' ')[0], 'padding haut de la bulle'), marge = px(d('.dedale-texte:empty + .dedale-choix', 'margin-top'), 'marge du premier choix');
    assert.ok(haut + marge >= px(d('.dedale-x', 'height'), 'hauteur de la croix'), `${haut}px de padding + ${marge}px de marge sous une croix de ${d('.dedale-x', 'height')}`);
});

test('pixel art, un seul style : chaque animation en steps(), ni flou ni lueur, ombre dure seulement', () => {
    const animees = regles.filter(r => r.decls.animation && !r.at.some(a => a.includes(REDUIT)));
    assert.ok(animees.length >= 6, `${animees.length} animations`);
    for (const r of animees) assert.match(r.decls.animation, /steps\(/, r.selectors.join(', '));
    assert.doesNotMatch(readText(CSS), /blur\(|backdrop-filter|text-shadow|drop-shadow|border-radius/);
    for (const r of regles.filter(r => r.decls['box-shadow'])) assert.match(r.decls['box-shadow'], /^-?\d+px -?\d+px 0 /, r.selectors.join(', '));
});

test('images du sprite (6.3) : balancement, clignement, deux images de marche, parole, « +1 XP », chacune avec ses images clés', () => {
    // Sélecteur animé : nom de l'animation et propriété que ses images clés changent.
    const IMAGES = {
        '.dd-haut': ['dd-balance', 'transform'],
        '.dd-yeux': ['dd-cligne', 'transform'],
        '.dedale[data-marche] .dd-jg': ['dd-pas', 'transform'],
        '.dedale[data-marche] .dd-jd': ['dd-pas', 'transform'],
        '.dedale[data-parle] .dd-ant': ['dd-parle', 'fill'],
        '.dedale-xp': ['dd-xp', 'transform']
    };
    for (const [sel, [nom, prop]] of Object.entries(IMAGES)) {
        assert.equal(d(sel, 'animation')?.split(' ')[0], nom, sel);
        // Sans son @keyframes, une animation ne joue rien alors que son nom reste lisible.
        const cles = regles.filter(r => r.at.includes(`@keyframes ${nom}`));
        assert.ok(cles.some(r => r.decls[prop] && r.decls[prop] !== 'none'), `@keyframes ${nom} : une image clé qui change ${prop}`);
    }
    // Rien d'animé hors de cette liste, aucun @keyframes sans usage.
    const animees = regles.filter(r => r.decls.animation && !r.at.some(a => a.includes(REDUIT))).flatMap(r => r.selectors);
    assert.deepEqual(animees.sort(), Object.keys(IMAGES).sort());
    const blocs = new Set(regles.flatMap(r => r.at).filter(a => a.startsWith('@keyframes')));
    assert.deepEqual([...blocs].sort(), [...new Set(Object.values(IMAGES).map(([nom]) => `@keyframes ${nom}`))].sort());
    // Deux images de marche : même période, la jambe droite décalée d'une demi-période.
    const temps = v => [...(v ?? '').matchAll(/(-?\d*\.?\d+)s\b/g)].map(m => Number(m[1]));
    const [g, dr] = ['.dd-jg', '.dd-jd'].map(j => temps(d(`.dedale[data-marche] ${j}`, 'animation')));
    assert.deepEqual([g.length, dr[0], dr[1]], [1, g[0], -g[0] / 2], 'jambes en opposition');
});

test('textes à 11 px au moins, compteur en chiffres tabulaires', () => {
    const tailles = regles.filter(r => r.decls['font-size'] || r.decls.font).map(r => [r.selectors.join(', '), taillePx(r.decls)]);
    assert.ok(tailles.length >= 5);
    assert.deepEqual(tailles.filter(([, px]) => !(px >= 11)), []);
    assert.equal(d('.dedale-compteur', 'font-variant-numeric'), 'tabular-nums');
});

test('mouvement réduit : ni animation ni transition dans Dédale, regard figé', () => {
    const tout = rulesFor(regles, '.dedale *', { media: REDUIT })[0]?.decls;
    assert.deepEqual([tout?.animation, tout?.transition], ['none !important', 'none !important']);
    assert.equal(d('.dd-regard', 'transform', REDUIT), 'none !important');
});

test('contour de la cible en accent', () => {
    assert.equal(d('.dedale-cible', 'outline'), '2px solid var(--accent)');
});

test('syntaxe lisible par le helper de cascade : ni :has, ni :is, ni :where, blocs @ connus', () => {
    for (const r of regles) {
        for (const a of r.at) assert.match(a, /^@(media \((max-width: \d+px|prefers-reduced-motion: reduce)\)|keyframes [\w-]+)$/, a);
        if (r.at.some(a => a.startsWith('@keyframes'))) continue;
        for (const s of r.selectors) {
            // specificity() compte :has(.x) comme une pseudo-classe sans la refuser : refus par le nom.
            assert.doesNotMatch(s, /:(has|is|where)\(/i, s);
            assert.doesNotThrow(() => specificity(s), s);
        }
    }
});
