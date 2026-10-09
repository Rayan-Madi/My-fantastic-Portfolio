import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, byClass, byTag, byId, all, text, norm, parseHTML, fileExists, readText } from './helpers/html.mjs';
import { loadCSS, rulesFor } from './helpers/css.mjs';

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
    for (const d of e.dd) if ([...d].length > 140 || !d) p.push(`entrée de ${[...d].length} caractères`);
    if (!byClass(fiche, 'project-kicker').length || !byTag(fiche, 'h2').length) p.push('sur-titre ou titre absent');
    return p;
}

test('témoin : une fiche à pavé ou trop longue est refusée', () => {
    assert.deepEqual(problemesFiche(parseHTML('<article><p class="project-kicker">A</p><h2>B</h2><p class="desc">…</p></article>')), ['pas de dl.project-facts']);
    const long = 'x'.repeat(141);
    const doc = parseHTML(`<article><p class="project-kicker">A</p><h2>B</h2><dl class="project-facts"><dt>Contexte</dt><dd>${long}</dd><dt>Mon rôle</dt><dd>a</dd><dt>Résultat</dt><dd>b</dd></dl></article>`);
    assert.match(problemesFiche(doc).join(), /141 caractères/);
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

test('Tout Night : lien vers la version Docker', () => {
    const liens = byTag(byId(page(), 'toutnight'), 'a').map(a => a.attrs.href);
    assert.ok(liens.includes('https://github.com/Rayan-Madi/Tout-Night-'));
    assert.ok(liens.includes('https://github.com/Rayan-Madi/Tout-Night-Version-Docker-'));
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

// Taille en px d'une règle, lue dans font-size ou dans le raccourci font
// (« 600 11px/1.9 … » : la graisse 600 n'est pas une taille).
const taillePx = decls => Number((decls['font-size'] ?? decls.font ?? '').match(/(\d+(?:\.\d+)?)px/)?.[1] ?? NaN);

test('témoin : la graisse du raccourci font n\'est pas prise pour une taille', () => {
    assert.equal(taillePx({ font: '600 9.5px/1 var(--mono)' }), 9.5);
    assert.ok(!(taillePx({ font: '600 9.5px/1 var(--mono)' }) >= 11));
});

test('CSS : libellés à 11 px au moins, entrées sans retrait', () => {
    const r = loadCSS('assets/css/projets.css');
    const dt = rulesFor(r, '.project-facts dt', { media: null })[0];
    assert.ok(dt, 'règle .project-facts dt absente');
    assert.ok(taillePx(dt.decls) >= 11, `libellé à ${taillePx(dt.decls)} px`);
    assert.equal(rulesFor(r, '.project-facts dd', { media: null })[0]?.decls.margin, '0');
});

test('plus aucune trace du site vitrine', () => {
    assert.equal(fileExists('assets/img/site-vitrine.webp'), false);
    for (const f of ['index.html', 'mesprojets.html', 'proto/accueil.html']) assert.doesNotMatch(readText(f), /vitrine/i, f);
});
