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
const base = loadCSS('assets/css/base.css');
const racine = base.find(r => r.selectors.includes(':root')).decls;
// Taille en px lue dans font-size ou dans le raccourci font (la graisse n'en est pas une).
const taillePx = decls => Number((decls['font-size'] ?? decls.font ?? '').match(/(\d+(?:\.\d+)?)px/)?.[1] ?? NaN);
const secondes = v => { const m = /(-?\d*\.?\d+)(m?s)\b/.exec(v ?? ''); return m ? Number(m[1]) / (m[2] === 'ms' ? 1000 : 1) : NaN; };
// Les quatre nombres de la courbe d'une transition : cubic-bezier() écrit, ou var(--ease) lu dans base.css.
const courbe = v => /cubic-bezier\(([^)]+)\)/.exec((v ?? '').replace('var(--ease)', racine['--ease']))?.[1].split(',').map(Number);
// DOM du contrat réduit à ce que ces tests lisent ; valeur gagnante d'une propriété par la cascade, à une largeur d'écran.
// masque : Dédale masqué, boîte retirée et languette montrée. Sans p.dedale-texte : une de ses règles porte :empty, que le helper
// de cascade refuse ; ses règles sont lues telles quelles.
const contrat = (attrs, masque = false) => parseHTML(`<div class="dedale" ${attrs}><div class="dedale-boite"${masque ? ' hidden' : ''}><div class="dedale-bulle"><button class="dedale-x"></button><div class="dedale-choix"><button class="dedale-principal"></button><button></button><a href="#"></a></div><button class="dedale-pied"></button></div><button class="dedale-robot"><svg class="dedale-marqueur"></svg></button></div><button class="dedale-languette"${masque ? '' : ' hidden'}><svg class="dedale-sprite"></svg></button><p class="dedale-annonce" aria-live="polite"></p></div>`);
const gagne = (doc, classe, prop, width) => cascaded(regles, byClass(doc, classe)[0], prop, { width });
// Longueur en px (ou 0 sans unité), et rien d'autre : parseFloat seul compterait 14vh ou 14 % pour 14 px dans un calcul.
const px = (valeur, quoi) => { assert.match(valeur ?? '', /^(0|-?\d+(\.\d+)?px)$/, `${quoi} : « ${valeur} », des px attendus`); return parseFloat(valeur); };
// Jetons de base.css à une largeur d'écran : la gouttière, et la marge droite de la colonne (.wrap centré, --wrap de large au plus),
// que le script pose dans --marge.
const gouttiere = width => {
    const g = /^clamp\((\d+)px, ([\d.]+)vw, (\d+)px\)$/.exec(racine['--gut'])?.slice(1).map(Number);
    assert.ok(g, `--gut de base.css : « ${racine['--gut']} », clamp(px, vw, px) attendu`);
    return Math.min(Math.max(g[0], g[1] * width / 100), g[2]);
};
const margeColonne = width => Math.max(0, width - px(racine['--wrap'], '--wrap de base.css')) / 2 + gouttiere(width);
// Retrait droit de la boîte au repos, en px : la déclaration elle-même, calculée à cette largeur (une fois les jetons remplacés et
// les unités retirées, max(), min() et les parenthèses de CSS se lisent tels quels en JavaScript).
const droiteAuRepos = (doc, width, ou) => {
    const lu = gagne(doc, 'dedale-boite', 'right', width) ?? '', s = px(gagne(doc, 'dedale', '--s', width), `${ou}, --s`);
    const calcul = lu.replaceAll('var(--marge, 0px)', margeColonne(width)).replaceAll('var(--s)', s).replaceAll('var(--gut)', gouttiere(width)).replaceAll('px', '').replaceAll('calc(', '(');
    assert.match(calcul.replace(/\b(max|min)\(/g, '('), /^[\d.\s()+\-*\/,]+$/, `${ou} : right de la boîte « ${lu} », un calcul sur --marge, --s et --gut attendu`);
    return Function(`return ${calcul.replace(/\b(max|min)\(/g, 'Math.$1(')}`)();
};
// Largeur de la bulle au-dessus de 720 px, en px à une largeur d'écran : min(plafond, 100vw - sprite - reste).
const largeurBulle = (doc, width, ou) => {
    const lu = gagne(doc, 'dedale-bulle', 'width', width), m = /^min\((\d+)px, calc\(100vw - var\(--s\) - (\d+)px\)\)$/.exec(lu ?? '');
    assert.ok(m, `${ou} : width de la bulle « ${lu} », min(px, calc(100vw - var(--s) - px)) attendu`);
    return Math.min(Number(m[1]), width - px(gagne(doc, 'dedale', '--s', width), `${ou}, --s`) - Number(m[2]));
};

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

test('bulle au-dessus du robot (mode bas, et toujours sous 720 px) : elle reste sous la barre, à 8 px au moins ; en mode bas, alignée sur le bord droit du robot', () => {
    // Le bas de la bulle est au-dessus du bas de l'écran de : bas de la boîte + robot (16 pixels de sprite) + écart.
    // Sa hauteur est bornée à 100vh - barre - retrait : le retrait doit couvrir cette somme, plus 8 px sous la barre (6.5).
    for (const [mode, width] of [['bas', 1024], ['bas', 721], ['bas', 720], ['bas', 375], ['repos', 375]]) {
        const doc = contrat(`data-etat="visite" data-mode="${mode}"`), v = (classe, prop) => gagne(doc, classe, prop, width), ou = `${mode} à ${width} px`;
        assert.deepEqual([v('dedale-boite', 'position'), v('dedale-bulle', 'top'), v('dedale-bulle', 'overflow')], ['fixed', 'auto', 'auto'], ou);
        if (mode === 'bas') {
            // Bord droit sur celui du robot, la bulle part vers l'intérieur ; un left l'emporterait sur right.
            assert.deepEqual([v('dedale-bulle', 'right'), v('dedale-bulle', 'left')], ['0', undefined], ou);
            // Au-dessus de 720 px (en dessous : « bulle sous 720 px »), elle tient dans la fenêtre, 8 px restant à gauche.
            if (width > 720) {
                const large = px(v('dedale-boite', 'right'), `${ou}, right de la boîte`) + largeurBulle(doc, width, ou) + 8;
                assert.ok(large <= width, `${ou} : ${large} px à loger dans la fenêtre`);
            }
        }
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
        // Robot, écart de 12 px et bulle côte à côte dans la fenêtre, 8 px restant à gauche. À côté d'une cible, le script place la boîte :
        // elle est comptée contre le bord, c'est le moins que la bulle doive laisser.
        const large = (mode === 'repos' ? droiteAuRepos(doc, width, ou) : 0) + px(gagne(doc, 'dedale', '--s', width), `${ou}, --s`) + 12 + largeurBulle(doc, width, ou) + 8;
        assert.ok(large <= width, `${ou} : ${large} px à loger dans la fenêtre`);
    }
});

test('bulle sous 720 px, hors visite comme en visite (6.5) : dans la fenêtre, à 8 px de chaque bord', () => {
    // Bulle en position absolue dans la boîte, elle-même fixe : son bord droit est à (right de la boîte + right de la bulle) du bord droit
    // de la fenêtre, et sa largeur, celle de la page moins un retrait, laisse (retrait - cette somme) à gauche. La largeur de la page
    // est --l, que dedale.js publie sans la barre de défilement (100vw, qui la compte, n'est que le repli : avec lui la bulle sortait
    // de 7 px à gauche dans une fenêtre d'ordinateur étroite, mesuré dans Edge par tests/dedale-barre.test.mjs). La boîte étant fixe, une bulle qui
    // dépasse à gauche n'élargit pas la page : aucun contrôle de défilement horizontal ne la verrait.
    for (const width of [375, 720]) for (const [etat, mode] of [['menu', 'repos'], ['questions', 'repos'], ['reponse', 'repos'], ['visite', 'bas']]) {
        // data-rentre : sous 720 px la marge de la page est toujours plus étroite que le sprite.
        const doc = contrat(`data-etat="${etat}" data-mode="${mode}" data-rentre`), v = (classe, prop) => gagne(doc, classe, prop, width), ou = `${etat} (mode ${mode}) à ${width} px`;
        // Un left l'emporterait sur right : la boîte ou la bulle partirait vers le bord droit, hors de la fenêtre.
        assert.deepEqual([v('dedale-boite', 'position'), v('dedale-boite', 'left'), v('dedale-bulle', 'position'), v('dedale-bulle', 'left')], ['fixed', undefined, 'absolute', undefined], ou);
        // width compte le padding et la bordure (base.css) : sinon la bulle ferait 36 px de plus.
        assert.equal(cascaded([...base, ...regles], byClass(doc, 'dedale-bulle')[0], 'box-sizing', { width }), 'border-box', ou);
        const boite = mode === 'bas' ? px(v('dedale-boite', 'right'), `${ou}, right de la boîte`) : droiteAuRepos(doc, width, ou);
        const droite = boite + px(v('dedale-bulle', 'right'), `${ou}, right de la bulle`);
        const retrait = Number(/^calc\(var\(--l, 100vw\) - (\d+)px\)$/.exec(v('dedale-bulle', 'width'))?.[1] ?? NaN);
        assert.deepEqual([droite, retrait - droite], [8, 8], `${ou} : bulle à ${droite} px du bord droit et ${retrait - droite} px du bord gauche (width : ${v('dedale-bulle', 'width')})`);
    }
});

// Revue finale : Dédale à moitié rentré, la moitié gauche de sa boîte est vide et passait sur la colonne de la page,
// où elle avalait les touchers (dernier lien du pied de page). La boîte ne reçoit plus rien ; le robot et la bulle, si.
// Mesuré dans Edge par tests/dedale-site.test.mjs.
test('boîte de Dédale : transparente aux clics, que le robot et la bulle reçoivent', () => {
    assert.deepEqual(['.dedale-boite', '.dedale-robot', '.dedale-bulle'].map(s => d(s, 'pointer-events')), ['none', 'auto', 'auto']);
    // « +1 XP », dans la boîte, en hérite : il ne gêne pas le clic suivant.
    assert.equal(d('.dedale-xp', 'pointer-events'), undefined);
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

// Le relevé technique de la galaxie (accueil.css, .hud-r) a son bord droit sur la gouttière, d'un bord à l'autre de la fenêtre :
// centré dans la marge de la colonne, Dédale passait sur lui dès 1356 px de large (« CALLS 13 / 60 FPS » à 1440 × 800).
test('repos : la partie visible de Dédale tient dans la gouttière, à droite de tout texte posé sur elle, sans quitter la marge de la colonne', () => {
    for (const width of [375, 720, 721, 821, 1024, 1243, 1244, 1300, 1340, 1366, 1400, 1423, 1440, 1536, 1920, 2560]) {
        const ou = `à ${width} px`, marge = margeColonne(width), gut = gouttiere(width);
        const sprite = px(gagne(contrat('data-etat="repos"'), 'dedale', '--s', width), `${ou}, --s`), rentre = marge < sprite;
        const droite = droiteAuRepos(contrat(`data-etat="repos"${rentre ? ' data-rentre' : ''}`), width, ou);
        // À moitié rentré (translateX(50%), lu dans le test du repos) : seule la moitié gauche du sprite dépasse du bord.
        const visible = droite + (rentre ? sprite / 2 : sprite);
        assert.ok(droite >= 0 && visible <= gut + 1e-9, `${ou} : bord gauche de Dédale à ${visible} px du bord droit, gouttière de ${gut} px`);
        if (!rentre) assert.ok(droite + sprite <= marge + 1e-9 && droite <= (marge - sprite) / 2 + 1e-9, `${ou} : retrait de ${droite} px dans une marge de ${marge} px`);
    }
    assert.equal(d('.dedale-boite', 'right'), 'max(0px, min((var(--marge, 0px) - var(--s)) / 2, var(--gut) - var(--s)))');
});

test('languette (masqué, 6.4) : fixe au bord droit, zone de clic de 22 × 64 px, 18 px visibles et peints, sprite centré dessus', () => {
    // ::before, que le helper de cascade ne lit pas : sa règle, seule à viser un pseudo-élément de la languette, lue telle quelle.
    // Sans content, pas de boîte ; hors position absolue, inset ne s'applique pas ; sans fond ni bord, rien n'est peint.
    const avant = regles.filter(r => r.selectors.some(s => /languette.*:(before|after)/.test(s)));
    assert.deepEqual(avant.map(r => [r.selectors.join(', '), r.at.length]), [['.dedale-languette::before', 0]]);
    assert.deepEqual(avant[0].decls, { content: '""', position: 'absolute', inset: '0 0 0 4px', background: 'var(--surface)', border: '2px solid var(--line-2)', 'border-right': '0' });
    const retrait = px(avant[0].decls.inset.split(' ')[3], 'retrait gauche de ::before');
    for (const width of [1440, 1024, 721, 720, 375]) {
        const doc = contrat('data-etat="masque"', true), [l] = byClass(doc, 'dedale-languette'), [s] = byClass(l, 'dedale-sprite'), ou = `à ${width} px`;
        const v = prop => cascaded(regles, l, prop, { width }), w = prop => cascaded(regles, s, prop, { width });
        // Hors position fixe, le bouton reste dans la racine, en haut à gauche du document, sous la barre. Un left l'emporterait sur right.
        assert.deepEqual([v('position'), v('right'), v('left'), v('top'), v('bottom')], ['fixed', '0', undefined, undefined, width > 720 ? '14vh' : '8px'], ou);
        // La feuille ne la retire pas du rendu : seul l'attribut hidden le fait, tant que Dédale n'est pas masqué.
        assert.deepEqual([v('display'), v('visibility'), gagne(contrat('data-etat="repos"'), 'dedale-languette', 'display', width)], [undefined, undefined, 'none'], ou);
        // Rien du bouton lui-même ne se voit, ni fond ni bord du navigateur : seul ::before est peint.
        assert.deepEqual([v('border'), v('background')], ['0', 'none'], ou);
        const large = px(v('width'), `${ou}, width`), haut = px(v('height'), `${ou}, height`);
        assert.deepEqual([large, haut, large - retrait], [22, 64, 18], `${ou} : zone de clic de ${large} × ${haut} px, ${large - retrait} px visibles`);
        // Sprite à l'échelle 1, en position absolue : dans le flux, le bouton centre lui-même son contenu en hauteur (une marge ou un
        // décalage s'y ajoute), et sans position le fond de la languette le recouvre. Centré dans la partie visible, sans marge.
        assert.deepEqual([w('position'), w('width'), w('height'), w('right'), w('bottom'), w('margin-left'), w('margin-top')], ['absolute', '14px', '16px', undefined, undefined, undefined, undefined], ou);
        const x = px(w('left'), `${ou}, left du sprite`), y = px(w('top'), `${ou}, top du sprite`);
        assert.deepEqual([x - retrait, y], [large - (x + 14), haut - (y + 16)], `${ou} : sprite à (${x}, ${y}), pas au centre des ${large - retrait} × ${haut} px visibles`);
    }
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

// Les fiches de Projets portent .reveal (base.css) : 9 px plus bas avant d'apparaître, puis une remontée de 500 ms.
// Dédale pose le contour avant de défiler : la cible est alors mesurée à sa place, sans décalage ni remontée en cours
// (sinon elle finit jusqu'à 9 px trop haut, le haut du contour sous la barre : mesuré dans Edge par dedale-site).
// La feuille de Dédale est chargée après base.css : à spécificité égale, elle l'emporte.
test('cible .reveal : ni décalage ni remontée, à spécificité au moins égale à celle des règles d\'apparition de base.css', () => {
    const decls = rulesFor(regles, '.reveal.dedale-cible', { media: null })[0]?.decls;
    assert.deepEqual([decls?.transform, decls?.['transition-property']], ['none', 'opacity']);
    const [, classes] = specificity('.reveal.dedale-cible');
    for (const [sel, prop] of [['.js .reveal', 'transform'], ['.reveal.in', 'transition']]) {
        assert.ok(rulesFor(base, sel, { media: null })[0]?.decls[prop], `base.css : ${sel} { ${prop} } attendu`);
        assert.deepEqual(specificity(sel), [0, classes, 0], sel);
    }
});

test('un seul accent, réservé au bouton principal, à l\'antenne, au cœur et au contour de la cible ; les autres boutons restent neutres', () => {
    // Déclarations de la feuille qui nomment un jeton (dans la valeur, ou en le redéfinissant), images clés et blocs @media compris.
    const nomment = jeton => regles.flatMap(r => {
        const p = Object.entries(r.decls).filter(([n, v]) => `${n} ${v}`.includes(jeton));
        return p.length ? [[[...r.at, r.selectors.join(', ')].join(' '), Object.fromEntries(p)]] : [];
    });
    assert.deepEqual(nomment('--accent'), [
        ['.dd-ant, .dd-coeur', { fill: 'var(--accent)' }],
        ['.dedale-choix .dedale-principal', { background: 'var(--accent)', 'border-color': 'var(--accent)' }],
        ['.dedale-cible', { outline: '2px solid var(--accent)' }],
        // Contour de l'en-tête de Projets, posé sur son bloc de titre (revue finale, A-4).
        ['.page-head.dedale-cible .page-head-inner::before', { border: '2px solid var(--accent)' }]
    ]);
    // Pas de second accent par une autre voie : le cyan reste aux yeux, et rien n'est écrit en dur hors du jaune du marqueur
    // et du « +1 XP » (6.3), de l'ombre de la bulle et du texte du bouton principal.
    assert.deepEqual(nomment('--cyan'), [['.dd-yeux', { fill: 'var(--cyan)' }]]);
    const enDur = regles.flatMap(r => Object.entries(r.decls).flatMap(([n, v]) =>
        (v.match(/#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\(/gi) ?? []).map(c => `${r.selectors.join(', ')} { ${n}: ${c} }`)));
    assert.deepEqual(enDur, ['.dedale-marqueur { fill: #f5c542 }', '.dedale-bulle { box-shadow: #0e1116 }', '.dedale-choix .dedale-principal { color: #14171c }', '.dedale-xp { color: #f5c542 }']);
    for (const width of [375, 1024]) {
        const doc = contrat('data-etat="visite" data-mode="bas"'), [principal] = byClass(doc, 'dedale-principal'), v = (el, prop) => cascaded(regles, el, prop, { width }), ou = `à ${width} px`;
        // Bouton principal : fond et bord d'accent, texte sombre.
        assert.deepEqual([v(principal, 'background'), v(principal, 'border-color'), v(principal, 'color')], ['var(--accent)', 'var(--accent)', '#14171c'], `${ou}, bouton principal`);
        // Les autres choix (bouton ou lien), le pied et la croix : ni fond ni bord ni texte d'accent.
        for (const el of byClass(doc, 'dedale-choix')[0].children.filter(n => n !== principal)) {
            assert.deepEqual([v(el, 'background'), v(el, 'border'), v(el, 'border-color'), v(el, 'color')], ['var(--bg)', '2px solid var(--line-2)', undefined, 'var(--text)'], `${ou}, choix <${el.tag}>`);
        }
        for (const c of ['dedale-pied', 'dedale-x']) assert.deepEqual([gagne(doc, c, 'background', width), gagne(doc, c, 'border', width), gagne(doc, c, 'color', width)], ['none', '0', 'var(--muted)'], `${ou}, ${c}`);
    }
    // Texte du bouton principal lisible sur l'accent : 4,5:1 au moins avec la valeur de --accent de base.css.
    const regle = rulesFor(regles, '.dedale-choix .dedale-principal')[0].decls, lisible = contraste(rgb(regle.color), rgb(racine['--accent']));
    assert.ok(lisible >= 4.5, `${regle.color} sur ${racine['--accent']} : ${lisible.toFixed(2)}:1`);
    // Un raccourci border écrit dans cette règle après border-color lui reprendrait le bord.
    assert.deepEqual(Object.keys(regle), ['background', 'border-color', 'color']);
    // Au survol, « .dedale-choix > :hover » repeint le bord des choix : la règle du bouton principal l'emporte (à spécificité égale, écrite après).
    const force = sel => [...specificity(sel), regles.findIndex(r => r.selectors.includes(sel))];
    const survol = force('.dedale-choix > :hover'), bouton = force('.dedale-choix .dedale-principal'), i = survol.findIndex((n, k) => n !== bouton[k]);
    assert.ok(bouton[i] > survol[i], `survol ${survol} contre bouton principal ${bouton} (spécificité puis rang dans la feuille)`);
});

test('texte de la bulle : le retour à la ligne écrit par la machine est rendu (white-space: pre-line), rien d\'autre ne touche aux blancs', () => {
    // Sans stockage de session, machine.js écrit « texte de l'étape\nLa suite de la visite est sur la page … » (choix 5 du plan,
    // dedale-machine.test.mjs). normal fondrait ce \n dans la phrase ; pre empêcherait le texte de passer à la ligne dans la bulle.
    assert.equal(d('.dedale-texte', 'white-space'), 'pre-line');
    // Le helper de cascade ne lit pas le :empty de ce paragraphe : les règles sont lues telles quelles. Aucune autre ne règle les
    // blancs, qu'elle nomme le paragraphe ou qu'elle vise plus large (.dedale *, .dedale-bulle p) ; la région d'annonce a la sienne.
    // Les boutons (enfants de .dedale-choix, pas ce paragraphe) ont text-wrap: pretty depuis le 03/12 : côte à côte sous
    // 720 px, « Télécharger le CV (+1 XP) » ne laisse plus « XP) » seul en bas.
    const blancs = regles.flatMap(r => Object.keys(r.decls).filter(n => /^(white-space|text-wrap)/.test(n)).map(n => `${[...r.at, r.selectors.join(', ')].join(' ')} { ${n}: ${r.decls[n]} }`));
    assert.deepEqual(blancs, ['.dedale-texte { white-space: pre-line }', '.dedale-choix > * { text-wrap: pretty }', '.dedale-annonce { white-space: nowrap }']);
});

test('région d\'annonce (6.6) : hors de la vue (1 × 1 px, rognée) mais toujours rendue, sinon aria-live reste muet', () => {
    for (const width of [375, 1024]) for (const attrs of ['data-etat="repos"', 'data-etat="menu"', 'data-etat="visite" data-mode="bas"']) {
        const doc = contrat(attrs), v = prop => gagne(doc, 'dedale-annonce', prop, width), ou = `${attrs} à ${width} px`;
        // Retirée du rendu, la région sort de l'arbre d'accessibilité (display, visibility) ou y perd son texte (content-visibility) :
        // les lecteurs d'écran n'annoncent plus rien. La feuille n'y touche donc pas.
        assert.deepEqual(['display', 'visibility', 'content-visibility'].map(v), [undefined, undefined, undefined], `${ou} : display, visibility ou content-visibility posé sur la région`);
        // Sans cette boîte de 1 px rognée, le paragraphe s'afficherait en clair en haut de la page. nowrap : dans 1 px de large,
        // le texte passerait à la ligne à chaque mot.
        assert.deepEqual([v('position'), v('width'), v('height'), v('overflow'), v('clip-path'), v('white-space')], ['absolute', '1px', '1px', 'hidden', 'inset(50%)', 'nowrap'], ou);
    }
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
