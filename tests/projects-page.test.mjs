import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { ROOT, loadPage, byClass, byTag, byId, all, hasClass, text, norm, parseHTML, fileExists, readText } from './helpers/html.mjs';
import { loadCSS, pageRules } from './helpers/css.mjs';
import { cascaded } from './helpers/cascade.mjs';

export const FICHES = ['sniper', 'aithan', 'femed', 'battle', 'toutnight'];
const LIBELLES = ['Contexte', 'Mon rôle', 'Résultat'];
const INTRO = 'Projets conçus et menés seul, avec un développement assisté par IA (Claude Code).';

// Textes validés par Rayan le 09/10, mot pour mot.
const TEXTES = {
    sniper: ['Projet personnel : un jeu de tir 3D qui tourne dans le navigateur, écrit en Three.js sans moteur de jeu.',
             'Conception, histoire et code : rendu 3D, PNJ qui fuient, son synthétisé, briefings animés, mode 1v1 et relais WebSocket Node.js.',
             "Une campagne de 6 missions et un 1v1 en bêta : 54 invités placés à l'identique chez les deux joueurs grâce à une graine partagée."],
    aithan: ["Fork de Mark-XLIX (FatihMakes, CC BY-NC 4.0), un assistant vocal qui pense via l'API Gemini Live. Je voulais le faire tourner en local.",
             "J'ai remplacé le cerveau cloud par une pile vocale locale (Ollama, Whisper), puis ajouté mémoire, RAG, interface Cosmos et 279 tests.",
             'Cerveau, transcription et mémoire tournent sur ma machine, sans quota. Au micro, il appelle ses outils et répond sur mes documents.'],
    femed: ['Stage de mars à mai 2026 à la FEMED, fédération de 29 associations dans 13 pays, dont le site reposait sur un page builder.',
            'Refonte complète : thème WordPress sur mesure écrit en PHP, sans page builder. Carte D3 des membres, aperçus PDF.js, anti-spam.',
            'Le thème est en ligne depuis le printemps 2026 et tourne toujours, après le passage de WordPress 6.9 à 7.1.'],
    battle: ["Jeu de cartes à deux, façon pierre-feuille-ciseaux : Mage, Chevalier et Loup se battent en cycle, le Bouffon l'inverse pour une manche.",
             'Back-end Flask, base MySQL via SQLAlchemy (comptes, parties, manches), appariement automatique des joueurs et mode invité.',
             'Jouable en local dans deux navigateurs : premier à 3 manches gagnées, état relu toutes les 2 s, historique, classement et espace admin.'],
    toutnight: ["Une plateforme d'événements : on cherche un concert ou une conférence, on réserve ses billets et on discute dans le chat de l'événement.",
                'API Django avec authentification JWT, serveur Node.js et Socket.IO pour le chat, front React, puis une version Docker.',
                'Le serveur Node.js vérifie le jeton JWT émis par Django. Une version Docker Compose réunit MySQL, Gunicorn, Node.js et Nginx.']
};

const page = () => loadPage('mesprojets.html');
const entrees = fiche => {
    const dl = byClass(fiche, 'project-facts')[0];
    if (!dl) return null;
    return { dt: byTag(dl, 'dt').map(n => norm(text(n))), dd: byTag(dl, 'dd').map(n => norm(text(n))) };
};
export function problemesFiche(fiche) {
    const p = [];
    const e = entrees(fiche);
    if (!e) return ['pas de dl.project-facts'];
    if (JSON.stringify(e.dt) !== JSON.stringify(LIBELLES)) p.push(`libellés ${e.dt.join(' / ')}`);
    // Chaque libellé suivi de son entrée : dt, dd, dt, dd, dt, dd.
    const ordre = byClass(fiche, 'project-facts')[0].children.filter(n => !n.tag.startsWith('#')).map(n => n.tag).join(' ');
    if (ordre !== 'dt dd dt dd dt dd') p.push(`libellés et entrées pas en paires (${ordre})`);
    for (const d of e.dd) if ([...d].length > 140 || !d) p.push(`entrée de ${[...d].length} caractères`);
    if (!byClass(fiche, 'project-kicker').length || !byTag(fiche, 'h2').length) p.push('sur-titre ou titre absent');
    return p;
}

test('témoin : une fiche à pavé ou trop longue est refusée', () => {
    assert.deepEqual(problemesFiche(parseHTML('<article><p class="project-kicker">A</p><h2>B</h2><p class="desc">…</p></article>')), ['pas de dl.project-facts']);
    const long = 'x'.repeat(141);
    const doc = parseHTML(`<article><p class="project-kicker">A</p><h2>B</h2><dl class="project-facts"><dt>Contexte</dt><dd>${long}</dd><dt>Mon rôle</dt><dd>a</dd><dt>Résultat</dt><dd>b</dd></dl></article>`);
    assert.match(problemesFiche(doc).join(), /141 caractères/);
    // Libellés et entrées justes, mais mal appariés : « Contexte » sans entrée.
    const desordre = parseHTML('<article><p class="project-kicker">A</p><h2>B</h2><dl class="project-facts"><dt>Contexte</dt><dt>Mon rôle</dt><dd>a</dd><dd>b</dd><dt>Résultat</dt><dd>c</dd></dl></article>');
    assert.deepEqual(problemesFiche(desordre), ['libellés et entrées pas en paires (dt dt dd dd dt dd)']);
});

test('cinq fiches dans l\'ordre, Sniper en tête sans reveal', () => {
    const fiches = byClass(page(), 'project-section');
    assert.deepEqual(fiches.map(f => f.attrs.id), FICHES);
    assert.ok(!(fiches[0].attrs.class ?? '').includes('reveal'));
});

for (const id of FICHES) {
    test(`fiche ${id} : format et textes validés`, () => {
        const fiche = byId(page(), id);
        assert.deepEqual(problemesFiche(fiche), []);
        assert.deepEqual(entrees(fiche).dd, TEXTES[id]);
        assert.ok(byClass(fiche, 'pills')[0] && byTag(byClass(fiche, 'pills')[0], 'span').length >= 5, 'pastilles');
        assert.ok(all(fiche, n => n.tag === 'a' && /^https:/.test(n.attrs.href ?? '')).length >= 1, 'lien externe');
    });
}

export const lienDocker = doc => {
    const a = byTag(byId(doc, 'toutnight'), 'a').find(a => a.attrs.href === 'https://github.com/Rayan-Madi/Tout-Night-Version-Docker-');
    return a ? { texte: norm(text(a)), target: a.attrs.target, rel: a.attrs.rel } : null;
};

test('Tout Night : lien vers la version Docker', () => {
    const liens = byTag(byId(page(), 'toutnight'), 'a').map(a => a.attrs.href);
    assert.ok(liens.includes('https://github.com/Rayan-Madi/Tout-Night-'));
    // Brief, étape 8 : le lien « VERSION DOCKER », dans un nouvel onglet comme les autres.
    assert.deepEqual(lienDocker(page()), { texte: 'VERSION DOCKER', target: '_blank', rel: 'noopener' });
});

test('témoin : lien Docker renommé GITHUB et ouvert sur place, signalé', () => {
    const src = readText('mesprojets.html');
    const casse = src.replace(/(Tout-Night-Version-Docker-") target="_blank" rel="noopener"(>[\s\S]*?)VERSION DOCKER/, '$1$2GITHUB');
    assert.notEqual(casse, src, 'le défaut doit modifier la page');
    assert.deepEqual(lienDocker(parseHTML(casse)), { texte: 'GITHUB', target: undefined, rel: undefined });
});

test('phrase sur l\'IA sous le titre, dans le premier écran', () => {
    const intro = byClass(byClass(page(), 'page-head')[0], 'page-intro');
    assert.equal(norm(text(intro[0] ?? { tag: '#text', text: '' })), INTRO);
});

test('aucun tiret cadratin dans les fiches ni les balises meta', () => {
    const doc = page();
    const morceaux = [
        ...byClass(doc, 'project-section').map(text),
        ...all(doc, n => n.attrs['data-title'] || n.attrs.alt || n.attrs['aria-label']).map(n => `${n.attrs['data-title'] ?? ''} ${n.attrs.alt ?? ''} ${n.attrs['aria-label'] ?? ''}`),
        ...byTag(doc, 'meta').map(m => m.attrs.content ?? '')
    ];
    assert.deepEqual(morceaux.filter(s => s.includes('—')), []);
});

/* Ce qui a quitté le site n'y laisse rien : ni le fichier, ni une
   mention dans les deux pages qui montraient les projets ou dans les
   deux prototypes, celui de l'accueil et celui du héros 3D (sa galaxie
   gardait un nœud SITE VITRINE). Le site vitrine (tâche 3), puis
   l'ancienne vignette de Sniper, remplacée par sniper.webp (tâche 6).
   `existe` et `lire` laissent les témoins jouer un dépôt modifié. */
const TRACES = [
    ['site vitrine', 'assets/img/site-vitrine.webp', /vitrine/i],
    ['l\'ancienne vignette de Sniper (sniper.jpg)', 'assets/img/sniper.jpg', /sniper\.jpg/i]
];
const LIEUX = ['index.html', 'mesprojets.html', 'proto/accueil.html', 'proto/hero-3d.html'];
export function traces(fichier, motif, { existe = fileExists, lire = readText } = {}) {
    return [...(existe(fichier) ? [`${fichier} existe encore`] : []), ...LIEUX.filter(f => motif.test(lire(f))).map(f => `${f} le cite`)];
}

for (const [nom, fichier, motif] of TRACES) {
    test(`plus aucune trace : ${nom}`, () => {
        assert.deepEqual(traces(fichier, motif), []);
    });
}

// Le pavé .desc a quitté les fiches (tâche 3) : ses règles aussi.
test('plus aucune trace : règles .desc dans projets.css', () => {
    assert.deepEqual(loadCSS('assets/css/projets.css').flatMap(r => r.selectors).filter(s => /\.desc(?![\w-])/.test(s)), []);
});

test('témoin : sniper.jpg remis dans le dossier, ou cité par le prototype, signalé', () => {
    assert.deepEqual(traces('assets/img/sniper.jpg', /sniper\.jpg/i, { existe: () => true }), ['assets/img/sniper.jpg existe encore']);
    const lire = f => f === 'proto/accueil.html' ? readText(f).replace('sniper.webp', 'sniper.jpg') : readText(f);
    assert.deepEqual(traces('assets/img/sniper.jpg', /sniper\.jpg/i, { lire }), ['proto/accueil.html le cite']);
});

test('témoin : nœud SITE VITRINE remis dans le prototype du héros 3D, signalé', () => {
    const lire = f => f === 'proto/hero-3d.html' ? readText(f).replace('const CORE = [', "$&\n  { n: 'SITE VITRINE' },") : readText(f);
    assert.notEqual(lire('proto/hero-3d.html'), readText('proto/hero-3d.html'), 'le défaut doit modifier le prototype');
    assert.deepEqual(traces('assets/img/site-vitrine.webp', /vitrine/i, { lire }), ['proto/hero-3d.html le cite']);
});

/* ─── En-tête et reste des fiches ──────────────────────────
   Tout ce que le brief de la tâche 3 fixe en dehors des entrées : balises
   meta, ordre de l'en-tête, ligne de comptage, puis pour chaque fiche
   reveal, sur-titre, titre, vignette, démo, badge, pastilles et liens.
   Lu dans l'arbre de la page, champ par champ. */

const META = {
    description: "Les projets de Rayan Madi : un jeu de tir 3D en Three.js avec mode multijoueur, un assistant vocal à IA locale, le site d'une ONG présente dans 13 pays, un jeu de cartes en ligne et une plateforme d'événements en temps réel.",
    'og:title': 'Projets | Rayan Madi',
    'og:description': "Jeu 3D Three.js, assistant vocal à IA locale, site d'ONG en production, jeu de cartes multijoueur, plateforme d'événements."
};
const EN_TETE = ['h1', 'p.page-intro', 'p.count'];
const COMPTAGE = '5 PROJETS · 3 DÉMOS VIDÉO · 1 EN PRODUCTION';

const FICHE = {
    sniper: {
        reveal: false, surTitre: 'JEU 3D · CAMPAGNE ET MULTIJOUEUR 1V1', titre: 'Sniper',
        image: { src: 'assets/img/sniper.webp', alt: 'Sniper, jeu de tir 3D en Three.js' },
        demo: { video: 'assets/video/sniper.mp4', titre: 'Sniper, plans tournés dans le jeu', label: 'Voir la démo vidéo de Sniper' },
        enLigne: false,
        pastilles: ['Three.js', 'WebGL', 'JavaScript', 'Web Audio API', 'Node.js', 'WebSocket', 'Vite'],
        liens: ['https://github.com/Rayan-Madi/Sniper-Game']
    },
    aithan: {
        reveal: true, surTitre: 'ASSISTANT VOCAL · FORK DE MARK-XLIX', titre: 'AITHAN',
        image: { src: 'assets/img/aithan.webp', alt: "AITHAN, interface de l'assistant vocal" },
        demo: { video: 'assets/video/aithan.mp4', titre: 'AITHAN, deux questions et ses réponses (avec le son)', label: "Voir la démo vidéo d'AITHAN, avec le son" },
        enLigne: false,
        pastilles: ['Python', 'Ollama', 'faster-whisper', 'PyQt6', 'RAG', 'pytest'],
        liens: ['https://github.com/Rayan-Madi/AITHAN']
    },
    femed: {
        reveal: true, surTitre: 'STAGE · ONG INTERNATIONALE · EN PRODUCTION', titre: 'FEMED',
        image: { src: 'assets/img/femed.webp', alt: 'FEMED, carte des associations membres' },
        demo: null, enLigne: true,
        pastilles: ['PHP', 'WordPress', 'JavaScript', 'PDF.js', 'D3.js', 'GTranslate'],
        liens: ['https://disparitions-euromed.org/']
    },
    battle: {
        reveal: true, surTitre: 'JEU MULTIJOUEUR · BASE DE DONNÉES', titre: 'Battle of Roles',
        image: { src: 'assets/img/battle-of-roles.webp', alt: 'Battle of Roles, jeu de cartes multijoueur' },
        demo: { video: 'assets/video/battle-of-roles.mp4', titre: 'Battle of Roles, partie en ligne', label: 'Voir la démo vidéo de Battle of Roles' },
        enLigne: false,
        pastilles: ['Python', 'Flask', 'SQLAlchemy', 'MySQL', 'Flask-Login', 'JavaScript'],
        liens: ['https://github.com/Rayan-Madi/Battle-Of-Roles']
    },
    toutnight: {
        reveal: true, surTitre: 'PLATEFORME TEMPS RÉEL · PROJET SOLO', titre: 'Tout Night',
        image: { src: 'assets/img/toutnight.webp', alt: 'Tout Night, liste des événements' },
        demo: null, enLigne: false,
        pastilles: ['Django', 'React', 'Node.js', 'Socket.IO', 'JWT', 'MySQL', 'Docker'],
        liens: ['https://github.com/Rayan-Madi/Tout-Night-', 'https://github.com/Rayan-Madi/Tout-Night-Version-Docker-']
    }
};

const etiquette = n => n.attrs.class ? `${n.tag}.${n.attrs.class}` : n.tag;
const texteDe = n => n ? norm(text(n)) : null;

export function ecartsEnTete(doc) {
    const out = [];
    const metas = byTag(doc, 'meta');
    for (const [nom, attendu] of Object.entries(META)) {
        const vus = metas.filter(m => (m.attrs.name ?? m.attrs.property) === nom).map(m => m.attrs.content);
        if (!isDeepStrictEqual(vus, [attendu])) out.push(`${nom} : ${JSON.stringify(vus)}`);
    }
    const tete = byClass(doc, 'page-head-inner')[0];
    const ordre = tete ? tete.children.filter(n => !n.tag.startsWith('#')).map(etiquette) : [];
    if (!isDeepStrictEqual(ordre, EN_TETE)) out.push(`en-tête : ${ordre.join(', ')}`);
    const lignes = byClass(doc, 'count').map(texteDe);
    if (!isDeepStrictEqual(lignes, [COMPTAGE])) out.push(`ligne de comptage : ${JSON.stringify(lignes)}`);
    return out;
}

export function contenuFiche(fiche) {
    const media = byClass(fiche, 'project-media')[0] ?? fiche;
    const img = byTag(media, 'img')[0];
    const demo = byClass(fiche, 'play-demo')[0];
    const pastilles = byClass(fiche, 'pills')[0];
    const liens = byClass(fiche, 'project-links')[0];
    return {
        reveal: hasClass(fiche, 'reveal'),
        surTitre: texteDe(byClass(fiche, 'project-kicker')[0]),
        titre: texteDe(byTag(fiche, 'h2')[0]),
        image: { src: img?.attrs.src, alt: img?.attrs.alt },
        demo: demo ? { video: demo.attrs['data-video'], titre: demo.attrs['data-title'], label: demo.attrs['aria-label'] } : null,
        enLigne: byClass(fiche, 'badge-live').length > 0,
        pastilles: pastilles ? byTag(pastilles, 'span').map(texteDe) : [],
        liens: liens ? byTag(liens, 'a').map(a => a.attrs.href) : []
    };
}

export function ecartsFiche(fiche, id) {
    if (!fiche) return [`${id} : fiche absente`];
    const attendu = FICHE[id], vu = contenuFiche(fiche);
    return Object.keys(attendu).filter(k => !isDeepStrictEqual(vu[k], attendu[k])).map(k => `${id} : ${k} = ${JSON.stringify(vu[k])}`);
}

const ecartsPage = doc => [...ecartsEnTete(doc), ...FICHES.flatMap(id => ecartsFiche(byId(doc, id), id))];

test('en-tête : balises meta, phrase sur l\'IA entre le titre et la ligne de comptage, ligne de comptage', () => {
    assert.deepEqual(ecartsEnTete(page()), []);
});

for (const id of FICHES) {
    test(`fiche ${id} : reveal, sur-titre, titre, vignette, démo, pastilles et liens du brief`, () => {
        assert.deepEqual(ecartsFiche(byId(page(), id), id), []);
    });
}

// Témoins : chaque défaut, appliqué au source de la page, doit être signalé.
function pageModifiee(edit) {
    const src = readText('mesprojets.html'), out = edit(src);
    assert.notEqual(out, src, 'le défaut doit modifier la page');
    return parseHTML(out);
}
const remplace = (de, vers) => src => src.replace(de, vers);

const DEFAUTS_PAGE = [
    ['meta description d\'avant le lot 2', remplace(/(name="description" content=")[^"]*/,
        "$1Les projets de Rayan Madi : un jeu de tir 3D en Three.js avec mode multijoueur, le site d'une ONG présente dans 13 pays, un jeu de cartes en ligne en Flask et MySQL."), 'description : '],
    ['og:description d\'avant le lot 2', remplace(/(property="og:description" content=")[^"]*/,
        "$1Jeu 3D Three.js, site d'ONG en production, jeu de cartes multijoueur."), 'og:description : '],
    ['ligne de comptage d\'avant (4 projets)', remplace('5 PROJETS', '4 PROJETS'), 'ligne de comptage : '],
    ['phrase sur l\'IA passée sous la ligne de comptage',
        remplace(/(\s*<p class="page-intro">[^<]*<\/p>)(\s*<p class="count">[^<]*<\/p>)/, '$2$1'), 'en-tête : h1, p.count, p.page-intro'],
    ['« projet le plus ambitieux » revenu (décision du 09/10)',
        remplace('JEU 3D · CAMPAGNE ET MULTIJOUEUR 1V1', 'JEU 3D · PROJET LE PLUS AMBITIEUX'), 'sniper : surTitre'],
    ['pastille Polylang revenue (décision du 07/10)', remplace('<span>GTranslate</span>', '<span>Polylang</span>'), 'femed : pastilles'],
    ['vignette d\'AITHAN remplacée', remplace('src="assets/img/aithan.webp"', 'src="assets/img/sniper.webp"'), 'aithan : image'],
    ['ancienne vignette de Sniper (sniper.jpg)', remplace('src="assets/img/sniper.webp"', 'src="assets/img/sniper.jpg"'), 'sniper : image'],
    ['ancien titre de la démo de Sniper', remplace('data-title="Sniper, plans tournés dans le jeu"', 'data-title="Sniper, plans filmés dans le moteur du jeu"'), 'sniper : demo'],
    ['reveal retiré de Tout Night', remplace('class="project-section reveal" id="toutnight"', 'class="project-section" id="toutnight"'), 'toutnight : reveal'],
    ['titre d\'AITHAN remplacé', remplace('<h2>AITHAN</h2>', '<h2>JARVIS</h2>'), 'aithan : titre'],
    ['lien d\'AITHAN vers le dépôt d\'origine', remplace('https://github.com/Rayan-Madi/AITHAN"', 'https://github.com/FatihMakes/Mark-XLIX"'), 'aithan : liens'],
    ['démo de Battle of Roles retirée',
        remplace(/<button type="button" class="play-demo"\s+data-video="assets\/video\/battle-of-roles\.mp4"[\s\S]*?<\/button>/, ''), 'battle : demo'],
    ['démo d\'AITHAN retirée',
        remplace(/<button type="button" class="play-demo"\s+data-video="assets\/video\/aithan\.mp4"[\s\S]*?<\/button>/, ''), 'aithan : demo'],
    ['badge EN LIGNE retiré de FEMED', remplace(/<span class="badge-live">[\s\S]*?<\/span>/, ''), 'femed : enLigne']
];

for (const [nom, edit, attendu] of DEFAUTS_PAGE) {
    test(`témoin : ${nom}, est signalé`, () => {
        const ecarts = ecartsPage(pageModifiee(edit));
        assert.ok(ecarts.some(e => e.includes(attendu)), `attendu « ${attendu} », signalé : ${JSON.stringify(ecarts)}`);
    });
}

/* ─── Feuille de style : la cascade réelle ─────────────────
   Les valeurs viennent de helpers/cascade.mjs appliqué aux vrais éléments
   de la page, toutes feuilles liées comprises, à chaque largeur : une
   @media qui écrase la taille, une règle plus spécifique posée plus loin
   ou une variable comptent comme dans le navigateur. */

const LARGEURS = [375, 768, 820, 1024, 1440];
const ORDINATEUR = [1024, 1440];   // au-dessus de la @media (max-width: 820px)
const FONDS = ['--bg', '--surface'];   // spec 8.1 : contraste sur --bg et --surface
const SEUIL = 4.5;   // AA, sans arrondi

// Valeur de `prop` pour `el`, déclarée sur lui ou héritée du plus proche ancêtre qui la fixe.
function herite(rules, el, prop, width) {
    for (let n = el; n && n.tag !== '#root'; n = n.parent) {
        const v = cascaded(rules, n, prop, { width });
        if (v !== undefined && v !== 'inherit') return { el: n, v };
    }
    return null;
}

// Remplace chaque var(--x) par la valeur que l'élément reçoit (propriétés personnalisées héritées).
function resoudre(rules, el, valeur, width, prof = 0) {
    if (prof > 8) throw new Error(`var() en boucle : ${valeur}`);
    return valeur.replace(/var\((--[\w-]+)\s*(?:,\s*([^()]*))?\)/g, (_, nom, repli) => {
        const d = herite(rules, el, nom, width);
        if (!d && repli === undefined) throw new Error(`${nom} jamais définie`);
        return resoudre(rules, d ? d.el : el, d ? d.v : repli.trim(), width, prof + 1);
    });
}

// Couleur opaque en [r, g, b] ; null pour une forme non gérée (nom, hsl, transparence).
function rgb(c) {
    let m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c);
    if (m) {
        const h = m[1].length === 3 ? [...m[1]].map(x => x + x).join('') : m[1];
        return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
    }
    m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*1(?:\.0*)?\s*)?\)$/i.exec(c);
    return m ? m.slice(1, 4).map(Number) : null;
}
const luminance = c => {
    const [r, g, b] = c.map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contraste = (a, b) => {
    const [claire, sombre] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (claire + 0.05) / (sombre + 0.05);
};

const textesNeufs = doc => [
    ...byClass(doc, 'project-facts').flatMap(dl => [...byTag(dl, 'dt'), ...byTag(dl, 'dd')]),
    ...byClass(doc, 'page-intro')
];
const nomDe = el => el.tag === 'p' ? '.page-intro' : el.tag;

// Libellés, entrées et phrase sur l'IA : 11 px au moins, contraste AA sur les deux fonds.
export function problemesLisibilite(doc, rules = pageRules(doc)) {
    const [html] = byTag(doc, 'html');
    const textes = textesNeufs(doc);
    if (!textes.length) return ['aucun libellé, entrée ni phrase sur l\'IA'];
    const out = new Set();
    for (const width of LARGEURS) {
        const fonds = FONDS.map(nom => [nom, rgb(resoudre(rules, html, `var(${nom})`, width))]);
        for (const el of textes) {
            const ici = `${width} px, ${nomDe(el)}`;
            const taille = herite(rules, el, 'font-size', width)?.v ?? '16px';   // défaut du navigateur
            const px = /^(\d*\.?\d+)px$/.exec(taille)?.[1];
            if (px === undefined) out.add(`${ici} : taille non gérée (${taille})`);
            else if (Number(px) < 11) out.add(`${ici} : ${px} px`);
            const c = herite(rules, el, 'color', width);
            const couleur = c ? rgb(resoudre(rules, c.el, c.v, width)) : [0, 0, 0];   // défaut : noir
            if (!couleur) { out.add(`${ici} : couleur non gérée (${c.v})`); continue; }
            for (const [nom, fond] of fonds) {
                const r = contraste(couleur, fond);
                if (r < SEUIL) out.add(`${ici} : contraste ${r.toFixed(2)}:1 sur ${nom}`);
            }
        }
    }
    return [...out];
}

// Brief, étape 5 : libellé à gauche de son entrée sur ordinateur, au-dessus
// sur téléphone, dans le style de la règle .project-facts dt ; entrées sans
// retrait ; phrase sur l'IA en colonne courte.
// élément, propriété, sur ordinateur, sur téléphone
const MISE_EN_PAGE = [
    ['.project-facts', 'display', 'grid', 'grid'],
    ['.project-facts', 'grid-template-columns', 'max-content minmax(0, 1fr)', '1fr'],
    ['.project-facts', 'gap', '8px 16px', '2px'],
    ['dt', 'font-family', 'var(--mono)', 'var(--mono)'],
    ['dt', 'font-weight', '600', '600'],
    ['dt', 'font-size', '11px', '11px'],
    ['dt', 'line-height', '1.9', '1.9'],
    ['dt', 'letter-spacing', '.1em', '.1em'],
    ['dt', 'text-transform', 'uppercase', 'uppercase'],
    ['dt', 'color', 'var(--muted)', 'var(--muted)'],
    ['dd', 'margin-left', '0', '0'],
    ['dd', 'margin-bottom', '0', '10px'],
    ['dd', 'font-size', '13.5px', '13.5px'],
    ['dd', 'line-height', '1.65', '1.65'],
    ['dd', 'color', '#a8b2c0', '#a8b2c0'],
    ['.project-facts', 'margin-bottom', '16px', '16px'],
    ['.page-intro', 'font-size', '13.5px', '13.5px'],
    ['.page-intro', 'line-height', '1.6', '1.6'],
    ['.page-intro', 'color', '#a8b2c0', '#a8b2c0'],
    ['.page-intro', 'max-width', '60ch', '60ch'],
    ['.page-intro', 'margin-top', '0', '0'],
    ['.page-intro', 'margin-bottom', '10px', '10px']
];

// Propriétés héritées : un libellé sans règle prend la police, la taille et
// la couleur du body, comme dans le navigateur. Pas letter-spacing : en em,
// il hérite en longueur calculée sur l'ancêtre ; le brief le pose sur le
// libellé lui-même, il est donc lu là.
const HERITEES = new Set(['font-family', 'font-weight', 'font-size', 'line-height', 'text-transform', 'color']);

// Valeur comparable : var() résolues, couleur ramenée à rgb().
function forme(rules, el, v, width) {
    if (v === undefined) return undefined;
    const r = resoudre(rules, el, v, width), c = rgb(r);
    return c ? `rgb(${c.join(', ')})` : r;
}

export function problemesMiseEnPage(doc, rules = pageRules(doc)) {
    const facts = byClass(doc, 'project-facts');
    const elements = {
        '.project-facts': facts,
        dt: facts.flatMap(dl => byTag(dl, 'dt')),
        dd: facts.flatMap(dl => byTag(dl, 'dd')),
        '.page-intro': byClass(doc, 'page-intro')
    };
    const out = new Set();
    for (const [quoi, prop, ordinateur, telephone] of MISE_EN_PAGE) {
        if (!elements[quoi].length) { out.add(`${quoi} absent`); continue; }
        for (const width of LARGEURS) {
            const attendu = ORDINATEUR.includes(width) ? ordinateur : telephone;
            for (const el of elements[quoi]) {
                const d = HERITEES.has(prop) ? herite(rules, el, prop, width) : { el, v: cascaded(rules, el, prop, { width }) };
                const v = d?.v;
                if (forme(rules, d?.el, v, width) !== forme(rules, el, attendu, width)) out.add(`${width} px, ${quoi} : ${prop} = ${v}, attendu ${attendu}`);
            }
        }
    }
    return [...out];
}

test('CSS : libellés, entrées et phrase sur l\'IA à 11 px au moins et contrastés (4,5:1), à toutes les largeurs', () => {
    assert.deepEqual(problemesLisibilite(page()), []);
});

test('CSS : libellés à gauche sur ordinateur, au-dessus du texte sur téléphone, entrées sans retrait ; libellés, entrées et phrase sur l\'IA dans le style du brief', () => {
    assert.deepEqual(problemesMiseEnPage(page()), []);
});

test('témoin : contraste calculé selon WCAG (valeurs de la spec 5.4)', () => {
    const bg = rgb('#14171c'), surface = rgb('#1c2027');
    assert.equal(contraste(rgb('#5f6b7a'), bg).toFixed(2), '3.31');
    assert.equal(contraste(rgb('#7d8897'), bg).toFixed(2), '5.00');
    assert.equal(contraste(rgb('#7d8897'), surface).toFixed(2), '4.54');
    assert.equal(contraste(rgb('#000'), rgb('#fff')), 21);
});

// Témoins : chaque défaut, appliqué à projets.css, doit être signalé ; un
// défaut limité au téléphone ne doit pas l'être sur ordinateur.
const FEUILLE = 'assets/css/projets.css';
function avecFeuille(edit) {
    const src = readText(FEUILLE), css = edit(src);
    assert.notEqual(css, src, 'le défaut doit modifier la feuille');
    const doc = page();
    return [doc, pageRules(doc, { [FEUILLE]: css })];
}
const dansMedia = regle => src => src.replace('@media (max-width: 820px) {', m => `${m}\n    ${regle}`);
const ajoute = regle => src => `${src}\n${regle}\n`;
const lis = (doc, rules) => problemesLisibilite(doc, rules);
const place = (doc, rules) => problemesMiseEnPage(doc, rules);

// nom, défaut, contrôle, extraits attendus, préfixes absents
const DEFAUTS_CSS = [
    ['libellé à 10 px dans la @media de 820 px', dansMedia('.project-facts dt { font-size: 10px; }'), lis,
        ['375 px, dt : 10 px', '820 px, dt : 10 px'], ['1024 px, dt', '1440 px, dt']],
    ['libellé à 10 px par une règle plus spécifique posée plus loin', ajoute('.project-body .project-facts dt { font-size: 10px; }'), lis,
        ['375 px, dt : 10 px', '1440 px, dt : 10 px'], []],
    ['raccourci font à 9.5 px (la graisse 600 n\'est pas une taille)', remplace('font: 600 11px/1.9 var(--mono);', 'font: 600 9.5px/1.9 var(--mono);'), lis,
        ['1440 px, dt : 9.5 px'], []],
    ['entrée à 10 px et peu contrastée', remplace(/(\.project-facts dd \{[^}]*?)font-size: 13\.5px;([^}]*?)color: #a8b2c0;/, '$1font-size: 10px;$2color: #4b5361;'), lis,
        ['1440 px, dd : 10 px', '1440 px, dd : contraste'], []],
    ['phrase sur l\'IA en var(--dim)', remplace(/(\.page-head \.page-intro \{[^}]*?)color: #a8b2c0;/, '$1color: var(--dim);'), lis,
        ['1440 px, .page-intro : contraste 3.31:1 sur --bg'], []],
    ['règles du téléphone retirées', remplace(/\s*\.project-facts \{ grid-template-columns: 1fr; gap: 2px; \}\s*\.project-facts dd \{ margin-bottom: 10px; \}/, ''), place,
        ['375 px, .project-facts : grid-template-columns = max-content minmax(0, 1fr), attendu 1fr', '768 px, dd : margin-bottom = 0, attendu 10px'], ['1024 px', '1440 px']],
    ['grille des fiches retirée', remplace(/\.project-facts \{\s*display: grid;[^}]*\}/, ''), place,
        ['1440 px, .project-facts : display = undefined, attendu grid'], []],
    ['entrées en retrait (margin: 0 retiré)', remplace(/(\.project-facts dd \{\s*)margin: 0;/, '$1'), place,
        ['1440 px, dd : margin-left = undefined, attendu 0'], []],
    ['règle de la phrase sur l\'IA retirée', remplace(/\.page-head \.page-intro \{[^}]*\}/, ''), place,
        ['1440 px, .page-intro : max-width = undefined, attendu 60ch'], []],
    ['règle des libellés retirée (police, taille et couleur du body)', remplace(/\.project-facts dt \{[^}]*\}/, ''), place,
        ['1440 px, dt : font-family = var(--sans), attendu var(--mono)', '375 px, dt : font-size = 15px, attendu 11px',
            '1440 px, dt : text-transform = undefined, attendu uppercase', '1440 px, dt : color = var(--text), attendu var(--muted)'], []],
    ['libellés sans capitales', remplace(/(\.project-facts dt \{[^}]*?)\s*text-transform: uppercase;/, '$1'), place,
        ['375 px, dt : text-transform = undefined, attendu uppercase', '1440 px, dt : text-transform = undefined, attendu uppercase'], []],
    ['libellés dans la couleur du texte (contrastée, mais pas celle du brief)', remplace(/(\.project-facts dt \{[^}]*?)color: var\(--muted\);/, '$1color: var(--text);'), place,
        ['1440 px, dt : color = var(--text), attendu var(--muted)'], []],
    ['libellés dans la police du texte', remplace(/(\.project-facts dt \{[^}]*?)var\(--mono\)/, '$1var(--sans)'), place,
        ['1440 px, dt : font-family = var(--sans), attendu var(--mono)'], []],
    ['libellés en graisse 400', remplace('font: 600 11px/1.9 var(--mono);', 'font: 400 11px/1.9 var(--mono);'), place,
        ['1440 px, dt : font-weight = 400, attendu 600'], []],
    ['libellés en interligne 1.5', remplace('font: 600 11px/1.9 var(--mono);', 'font: 600 11px/1.5 var(--mono);'), place,
        ['1440 px, dt : line-height = 1.5, attendu 1.9'], []],
    ['libellés sans espacement des lettres', remplace(/(\.project-facts dt \{[^}]*?)\s*letter-spacing: \.1em;/, '$1'), place,
        ['1440 px, dt : letter-spacing = undefined, attendu .1em'], []],
    // En em, l'espacement hérité est une longueur calculée sur l'ancêtre :
    // 1,5 px depuis .project-body (15 px) au lieu de 1,1 px sur le libellé.
    ['espacement des lettres posé sur un ancêtre',
        src => ajoute('.project-body { letter-spacing: .1em; }')(src.replace(/(\.project-facts dt \{[^}]*?)\s*letter-spacing: \.1em;/, '$1')), place,
        ['1440 px, dt : letter-spacing = undefined, attendu .1em'], []],
    ['entrées en interligne 1.72 (l\'ancien .desc)', remplace(/(\.project-facts dd \{[^}]*?)line-height: 1\.65;/, '$1line-height: 1.72;'), place,
        ['1440 px, dd : line-height = 1.72, attendu 1.65'], []],
    ['entrées à 12 px', remplace(/(\.project-facts dd \{[^}]*?)font-size: 13\.5px;/, '$1font-size: 12px;'), place,
        ['1440 px, dd : font-size = 12px, attendu 13.5px'], []],
    ['entrées dans la couleur du texte (contrastée, mais pas celle du brief)', remplace(/(\.project-facts dd \{[^}]*?)color: #a8b2c0;/, '$1color: var(--text);'), place,
        ['1440 px, dd : color = var(--text), attendu #a8b2c0'], []],
    ['phrase sur l\'IA en 12px/1.3', remplace(/(\.page-head \.page-intro \{[^}]*?)font-size: 13\.5px;\s*line-height: 1\.6;/, '$1font-size: 12px;\n    line-height: 1.3;'), place,
        ['1440 px, .page-intro : font-size = 12px, attendu 13.5px', '1440 px, .page-intro : line-height = 1.3, attendu 1.6'], []],
    ['phrase sur l\'IA dans la couleur du texte', remplace(/(\.page-head \.page-intro \{[^}]*?)color: #a8b2c0;/, '$1color: var(--text);'), place,
        ['1440 px, .page-intro : color = var(--text), attendu #a8b2c0'], []],
    ['fiches sans marge basse', remplace(/(\.project-facts \{[^}]*?)margin: 0 0 16px;/, '$1margin: 0;'), place,
        ['1440 px, .project-facts : margin-bottom = 0, attendu 16px'], []]
];

for (const [nom, edit, controle, attendus, absents] of DEFAUTS_CSS) {
    test(`témoin : ${nom}, est signalé`, () => {
        const signale = controle(...avecFeuille(edit));
        for (const a of attendus) assert.ok(signale.some(p => p.includes(a)), `attendu « ${a} », signalé : ${JSON.stringify(signale)}`);
        for (const a of absents) assert.ok(!signale.some(p => p.startsWith(a)), `« ${a} » signalé à tort : ${JSON.stringify(signale)}`);
    });
}

// Contre-témoins : la même apparence écrite autrement, rien de signalé.
const valeurDe = nom => { const doc = page(); return resoudre(pageRules(doc), byTag(doc, 'html')[0], `var(${nom})`, 1440); };
const SANS_EFFET = [
    ['libellés en propriétés longues, police en clair, couleur en rgb()', remplace(/\.project-facts dt \{[^}]*\}/, () => `.project-facts dt {
    font-family: ${valeurDe('--mono')};
    font-weight: 600;
    font-size: 11px;
    line-height: 1.9;
    letter-spacing: .1em;
    text-transform: uppercase;
    color: rgb(${rgb(valeurDe('--muted')).join(', ')});
}`)],
    ['taille du libellé redonnée en font-size après le raccourci',
        remplace('font: 600 11px/1.9 var(--mono);', 'font: 600 10px/1.9 var(--mono);\n    font-size: 11px;')],
    ['couleurs des entrées et de la phrase en rgb()', src => src.replaceAll('color: #a8b2c0;', 'color: rgb(168, 178, 192);')],
    ['marges des entrées en longhand', remplace(/(\.project-facts dd \{\s*)margin: 0;/, '$1margin-left: 0; margin-bottom: 0;')]
];

for (const [nom, edit] of SANS_EFFET) {
    test(`contre-témoin : ${nom}, rien de signalé`, () => {
        const [doc, rules] = avecFeuille(edit);
        assert.deepEqual([...problemesLisibilite(doc, rules), ...problemesMiseEnPage(doc, rules)], []);
    });
}

/* ─── Pastilles posées sur une image ───────────────────────
   DÉMO et EN LIGNE (accueil), DÉMO VIDÉO et EN LIGNE (Projets) sont posées
   sur la vignette du projet, et ce qu'il y a sous elles change d'une image
   à l'autre. Relevé à la revue finale du lot 2 : sur la carte claire de
   FEMED, « EN LIGNE » (#7ddb92 sur rgba(20, 23, 28, .62)) tombait sous
   4,5:1. Pire cas : du blanc pur sous la pastille. Son fond, composé sur ce
   blanc, doit tenir 4,5:1 avec chaque couleur de texte qu'elle porte, à
   chaque largeur. Aucune image n'est décodée. */
const PASTILLES = {
    'index.html': { cadre: 'project-cover', classes: ['badge'] },
    'mesprojets.html': { cadre: 'project-media', classes: ['play-demo', 'badge-live'] }
};
const BLANC = [255, 255, 255];

// Couleur en [r, g, b, a] : formes de rgb(), ou rgba() ; null sinon.
function rgba(c) {
    const opaque = rgb(c);
    if (opaque) return [...opaque, 1];
    const m = /^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d*\.?\d+)\s*\)$/i.exec(c);
    return m ? [...m.slice(1, 4).map(Number), Number(m[4])] : null;
}
const composer = ([r, g, b, a], dessous) => [r, g, b].map((c, i) => c * a + dessous[i] * (1 - a));
const projetDe = n => { while (n && !n.attrs['data-project'] && !hasClass(n, 'project-section')) n = n.parent; return n?.attrs['data-project'] ?? n?.attrs.id; };

export function problemesPastilles(page, doc = loadPage(page), rules = pageRules(doc)) {
    const { cadre, classes } = PASTILLES[page];
    const pastilles = byClass(doc, cadre).flatMap(c => all(c, n => classes.some(k => hasClass(n, k))));
    if (!pastilles.length) return [`${page} : aucune pastille`];
    const out = new Set();
    for (const width of LARGEURS) {
        for (const el of pastilles) {
            const ici = `${page}, ${projetDe(el)} « ${norm(text(el))} »`;
            const [court, long] = ['background', 'background-color'].map(p => cascaded(rules, el, p, { width }));
            const fond = court !== undefined && long !== undefined ? null : rgba(resoudre(rules, el, court ?? long ?? 'transparent', width));
            if (!fond) { out.add(`${ici} : fond non géré (${court} / ${long})`); continue; }
            const c = herite(rules, el, 'color', width);
            const couleur = c ? rgb(resoudre(rules, c.el, c.v, width)) : [0, 0, 0];
            if (!couleur) { out.add(`${ici} : couleur non gérée (${c.v})`); continue; }
            const r = contraste(couleur, composer(fond, BLANC));
            if (r < SEUIL) out.add(`${ici} : contraste ${r.toFixed(2)}:1 sur blanc`);
        }
    }
    return [...out];
}

for (const page of Object.keys(PASTILLES)) {
    test(`${page} : pastilles posées sur une image, 4,5:1 même sur du blanc`, () => {
        assert.deepEqual(problemesPastilles(page), []);
    });
}

test('témoin : composition sur blanc (pastille verte de FEMED avec l\'ancien fond)', () => {
    const fond = composer(rgba('rgba(20, 23, 28, .62)'), BLANC);
    assert.equal(contraste(rgb('#7ddb92'), fond).toFixed(2), '2.97');
    assert.deepEqual(composer([20, 23, 28, 1], BLANC), [20, 23, 28]);
});

// Témoins : l'ancien fond (.62) remis dans une feuille, chaque pastille signalée.
const DEFAUTS_PASTILLES = [
    ['accueil, ancien fond', 'index.html', 'assets/css/accueil.css', ['index.html, femed « EN LIGNE »', 'index.html, sniper « DÉMO »']],
    ['Projets, ancien fond', 'mesprojets.html', 'assets/css/projets.css', ['mesprojets.html, femed « EN LIGNE »', 'mesprojets.html, aithan « DÉMO VIDÉO »']]
];
for (const [nom, page, feuille, attendus] of DEFAUTS_PASTILLES) {
    test(`témoin des pastilles : ${nom}, est signalé`, () => {
        const src = readText(feuille), css = src.replace(/(\.(?:badge|play-demo|badge-live) \{[^}]*?background: )rgba\(20, 23, 28, [.\d]+\)/g, '$1rgba(20, 23, 28, .62)');
        assert.notEqual(css, src, 'le défaut doit modifier la feuille');
        const doc = loadPage(page), signale = problemesPastilles(page, doc, pageRules(doc, { [feuille]: css }));
        for (const a of attendus) assert.ok(signale.some(p => p.startsWith(`${a} : contraste`)), `attendu « ${a} », signalé : ${JSON.stringify(signale)}`);
    });
}

/* ─── VOIR PLUS SUR GITHUB : de l'air avant le pied de page ──
   Revue finale du lot 2 (Edge, 26/11) : le cadre en pointillés touchait la
   bordure du pied de page (0 px) à toutes les largeurs. Sous lui, le même
   espace qu'entre le contenu d'une fiche et son filet : le padding bas des
   fiches à cette largeur (34 px sur ordinateur, 26 px sur téléphone). */
export function ecartsPlusSurGithub(doc = page(), rules = pageRules(doc)) {
    const [plus] = byClass(doc, 'more-projects'), fiche = byClass(doc, 'project-section').at(-1);
    if (!plus || !fiche) return ['cadre VOIR PLUS SUR GITHUB ou dernière fiche introuvable'];
    const out = [];
    for (const width of LARGEURS) {
        const marge = cascaded(rules, plus, 'margin-bottom', { width }) ?? '0';
        const rythme = cascaded(rules, fiche, 'padding-bottom', { width });
        if (marge !== rythme) out.push(`${width} px : ${marge} sous le cadre, attendu ${rythme} (padding bas des fiches)`);
    }
    return out;
}

test('VOIR PLUS SUR GITHUB : sous le cadre, l\'espace des fiches avant le pied de page, à chaque largeur', () => {
    assert.deepEqual(ecartsPlusSurGithub(), []);
});

const DEFAUTS_PLUS = [
    ['cadre collé au pied de page (marge basse 0)', ajoute('.more-projects { margin-bottom: 0; }'), ['375 px : 0 sous le cadre, attendu 26px', '1440 px : 0 sous le cadre, attendu 34px']],
    ['marge de l\'ordinateur gardée sur téléphone', ajoute('@media (max-width: 820px) { .more-projects { margin-bottom: 34px; } }'), ['375 px : 34px sous le cadre, attendu 26px']]
];
for (const [nom, edit, attendus] of DEFAUTS_PLUS) {
    test(`témoin : VOIR PLUS SUR GITHUB, ${nom}, est signalé`, () => {
        const signale = ecartsPlusSurGithub(...avecFeuille(edit));
        for (const a of attendus) assert.ok(signale.some(p => p.startsWith(a)), `attendu « ${a} », signalé : ${JSON.stringify(signale)}`);
    });
}

/* ─── Bouton de démo et texte écrit dans la vignette ───────
   Revue finale du lot 2 (Edge, 26/11) : à 375 px, « DÉMO VIDÉO » recouvrait
   la fin du mot « Roles » écrit dans la vignette de Battle of Roles (17 ×
   16 px). Le bouton est posé en haut à droite de l'image, qui remplit son
   cadre (16:10, comme les vignettes). Pour chaque largeur de cadre de 274
   (écran de 320 px) à 760 px, sa boîte, tirée de la cascade (@container
   compris), doit rester à 2 px au moins de chaque texte écrit dans
   l'image. Libellé en chasse fixe de 0,6 em, la plus large des polices de
   --mono (SF Mono, Menlo ; Consolas, sous Windows, fait 0,55 em), plus
   l'espacement des lettres ; icône de 1 em ; gap entre les éléments flex.
   Les boîtes de texte ont été relevées le 26/11 dans les images (pixels
   dont le canal le plus fort dépasse 70 sur leur fond sombre, dans chaque
   bloc de texte repéré à l'œil), en px de l'image d'origine : une vignette
   changée doit être relevée de nouveau, d'où l'empreinte de chaque
   fichier. Sniper n'a aucun texte dans son image. */
const TEXTES_VIGNETTES = {
    sniper: { image: 'assets/img/sniper.webp', sha256: 'cb3e77b4524f', taille: [1280, 800], textes: {} },
    aithan: { image: 'assets/img/aithan.webp', sha256: '6883be33d334', taille: [1152, 720], textes: {
        '◆ RÉFLEXION': [551, 31, 620, 42], recall_memory: [531, 277, 642, 298] } },
    battle: { image: 'assets/img/battle-of-roles.webp', sha256: 'dc5ff5dd7999', taille: [1280, 800], textes: {
        'TROIS RÔLES · UN TRÔNE': [510, 33, 764, 40], 'Battle of Roles': [364, 70, 918, 150],
        'Chaque carte jouée…': [397, 166, 884, 183], "SE CONNECTER · S'INSCRIRE · JOUER EN INVITÉ": [339, 216, 907, 264],
        'Contempler le panthéon…': [510, 289, 769, 302], "L'ARÈNE DES RÔLES": [516, 402, 759, 418],
        'Survole-les…': [561, 433, 719, 445], 'MAGE': [317, 630, 468, 696], 'CHEVALIER': [542, 630, 739, 700], 'LOUP': [766, 630, 902, 700] } }
};
const CADRES = [274, 760], CHASSE = 0.6, MARGE_TEXTE = 2;
const empreinte = rel => createHash('sha256').update(readFileSync(new URL(rel, ROOT))).digest('hex').slice(0, 12);
const longueur = (v, em) => {
    const m = /^(-?\d*\.?\d+)(px|em)?$/.exec(v ?? '');
    if (!m || (m[2] === undefined && Number(m[1]) !== 0)) throw new Error(`longueur non gérée : ${v}`);
    return Number(m[1]) * (m[2] === 'em' ? em : 1);
};

// Le bouton dans un cadre de largeur `container` : largeur, haut, retrait à
// droite, hauteur et libellé visible.
function bouton(rules, b, width, container) {
    const env = { width, container }, get = (el, p) => cascaded(rules, el, p, env);
    const fs = longueur(get(b, 'font-size'), 16);
    const lh = get(b, 'line-height'), ligne = /^\d*\.?\d+$/.test(lh) ? Number(lh) * fs : longueur(lh, fs);
    const ls = get(b, 'letter-spacing') === undefined ? 0 : longueur(get(b, 'letter-spacing'), fs);
    const bord = Number(/(\d*\.?\d+)px/.exec(get(b, 'border') ?? '0px')[1]);
    const pad = cote => longueur(get(b, `padding-${cote}`) ?? '0', fs);
    // Éléments flex : enfants affichés, et chaque suite de texte entre eux.
    const items = [];
    let suite = '';
    const fin = () => { if (norm(suite)) items.push({ texte: norm(suite) }); suite = ''; };
    for (const n of b.children) {
        if (n.tag === '#text') { suite += n.text; continue; }
        fin();
        if (get(n, 'display') === 'none') continue;
        items.push(n.tag === 'svg' ? { icone: longueur(get(n, 'width'), fs) } : { texte: norm(text(n)) });
    }
    fin();
    const largeur = 2 * bord + pad('left') + pad('right') + longueur(get(b, 'gap') ?? '0', fs) * (items.length - 1)
        + items.reduce((t, it) => t + (it.icone ?? [...it.texte].length * (CHASSE * fs + ls)), 0);
    return { largeur, haut: longueur(get(b, 'top'), fs), retrait: longueur(get(b, 'right'), fs),
             hauteur: 2 * bord + pad('top') + pad('bottom') + ligne, libelle: items.filter(it => it.texte).map(it => it.texte).join(' ') };
}

// Seuils des @container de la feuille : entre deux seuils, la cascade ne
// change pas ; le bouton n'est donc lu qu'une fois par plage (sinon, des
// dizaines de milliers de lectures de la cascade).
const seuilsConteneur = rules => [...new Set(rules.flatMap(r => r.at).filter(a => a.startsWith('@container'))
    .flatMap(a => [...a.matchAll(/(\d+(?:\.\d+)?)px/g)].map(m => Number(m[1]))))];
function boiteBouton(rules, b, width, container, memo) {
    const cle = [width, ...memo.seuils.map(s => (container <= s ? 1 : 0) + (container >= s ? 2 : 0))].join();
    if (!memo.lus.has(cle)) memo.lus.set(cle, bouton(rules, b, width, container));
    const { largeur, haut, retrait, hauteur, libelle } = memo.lus.get(cle);
    return { boite: [container - retrait - largeur, haut, container - retrait, haut + hauteur], libelle };
}

export function boutonsSurTexte(doc = page(), rules = pageRules(doc), cadres = CADRES) {
    const out = [];
    for (const fiche of byClass(doc, 'project-section')) {
        const [b] = byClass(fiche, 'play-demo');
        if (!b) continue;
        const id = fiche.attrs.id, v = TEXTES_VIGNETTES[id];
        const img = byTag(byClass(fiche, 'project-media')[0] ?? fiche, 'img')[0];
        if (!v) { out.push(`${id} : textes de la vignette jamais relevés`); continue; }
        if (img?.attrs.src !== v.image) { out.push(`${id} : vignette ${img?.attrs.src}, textes relevés sur ${v.image}`); continue; }
        if (empreinte(v.image) !== v.sha256) { out.push(`${id} : ${v.image} a changé, ses textes sont à relever de nouveau`); continue; }
        const touches = new Map();   // « libellé sur texte » -> largeurs de cadre
        const memo = { seuils: seuilsConteneur(rules), lus: new Map() };
        for (const width of LARGEURS) {
            for (let w = cadres[0]; w <= cadres[1]; w++) {
                const { boite: [x0, y0, x1, y1], libelle } = boiteBouton(rules, b, width, w, memo);
                const k = w / v.taille[0];
                for (const [nom, [a0, b0, a1, b1]] of Object.entries(v.textes)) {
                    const dx = Math.max(a0 * k - x1, x0 - a1 * k), dy = Math.max(b0 * k - y1, y0 - b1 * k);
                    if (Math.max(dx, dy) < MARGE_TEXTE) {
                        const cle = `« ${libelle} » sur « ${nom} »`;
                        touches.set(cle, [...(touches.get(cle) ?? []), w]);
                    }
                }
            }
        }
        for (const [cle, ws] of touches) out.push(`${id} : ${cle}, cadres de ${Math.min(...ws)} à ${Math.max(...ws)} px`);
    }
    return out;
}

test('Projets : le bouton de démo reste à 2 px au moins du texte écrit dans sa vignette, cadres de 274 à 760 px', () => {
    assert.deepEqual(boutonsSurTexte(), []);
});

const DEFAUTS_BOUTON_TEXTE = [
    ['libellé long gardé partout (bloc @container retiré)', () => avecFeuille(remplace(/@container \(max-width: 430px\) \{[\s\S]*?\n\}/, '')),
        'battle : « DÉMO VIDÉO » sur « Battle of Roles », cadres de 274 à 413 px'],
    ['libellé court seulement sous 380 px', () => avecFeuille(remplace('@container (max-width: 430px)', '@container (max-width: 380px)')),
        'battle : « DÉMO VIDÉO » sur « Battle of Roles », cadres de 381 à 413 px'],
    ['vignette de Battle of Roles remplacée', () => [pageModifiee(remplace('src="assets/img/battle-of-roles.webp"', 'src="assets/img/sniper.webp"'))],
        'battle : vignette assets/img/sniper.webp, textes relevés sur assets/img/battle-of-roles.webp']
];
for (const [nom, defaut, attendu] of DEFAUTS_BOUTON_TEXTE) {
    test(`témoin : bouton de démo, ${nom}, est signalé`, () => {
        const signale = boutonsSurTexte(...defaut());
        assert.ok(signale.includes(attendu), `attendu « ${attendu} », signalé : ${JSON.stringify(signale)}`);
    });
}

/* Première vignette de Projets : dans le premier écran à toutes les
   largeurs (revue finale du lot 2), elle se charge d'emblée et en
   priorité ; les suivantes, sous la ligne de flottaison, restent en
   chargement différé. */
export function ecartsChargement(doc = page()) {
    return byClass(doc, 'project-section').flatMap((fiche, i) => {
        const img = byTag(byClass(fiche, 'project-media')[0] ?? fiche, 'img')[0], a = img?.attrs ?? {};
        const attendu = i === 0 ? { loading: 'eager', fetchpriority: 'high' } : { loading: 'lazy', fetchpriority: undefined };
        return isDeepStrictEqual({ loading: a.loading, fetchpriority: a.fetchpriority }, attendu) ? []
            : [`${fiche.attrs.id} : loading=${a.loading}, fetchpriority=${a.fetchpriority}`];
    });
}

test('Projets : première vignette chargée d\'emblée et en priorité, les autres en différé', () => {
    assert.deepEqual(ecartsChargement(), []);
});

test('témoin : première vignette en lazy, vignette suivante en eager, signalées', () => {
    const doc = pageModifiee(src => src.replace(/(src="assets\/img\/sniper\.webp"[^>]*?) loading="eager" fetchpriority="high"/, '$1 loading="lazy"')
        .replace(/(src="assets\/img\/femed\.webp"[^>]*?) loading="lazy"/, '$1 loading="eager"'));
    assert.deepEqual(ecartsChargement(doc), ['sniper : loading=lazy, fetchpriority=undefined', 'femed : loading=eager, fetchpriority=undefined']);
});

/* Flou sous une pastille opaque : DÉMO, DÉMO VIDÉO et EN LIGNE ont un fond
   à 97 % (plus haut) ; un backdrop-filter dessous ne se voit plus et coûte
   à chaque survol de l'image, qui s'agrandit (revue finale du lot 2). Une
   pastille dont le fond couvre 90 % au moins ne pose pas de flou. */
export function flousInutiles(page, doc = loadPage(page), rules = pageRules(doc)) {
    const { cadre, classes } = PASTILLES[page];
    const out = new Set();
    for (const el of byClass(doc, cadre).flatMap(c => all(c, n => classes.some(k => hasClass(n, k))))) {
        for (const width of LARGEURS) {
            const fond = rgba(resoudre(rules, el, cascaded(rules, el, 'background', { width }) ?? cascaded(rules, el, 'background-color', { width }) ?? 'transparent', width));
            for (const p of ['backdrop-filter', '-webkit-backdrop-filter']) {
                const v = cascaded(rules, el, p, { width });
                if (fond?.[3] >= 0.9 && v !== undefined && v !== 'none') out.add(`${page}, ${projetDe(el)} « ${norm(text(el))} » : ${p} ${v} sous un fond opaque`);
            }
        }
    }
    return [...out];
}

for (const page of Object.keys(PASTILLES)) {
    test(`${page} : pas de flou sous les pastilles opaques`, () => {
        assert.deepEqual(flousInutiles(page), []);
    });
}

test('témoin : flou remis sous la pastille EN LIGNE de Projets, signalé', () => {
    const doc = loadPage('mesprojets.html'), css = `${readText(FEUILLE)}\n.badge-live { backdrop-filter: blur(8px); }\n`;
    assert.deepEqual(flousInutiles('mesprojets.html', doc, pageRules(doc, { [FEUILLE]: css })), ['mesprojets.html, femed « EN LIGNE » : backdrop-filter blur(8px) sous un fond opaque']);
});

/* Focus clavier des boutons de démo : l'ombre à 16 % d'accent faisait
   1,18:1, presque invisible (revue finale du lot 2). Au focus clavier,
   un contour plein de 2 px au moins, à 3:1 au moins (non-texte, WCAG
   1.4.11) sur du blanc comme sur du noir, l'image passant sous lui, et
   tout entier dans le cadre de la vignette (overflow: hidden). L'état
   :focus-visible est rendu par une classe posée sur le bouton, les
   sélecteurs :focus-visible réécrits en cette classe : même spécificité. */
const AU_FOCUS = 'etat-focus-visible';
const auFocus = rules => rules.map(r => ({ ...r, selectors: r.selectors.map(s => s.replace(/:focus-visible(?![\w-])/g, `.${AU_FOCUS}`)) }));
const NOIR = [0, 0, 0];
export function ecartsFocusDemo(doc = page(), rules = pageRules(doc)) {
    const boutons = byClass(doc, 'play-demo');
    if (!boutons.length) return ['aucun bouton de démo'];
    const regles = auFocus(rules), out = new Set();
    for (const b of boutons) {
        const avant = b.attrs.class;
        b.attrs.class = `${avant} ${AU_FOCUS}`;
        try {
            for (const width of LARGEURS) {
                const ici = `${width} px, ${b.attrs['data-video']}`;
                const o = cascaded(regles, b, 'outline', { width }) ?? 'none';
                const t = o.split(/\s+/);
                const epaisseur = Number(/^(\d*\.?\d+)px$/.exec(t.find(x => /px$/.test(x)) ?? '')?.[1] ?? 0);
                const style = t.find(x => /^(none|hidden|dotted|dashed|solid|double|groove|ridge|inset|outset|auto)$/.test(x)) ?? 'none';
                const brut = t.find(x => x.startsWith('var(') || x.startsWith('#') || x.startsWith('rgb'));
                const couleur = brut ? rgb(resoudre(rules, b, brut, width)) : null;
                if (style !== 'solid' || epaisseur < 2) { out.add(`${ici} : contour « ${o} » au focus, pas plein de 2 px`); continue; }
                if (!couleur) { out.add(`${ici} : couleur du contour non gérée (${brut})`); continue; }
                for (const [nom, fond] of [['blanc', BLANC], ['noir', NOIR]]) {
                    const r = contraste(couleur, fond);
                    if (r < 3) out.add(`${ici} : contour à ${r.toFixed(2)}:1 sur du ${nom}`);
                }
                const ecart = Number(/^(-?\d*\.?\d+)px$/.exec(cascaded(regles, b, 'outline-offset', { width }) ?? '0px')?.[1] ?? 0);
                for (const container of [300, 600]) {
                    const env = { width, container };
                    for (const cote of ['top', 'right']) {
                        const v = Number(/^(\d*\.?\d+)px$/.exec(cascaded(regles, b, cote, env) ?? '')?.[1] ?? 0);
                        if (v < ecart + epaisseur) out.add(`${ici}, cadre de ${container} px : contour rogné par le cadre (${cote} ${v} px)`);
                    }
                }
            }
        } finally {
            b.attrs.class = avant;
        }
    }
    return [...out];
}

test('boutons de démo : au focus clavier, contour plein de 2 px, 3:1 sur blanc comme sur noir, dans le cadre', () => {
    assert.deepEqual(ecartsFocusDemo(), []);
});

const DEFAUTS_FOCUS = [
    ['outline: none au focus (état d\'avant)', ajoute('.play-demo:focus-visible { outline: none; }'), '1440 px, assets/video/sniper.mp4 : contour « none » au focus'],
    ['contour en --line-2, trop pâle', ajoute('.play-demo:focus-visible { outline: 2px solid var(--line-2); }'), '1440 px, assets/video/aithan.mp4 : contour à 2.07:1 sur du noir'],
    ['contour de 1 px', ajoute('.play-demo:focus-visible { outline: 1px solid var(--accent); }'), '375 px, assets/video/battle-of-roles.mp4 : contour « 1px solid var(--accent) » au focus'],
    // 8 px d'écart et 2 px d'épaisseur : 10 px, plus que les 9 px du bouton au bord d'un cadre étroit.
    ['contour à 8 px d\'écart, rogné par le cadre étroit', ajoute('.play-demo:focus-visible { outline-offset: 8px; }'), '375 px, assets/video/sniper.mp4, cadre de 300 px : contour rogné par le cadre (top 9 px)']
];
for (const [nom, edit, attendu] of DEFAUTS_FOCUS) {
    test(`témoin : focus des boutons de démo, ${nom}, signalé`, () => {
        const signale = ecartsFocusDemo(...avecFeuille(edit));
        assert.ok(signale.some(p => p.startsWith(attendu)), `attendu « ${attendu} », signalé : ${JSON.stringify(signale)}`);
    });
}

/* ─── Ordre de lecture des fiches ──────────────────────────
   Une fiche sur deux montre son image à droite sur ordinateur. Revue
   finale du lot 2 : AITHAN et Battle of Roles l'y mettaient avec order: 2,
   l'image restant avant le texte dans le HTML ; Tab atteignait « DÉMO
   VIDÉO », à droite, avant le lien GitHub, à gauche (mesuré dans Edge à
   1440 px). Ces fiches ont désormais le texte avant l'image dans le HTML.
   Ordre à l'écran : celui de la grille, auto-placée (ordre du document
   modifié par order) ; image à gauche puis à droite en alternance sur
   ordinateur, au-dessus du texte sur téléphone. Sur ordinateur, l'ordre du
   DOM est celui de l'écran, dans tous les navigateurs. Sur téléphone,
   l'image des fiches paires remonte par order : reading-flow: grid-order
   y rend au clavier l'ordre de l'écran (Chrome et Edge 137 et plus ; ailleurs,
   Tab y lit le texte avant l'image). */
const ORDINATEURS = LARGEURS.filter(w => w > 820);
const partiesDe = fiche => fiche.children.filter(n => !n.tag.startsWith('#') && (hasClass(n, 'project-media') || hasClass(n, 'project-body')));
const nomPartie = n => hasClass(n, 'project-media') ? 'image' : 'texte';
export function ecartsOrdreFiches(doc = page(), rules = pageRules(doc)) {
    const out = [];
    byClass(doc, 'project-section').forEach((fiche, i) => {
        const id = fiche.attrs.id, parties = partiesDe(fiche);
        if (parties.length !== 2) { out.push(`${id} : image et texte attendus, ${parties.length} parties`); return; }
        for (const width of LARGEURS) {
            const env = { width }, ici = `${id}, ${width} px`;
            for (const p of parties) {
                for (const prop of ['grid-column', 'grid-row', 'grid-area']) {
                    if (cascaded(rules, p, prop, env) !== undefined) out.push(`${ici} : ${nomPartie(p)} placée par ${prop}, ordre de la grille non modélisé`);
                }
            }
            const ordre = p => Number(cascaded(rules, p, 'order', env) ?? 0);
            const ecran = [...parties].sort((a, b) => ordre(a) - ordre(b)).map(nomPartie);
            const dom = parties.map(nomPartie);
            const attendu = width > 820 && i % 2 === 1 ? ['texte', 'image'] : ['image', 'texte'];
            if (!isDeepStrictEqual(ecran, attendu)) out.push(`${ici} : à l'écran ${ecran.join(' puis ')}, attendu ${attendu.join(' puis ')}`);
            const flux = cascaded(rules, fiche, 'reading-flow', env) === 'grid-order';
            const clavier = flux ? ecran : dom;
            if (!isDeepStrictEqual(clavier, ecran)) out.push(`${ici} : au clavier ${clavier.join(' puis ')}, à l'écran ${ecran.join(' puis ')}`);
            else if (ORDINATEURS.includes(width) && !isDeepStrictEqual(dom, ecran)) out.push(`${ici} : DOM ${dom.join(' puis ')}, à l'écran ${ecran.join(' puis ')} (rattrapé par reading-flow, Chromium seul)`);
        }
    });
    return out;
}

test('fiches : ordre à l\'écran inchangé, et ordre de tabulation = ordre à l\'écran (DOM sur ordinateur, reading-flow sur téléphone)', () => {
    assert.deepEqual(ecartsOrdreFiches(), []);
});

// L'image d'une fiche remise avant son texte dans le HTML (état d'avant).
const imageAvant = id => src => {
    const debut = src.indexOf(`id="${id}">`), fin = src.indexOf('</article>', debut), art = src.slice(debut, fin);
    const t = art.indexOf('<div class="project-body">'), m = art.indexOf('<div class="project-media">');
    const texte = art.slice(t, m).trimEnd(), image = art.slice(m).trimEnd();
    return src.slice(0, debut) + art.slice(0, t) + image + '\n                ' + texte + '\n            ' + src.slice(fin);
};
const avecPageEtFeuille = (editPage, editFeuille = s => s) => {
    const doc = pageModifiee(editPage), css = editFeuille(readText(FEUILLE));
    return [doc, pageRules(doc, { [FEUILLE]: css })];
};
const DEFAUTS_ORDRE = [
    ['image d\'AITHAN avant son texte, sans order (image à gauche)', () => avecPageEtFeuille(imageAvant('aithan')),
        "aithan, 1440 px : à l'écran image puis texte, attendu texte puis image"],
    ['état d\'avant : image d\'AITHAN avant son texte, poussée à droite par order: 2', () => avecPageEtFeuille(imageAvant('aithan'),
        ajoute('@media (min-width: 821px) { .project-section:nth-child(even) .project-media { order: 2; } }')),
        "aithan, 1440 px : au clavier image puis texte, à l'écran texte puis image"],
    ['le même, rattrapé par reading-flow à toutes les largeurs', () => avecPageEtFeuille(imageAvant('battle'),
        ajoute('.project-section { reading-flow: grid-order; } @media (min-width: 821px) { .project-section:nth-child(even) .project-media { order: 2; } }')),
        "battle, 1024 px : DOM image puis texte, à l'écran texte puis image (rattrapé par reading-flow, Chromium seul)"],
    ['reading-flow retiré du téléphone', () => avecFeuille(remplace(/\s*\.project-section \{ reading-flow: grid-order; \}/, '')),
        "battle, 375 px : au clavier texte puis image, à l'écran image puis texte"],
    ['image de Battle sous son texte sur téléphone', () => avecFeuille(remplace(/\s*\.project-body \+ \.project-media \{ order: -1; \}/, '')),
        "battle, 768 px : à l'écran texte puis image, attendu image puis texte"]
];
for (const [nom, defaut, attendu] of DEFAUTS_ORDRE) {
    test(`témoin : ordre des fiches, ${nom}, est signalé`, () => {
        const signale = ecartsOrdreFiches(...defaut());
        assert.ok(signale.includes(attendu), `attendu « ${attendu} », signalé : ${JSON.stringify(signale)}`);
    });
}
