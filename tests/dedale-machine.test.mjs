import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creerMachine, lirePrefs, marqueur, touche, lire, ecrire, CLES } from '../assets/js/bot/machine.js';
import { scenario } from '../assets/js/bot/scenario.js';

// Stockage factice qui se comporte comme Storage : getItem rend null si la clé manque.
function stockage(init = {}) {
    const m = new Map(Object.entries(init).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]));
    return {
        getItem: k => m.has(k) ? m.get(k) : null,
        setItem: (k, v) => { m.set(k, String(v)); },
        removeItem: k => { m.delete(k); },
        lu: k => m.has(k) ? JSON.parse(m.get(k)) : null
    };
}
// Données de site bloquées : chaque accès lève, comme le navigateur.
const bloque = () => ({
    getItem() { throw new Error('SecurityError'); },
    setItem() { throw new Error('SecurityError'); },
    removeItem() { throw new Error('SecurityError'); }
});
// utilisable() comme dans dedale.js : la cible d'une autre page est absente, donc inutilisable.
const surPage = (page, sauf = []) => sel => scenario.visite.some(e => e.page === page && e.cible === sel) && !sauf.includes(sel);
function machine({ page = 'accueil', local = stockage(), session = stockage(), utilisable = surPage(page) } = {}) {
    return { m: creerMachine({ scenario, page, local, session, utilisable }), local, session };
}
const libelles = v => v?.boutons.map(b => b.label);
// Le bouton de la bulle (choix ou pied) qui porte ce libellé, cliqué : dedale.js envoie son ev.
const cliquer = (m, label) => {
    const v = m.vue(), b = [...(v?.boutons ?? []), v?.pied].filter(x => x?.label === label);
    assert.equal(b.length, 1, `un bouton « ${label} » attendu (état ${m.etat.nom})`);
    return m.envoyer(b[0].ev);
};
// Le bouton qui fait avancer (next ou finish), cliqué.
const avancer = m => {
    const b = m.vue()?.boutons.find(x => x.type === 'next' || x.type === 'finish');
    assert.ok(b, `aucun bouton pour avancer (état ${m.etat.nom})`);
    return m.envoyer(b.ev);
};
const ouvrirVisite = m => { m.envoyer({ type: 'ouvrir' }); return cliquer(m, 'Visite guidée (1 min)'); };
const DEFAUT = { v: 1, dismissed: false, done: false, hidden: false };

/* ─── Préférences, marqueur, stockage protégé ─────────── */

test('préférences : valeurs par défaut, version 1 seulement, stockage illisible ou bloqué sans erreur', () => {
    assert.deepEqual(lirePrefs(stockage()), DEFAUT);
    assert.deepEqual(lirePrefs(stockage({ dedale: { v: 1, dismissed: true, done: false, hidden: true } })), { ...DEFAUT, dismissed: true, hidden: true });
    assert.deepEqual(lirePrefs(stockage({ dedale: { v: 2, dismissed: true } })), DEFAUT, 'autre version : ignorée');
    assert.deepEqual(lirePrefs(stockage({ dedale: '{pas du json' })), DEFAUT);
    assert.deepEqual(lirePrefs(stockage({ dedale: { v: 1, done: 'oui' } })), DEFAUT, 'seul true compte');
    assert.deepEqual(lirePrefs(stockage({ dedale: { v: 1, dismissed: 'oui', hidden: 1 } })), DEFAUT, 'seul true compte, dismissed et hidden aussi');
    assert.deepEqual(lirePrefs(bloque()), DEFAUT);
    assert.equal(lire(bloque(), 'x'), null);
    assert.equal(ecrire(bloque(), 'x', 1), false);
    const s = stockage();
    assert.equal(ecrire(s, 'x', { a: 1 }), true);
    assert.deepEqual(lire(s, 'x'), { a: 1 });
    assert.equal(ecrire(s, 'x', null), true);
    assert.equal(s.getItem('x'), null, 'null efface la clé');
});

test('marqueur : « ? » si done, rien si dismissed, « ! » sinon (6.4)', () => {
    assert.equal(marqueur({ done: true, dismissed: true }), '?');
    assert.equal(marqueur({ done: true, dismissed: false }), '?');
    assert.equal(marqueur({ done: false, dismissed: true }), '');
    assert.equal(marqueur({ done: false, dismissed: false }), '!');
});

/* ─── Diagramme 6.4, hors visite ──────────────────────── */

test('repos → clic → menu : texte, trois choix, Masquer le guide', () => {
    const { m } = machine();
    assert.deepEqual([m.etat, m.vue(), m.marqueur()], [{ nom: 'repos' }, null, '!']);
    assert.deepEqual(m.envoyer({ type: 'ouvrir' }), []);
    const v = m.vue();
    assert.equal(m.etat.nom, 'menu');
    assert.equal(v.texte, 'Bonjour ! Je suis Dédale, le guide de ce portfolio. Je vous fais visiter ?');
    assert.deepEqual(libelles(v), ['Visite guidée (1 min)', 'Une question précise', 'Non merci']);
    assert.equal(v.pied?.label, 'Masquer le guide');
});

test('menu → Non merci, Échap ou × : repos, dismissed posé et mémorisé, plus de marqueur', () => {
    const cas = { 'Non merci': m => cliquer(m, 'Non merci'), 'Échap': m => m.envoyer({ type: 'echap' }), '×': m => m.envoyer({ type: 'fermer' }) };
    for (const [nom, fermer] of Object.entries(cas)) {
        const { m, local } = machine();
        m.envoyer({ type: 'ouvrir' });
        assert.deepEqual(fermer(m), [], nom);
        assert.equal(m.etat.nom, 'repos', nom);
        assert.equal(m.marqueur(), '');
        assert.deepEqual(local.lu(CLES.prefs), { ...DEFAUT, dismissed: true });
        // prefs (interface du plan) : une copie, la modifier ne change pas Dédale.
        assert.deepEqual(m.prefs, { ...DEFAUT, dismissed: true }, `${nom} : prefs`);
        m.prefs.dismissed = false;
        assert.equal(m.marqueur(), '', `${nom} : prefs est une copie`);
        assert.equal(creerMachine({ scenario, page: 'projets', local, session: stockage() }).marqueur(), '', 'mémorisé d\'une page à l\'autre');
    }
});

// Décision du 07/10 (spec 2) : le « ! » disparaît dès que le visiteur a interagi avec Dédale sans finir la visite.
// Avant la revue finale, dismissed n'était posé qu'à la fermeture de la bulle : menu ouvert, question posée, GitHub
// ouvert ou CV téléchargé, puis lien de la barre vers une autre page, et le « ! » revenait.
test('premier clic sur Dédale : dismissed posé et mémorisé, plus de « ! » sur la page suivante, bulle laissée ouverte ou non', () => {
    const cas = {
        'menu ouvert': () => {},
        'question posée': m => { m.envoyer({ type: 'questions' }); m.envoyer({ type: 'question', i: 0 }); },
        'GitHub ouvert': m => { m.envoyer({ type: 'questions' }); m.envoyer({ type: 'question', i: 4 }); m.envoyer(m.vue().boutons[0].ev); },
        'CV téléchargé': m => { m.envoyer({ type: 'questions' }); m.envoyer({ type: 'question', i: 5 }); m.envoyer(m.vue().boutons[0].ev); }
    };
    for (const [nom, suite] of Object.entries(cas)) {
        const { m, local, session } = machine();
        assert.equal(m.marqueur(), '!', nom);
        m.envoyer({ type: 'ouvrir' });
        suite(m);
        assert.deepEqual(local.lu(CLES.prefs), { ...DEFAUT, dismissed: true }, `${nom} : mémorisé`);
        const p = machine({ page: 'projets', local, session }).m;
        p.reprendre();
        assert.deepEqual([p.etat.nom, p.marqueur()], ['repos', ''], `${nom} : page suivante sans « ! »`);
    }
});

test('menu → questions → réponse → Retour → questions → Retour → menu', () => {
    const { m } = machine();
    m.envoyer({ type: 'ouvrir' });
    cliquer(m, 'Une question précise');
    assert.equal(m.etat.nom, 'questions');
    assert.equal(m.vue().texte, '');
    assert.deepEqual(libelles(m.vue()), [...scenario.questions.map(q => q.question), 'Retour']);
    assert.equal(m.vue().pied?.label, 'Masquer le guide', 'questions : Masquer le guide');
    // Chaque question ouvre sa propre réponse ; Retour ramène aux questions.
    scenario.questions.forEach((q, i) => {
        cliquer(m, q.question);
        assert.deepEqual(m.etat, { nom: 'reponse', i }, q.question);
        assert.equal(m.vue().texte, q.reponse, q.question);
        cliquer(m, 'Retour');
        assert.equal(m.etat.nom, 'questions', `${q.question} : Retour`);
    });
    cliquer(m, 'Son projet le plus technique ?');
    assert.deepEqual(m.etat, { nom: 'reponse', i: 1 });
    assert.equal(m.vue().texte, 'Line : rendu 3D, IA des personnages et multijoueur, sans moteur de jeu.');
    assert.deepEqual(libelles(m.vue()), ['Voir le projet', 'Retour']);
    assert.equal(m.vue().pied?.label, 'Masquer le guide', 'réponse : Masquer le guide');
    cliquer(m, 'Retour');
    assert.equal(m.etat.nom, 'questions');
    cliquer(m, 'Retour');
    assert.equal(m.etat.nom, 'menu');
    m.envoyer({ type: 'question', i: 99 });
    assert.equal(m.etat.nom, 'menu', 'question hors liste : ignorée');
    cliquer(m, 'Une question précise');
    m.envoyer({ type: 'question', i: 99 });
    assert.equal(m.etat.nom, 'questions', 'question hors liste, depuis les questions : ignorée');
});

test('questions et réponse : Échap ou × ramènent au repos, dismissed posé', () => {
    for (const ev of [{ type: 'echap' }, { type: 'fermer' }]) {
        for (const jusqua of ['questions', 'reponse']) {
            const { m, local } = machine();
            m.envoyer({ type: 'ouvrir' });
            m.envoyer({ type: 'questions' });
            if (jusqua === 'reponse') m.envoyer({ type: 'question', i: 0 });
            m.envoyer(ev);
            assert.equal(m.etat.nom, 'repos', `${jusqua}, ${ev.type}`);
            assert.equal(local.lu(CLES.prefs)?.dismissed, true);
        }
    }
});

test('Masquer le guide : masqué, mémorisé, seule la languette le rappelle', () => {
    const { m, local } = machine();
    m.envoyer({ type: 'ouvrir' });
    cliquer(m, 'Masquer le guide');
    assert.deepEqual([m.etat.nom, m.vue()], ['masque', null]);
    assert.deepEqual(local.lu(CLES.prefs), { ...DEFAUT, dismissed: true, hidden: true });
    for (const t of ['ouvrir', 'echap', 'fermer', 'visite', 'suivant']) {
        m.envoyer({ type: t });
        assert.equal(m.etat.nom, 'masque', `${t} : rien d'autre ne le rappelle`);
    }
    const autre = creerMachine({ scenario, page: 'contact', local, session: stockage() });
    assert.equal(autre.etat.nom, 'masque', 'mémorisé d\'une page à l\'autre');
    autre.envoyer({ type: 'afficher' });
    assert.equal(autre.etat.nom, 'repos');
    assert.equal(local.lu(CLES.prefs)?.hidden, false);
});

test('repos : Échap, Retour, Suivant et Quitter sans effet', () => {
    const { m, local } = machine();
    for (const t of ['echap', 'retour', 'suivant', 'quitter']) assert.deepEqual(m.envoyer({ type: t }), []);
    assert.equal(m.etat.nom, 'repos');
    assert.equal(local.lu(CLES.prefs), null, 'rien écrit');
});

test('stockage local bloqué : Dédale marche avec les valeurs par défaut et ne mémorise rien', () => {
    const local = bloque();
    const m = creerMachine({ scenario, page: 'accueil', local, session: stockage() });
    assert.equal(m.marqueur(), '!');
    m.envoyer({ type: 'ouvrir' });
    m.envoyer({ type: 'fermer' });
    assert.equal(m.marqueur(), '', 'en mémoire pour la page en cours');
    assert.equal(creerMachine({ scenario, page: 'accueil', local, session: stockage() }).marqueur(), '!', 'rien de mémorisé');
});

/* ─── Visite guidée (6.5) ─────────────────────────────── */

test('visite depuis l\'accueil : étape 1, compteur, cible, Quitter la visite, mémorisée', () => {
    const { m, session } = machine();
    assert.deepEqual(ouvrirVisite(m), []);
    assert.deepEqual(m.etat, { nom: 'visite', etape: 0 });
    const v = m.vue();
    assert.deepEqual([v.texte, v.cible, v.compteur, v.pied?.label], [scenario.visite[0].texte, '.profile-card', '1 / 7', 'Quitter la visite']);
    assert.deepEqual(libelles(v), ['Suivant']);
    assert.deepEqual(session.lu(CLES.visite), { step: 0, page: 'accueil', saut: 0 });
});

test('Suivant jusqu\'à l\'étape 3, puis départ vers Projets : la bulle se ferme, l\'étape 4 est mémorisée', () => {
    const { m, session } = machine();
    ouvrirVisite(m);
    assert.deepEqual(avancer(m), []);
    assert.equal(m.vue().compteur, '2 / 7');
    assert.deepEqual(avancer(m), []);
    assert.deepEqual(libelles(m.vue()), ['Voir ses projets →']);
    assert.deepEqual(avancer(m), [{ type: 'naviguer', page: 'projets' }]);
    assert.deepEqual([m.etat.nom, m.vue()], ['depart', null]);
    assert.deepEqual(session.lu(CLES.visite), { step: 3, page: 'projets', saut: 0 });
});

test('arrivée sur Projets : reprise à l\'étape 4 ; « Voir la démo » lance la vidéo sans avancer', () => {
    const session = stockage({ [CLES.visite]: { step: 3, page: 'projets', saut: 0 } });
    const { m } = machine({ page: 'projets', session });
    assert.deepEqual(m.reprendre(), []);
    assert.deepEqual(m.etat, { nom: 'visite', etape: 3 });
    assert.equal(m.vue().compteur, '4 / 7');
    assert.deepEqual(libelles(m.vue()), ['Voir la démo', 'Suivant']);
    const demo = m.vue().boutons.find(b => b.type === 'video');
    assert.deepEqual(m.envoyer(demo.ev), [{ type: 'video', cible: '#sniper' }]);
    assert.deepEqual(m.etat, { nom: 'visite', etape: 3 });
});

test('visite complète sur les trois pages : « Quête accomplie ! », done posé dès l\'affichage, puis « ? »', () => {
    const local = stockage(), session = stockage();
    let m = creerMachine({ scenario, page: 'accueil', local, session });
    ouvrirVisite(m);
    avancer(m);
    avancer(m);
    assert.deepEqual(avancer(m), [{ type: 'naviguer', page: 'projets' }]);
    m = creerMachine({ scenario, page: 'projets', local, session });
    m.reprendre();
    assert.deepEqual(avancer(m), []);
    assert.deepEqual(avancer(m), []);
    assert.deepEqual(libelles(m.vue()), ['Suivant →']);
    assert.deepEqual(avancer(m), [{ type: 'naviguer', page: 'contact' }]);
    m = creerMachine({ scenario, page: 'contact', local, session });
    m.reprendre();
    assert.equal(m.vue().compteur, '7 / 7');
    const [cv, terminer] = m.vue().boutons;
    assert.deepEqual([cv.type, cv.href, terminer.type], ['download', 'assets/cv/Rayan-Madi-CV-alternance.pdf', 'finish']);
    assert.deepEqual(m.envoyer(cv.ev), [{ type: 'xp' }]);
    assert.equal(m.etat.nom, 'visite', 'le CV ne termine pas la visite');
    assert.deepEqual(m.envoyer(terminer.ev), []);
    assert.deepEqual([m.etat.nom, m.vue().texte, libelles(m.vue())], ['fin', 'Quête accomplie !', ['Fermer']]);
    assert.equal(m.vue().pied?.label, 'Masquer le guide', 'fin : Masquer le guide');
    assert.equal(local.lu(CLES.prefs)?.done, true, 'done posé à l\'affichage de « Quête accomplie ! »');
    assert.equal(session.lu(CLES.visite), null);
    assert.deepEqual(cliquer(m, 'Fermer'), []);
    assert.deepEqual([m.etat.nom, m.marqueur()], ['repos', '?']);
    assert.deepEqual(local.lu(CLES.prefs), { ...DEFAUT, dismissed: true, done: true }, 'dismissed vient du premier clic ; pour le marqueur, done passe devant');
});

test('visite lancée depuis Projets ou Contact : « On commence par l\'accueil », départ aussitôt', () => {
    for (const page of ['projets', 'contact']) {
        const { m, session } = machine({ page });
        assert.deepEqual(ouvrirVisite(m), [{ type: 'naviguer', page: 'accueil' }], page);
        assert.deepEqual(m.vue(), { texte: "On commence par l'accueil", boutons: [] });
        assert.deepEqual(session.lu(CLES.visite), { step: 0, page: 'accueil', saut: 0 });
    }
});

test('rechargement : la visite reprend à son étape', () => {
    // saut absent : il vaut 0 (choix 2).
    for (const memo of [{ step: 1, page: 'accueil', saut: 0 }, { step: 1, page: 'accueil' }]) {
        const session = stockage({ [CLES.visite]: memo });
        const { m } = machine({ session });
        m.reprendre();
        assert.deepEqual(m.etat, { nom: 'visite', etape: 1 }, JSON.stringify(memo));
        assert.equal(m.vue().cible, '#scene-band');
        assert.equal(m.vue().compteur, '2 / 7', `${JSON.stringify(memo)} : compteur`);
    }
});

test('rechargement après Suivant : dedale-tour suit l\'étape affichée, la visite reprend là où elle était', () => {
    // Aller et retour : ce que Suivant écrit est relu par une machine neuve, comme après un rechargement (6.5, 6.8).
    const local = stockage(), session = stockage(), u = surPage('accueil', ['.profile-card']);
    const a = creerMachine({ scenario, page: 'accueil', local, session, utilisable: u });
    ouvrirVisite(a);
    avancer(a);
    assert.deepEqual(a.etat, { nom: 'visite', etape: 2 });
    assert.deepEqual(session.lu(CLES.visite), { step: 2, page: 'accueil', saut: 1 }, 'étape, page et saut écrits par Suivant');
    const r = creerMachine({ scenario, page: 'accueil', local, session, utilisable: u });
    r.reprendre();
    assert.deepEqual([r.etat, r.vue()?.compteur], [{ nom: 'visite', etape: 2 }, '2 / 6'], 'rechargement : même étape, même compteur');
    // Sur Projets : arrivée à l'étape 4, Suivant, puis rechargement à l'étape 5.
    const l2 = stockage(), s2 = stockage({ [CLES.visite]: { step: 3, page: 'projets', saut: 0 } });
    const p = machine({ page: 'projets', local: l2, session: s2 }).m;
    p.reprendre();
    avancer(p);
    assert.deepEqual(s2.lu(CLES.visite), { step: 4, page: 'projets', saut: 0 }, 'Projets : étape 5 écrite');
    const q = machine({ page: 'projets', local: l2, session: s2 }).m;
    q.reprendre();
    assert.deepEqual([q.etat, q.vue()?.compteur], [{ nom: 'visite', etape: 4 }, '5 / 7'], 'Projets, rechargement : étape 5, même compteur');
});

test('page qui ne correspond pas à l\'étape mémorisée (Précédent, menu) : la visite s\'arrête', () => {
    // Le dernier : la clé dit accueil, mais l'étape 4 est sur Projets.
    for (const memo of [{ step: 3, page: 'projets', saut: 0 }, { step: 0, page: 'projets', saut: 0 }, { step: 99, page: 'accueil' }, { step: 3, page: 'accueil', saut: 0 }]) {
        const session = stockage({ [CLES.visite]: memo });
        const { m, local } = machine({ page: 'accueil', session });
        assert.deepEqual(m.reprendre(), [], JSON.stringify(memo));
        assert.equal(m.etat.nom, 'repos');
        assert.equal(session.lu(CLES.visite), null);
        assert.equal(local.lu(CLES.prefs)?.dismissed, true);
    }
});

test('page gardée dans le cache d\'historique : au retour, l\'état est relu et la visite partie ailleurs s\'arrête', () => {
    const { m, session } = machine();
    ouvrirVisite(m);
    avancer(m);
    avancer(m);
    avancer(m);
    assert.equal(m.etat.nom, 'depart');
    assert.deepEqual(m.reprendre(), []);
    assert.equal(m.etat.nom, 'repos');
    assert.equal(session.lu(CLES.visite), null);
    // En visite (étape 2), lien Projets de la barre : Projets arrête la visite, puis Précédent.
    const local = stockage(), s = stockage();
    const a = creerMachine({ scenario, page: 'accueil', local, session: s });
    ouvrirVisite(a);
    avancer(a);
    assert.deepEqual(a.etat, { nom: 'visite', etape: 1 });
    creerMachine({ scenario, page: 'projets', local, session: s }).reprendre();
    assert.equal(s.lu(CLES.visite), null, 'visite arrêtée sur Projets');
    assert.deepEqual(a.reprendre(), []);
    assert.deepEqual([a.etat.nom, a.vue()], ['repos', null], 'visite arrêtée ailleurs : plus de bulle de visite au retour');
    // « Quête accomplie ! » laissée ouverte : refermée au retour, sans poser dismissed.
    const c = machine({ page: 'contact', session: stockage({ [CLES.visite]: { step: 6, page: 'contact', saut: 0 } }) });
    c.m.reprendre();
    avancer(c.m);
    assert.equal(c.m.etat.nom, 'fin');
    assert.deepEqual(c.m.reprendre(), []);
    assert.deepEqual([c.m.etat.nom, c.m.vue(), c.m.marqueur()], ['repos', null, '?'], 'fin : retour au repos');
    assert.equal(c.local.lu(CLES.prefs)?.dismissed, false, 'fin : dismissed non posé par la reprise');
});

test('cache d\'historique : le masquage choisi sur une autre page est repris au retour, la bulle ouverte gardée sinon (6.4, 6.5)', () => {
    const local = stockage();
    const a = creerMachine({ scenario, page: 'accueil', local, session: stockage() });
    const p = creerMachine({ scenario, page: 'projets', local, session: stockage() });
    const masquer = () => { p.envoyer({ type: 'ouvrir' }); cliquer(p, 'Masquer le guide'); };
    masquer();
    a.reprendre();
    assert.equal(a.etat.nom, 'masque', 'masqué sur Projets : masqué au retour sur l\'accueil');
    p.envoyer({ type: 'afficher' });
    a.reprendre();
    assert.equal(a.etat.nom, 'repos', 'réaffiché sur Projets : réaffiché au retour');
    a.envoyer({ type: 'ouvrir' });
    a.reprendre();
    assert.equal(a.etat.nom, 'menu', 'menu laissé ouvert, guide affiché : gardé au retour');
    a.envoyer({ type: 'questions' });
    a.reprendre();
    assert.equal(a.etat.nom, 'questions', 'questions laissées ouvertes : gardées au retour');
    a.envoyer({ type: 'question', i: 0 });
    a.reprendre();
    assert.deepEqual(a.etat, { nom: 'reponse', i: 0 }, 'réponse laissée ouverte : gardée au retour');
    masquer();
    a.reprendre();
    assert.deepEqual([a.etat.nom, a.vue()], ['masque', null], 'bulle laissée ouverte : masqué aussi');
});

test('étape sautée (cible inutilisable) : compteur ajusté, y compris sur la page suivante', () => {
    // Les cibles des autres pages sont inutilisables ici : seules celles de la page comptent.
    const tout = creerMachine({ scenario, page: 'accueil', local: stockage(), session: stockage(), utilisable: surPage('accueil') });
    ouvrirVisite(tout);
    assert.equal(tout.vue().compteur, '1 / 7', 'tout est utilisable sur l\'accueil');
    const local = stockage(), session = stockage();
    const m = creerMachine({ scenario, page: 'accueil', local, session, utilisable: surPage('accueil', ['#scene-band']) });
    ouvrirVisite(m);
    assert.equal(m.vue().compteur, '1 / 6');
    avancer(m);
    assert.deepEqual(m.etat, { nom: 'visite', etape: 2 });
    assert.equal(m.vue().compteur, '2 / 6');
    assert.deepEqual(avancer(m), [{ type: 'naviguer', page: 'projets' }]);
    assert.deepEqual(session.lu(CLES.visite), { step: 3, page: 'projets', saut: 1 });
    const p = creerMachine({ scenario, page: 'projets', local, session, utilisable: surPage('projets') });
    p.reprendre();
    assert.equal(p.vue()?.compteur, '3 / 6');
    const premiere = creerMachine({ scenario, page: 'accueil', local: stockage(), session: stockage(), utilisable: surPage('accueil', ['.profile-card']) });
    ouvrirVisite(premiere);
    assert.deepEqual([premiere.etat.etape, premiere.vue().compteur], [1, '1 / 6']);
    const relance = creerMachine({ scenario, page: 'accueil', local: stockage(), session: stockage(), utilisable: surPage('accueil', ['#scene-band']) });
    ouvrirVisite(relance);
    avancer(relance);
    relance.envoyer({ type: 'quitter' });
    ouvrirVisite(relance);
    assert.equal(relance.vue()?.compteur, '1 / 6', 'visite quittée puis relancée : les étapes sautées repartent de zéro');
});

test('dernière étape inutilisable : la visite finit tout de suite', () => {
    const session = stockage({ [CLES.visite]: { step: 6, page: 'contact', saut: 0 } }), local = stockage();
    const m = creerMachine({ scenario, page: 'contact', local, session, utilisable: () => false });
    m.reprendre();
    assert.equal(m.etat.nom, 'fin');
    assert.equal(local.lu(CLES.prefs)?.done, true);
});

test('Quitter la visite, Échap ou × : repos, dismissed, visite effacée', () => {
    const cas = { 'Quitter la visite': m => cliquer(m, 'Quitter la visite'), 'Échap': m => m.envoyer({ type: 'echap' }), '×': m => m.envoyer({ type: 'fermer' }) };
    for (const [nom, quitter] of Object.entries(cas)) {
        const { m, local, session } = machine();
        ouvrirVisite(m);
        assert.deepEqual(quitter(m), [], nom);
        assert.equal(m.etat.nom, 'repos', nom);
        assert.equal(session.lu(CLES.visite), null);
        assert.equal(local.lu(CLES.prefs)?.dismissed, true);
    }
});

test('départ vers une autre page : Échap, × ou Quitter n\'annulent pas la visite en route ; sans stockage de session, Fermer, Échap et × ferment', () => {
    // dedale.js change de page 200 ms après « Voir ses projets → » : la visite doit arriver.
    for (const t of ['echap', 'fermer', 'quitter']) {
        const { m, local, session } = machine();
        ouvrirVisite(m);
        avancer(m);
        avancer(m);
        assert.deepEqual(cliquer(m, 'Voir ses projets →'), [{ type: 'naviguer', page: 'projets' }]);
        assert.deepEqual(m.envoyer({ type: t }), [], t);
        assert.deepEqual([m.etat.nom, m.vue()], ['depart', null], `${t} : toujours en partance`);
        assert.deepEqual(session.lu(CLES.visite), { step: 3, page: 'projets', saut: 0 }, `${t} : dedale-tour gardé`);
        assert.deepEqual([local.lu(CLES.prefs), m.marqueur()], [{ ...DEFAUT, dismissed: true }, ''], `${t} : rien d'écrit depuis le premier clic`);
        const p = machine({ page: 'projets', local, session }).m;
        p.reprendre();
        assert.deepEqual(p.etat, { nom: 'visite', etape: 3 }, `${t} : la visite reprend sur Projets`);
    }
    // Lancée depuis Projets : « On commence par l'accueil », × compris.
    for (const t of ['echap', 'fermer', 'quitter']) {
        const { m, local, session } = machine({ page: 'projets' });
        ouvrirVisite(m);
        assert.deepEqual(m.envoyer({ type: t }), [], `projets, ${t}`);
        assert.deepEqual([m.etat.nom, m.vue()?.texte], ['depart', "On commence par l'accueil"], `projets, ${t} : toujours en partance`);
        assert.deepEqual(session.lu(CLES.visite), { step: 0, page: 'accueil', saut: 0 }, `projets, ${t} : dedale-tour gardé`);
        assert.deepEqual(local.lu(CLES.prefs), { ...DEFAUT, dismissed: true }, `projets, ${t} : rien d'écrit depuis le premier clic`);
    }
    // Sans stockage de session, rien ne part : la bulle se ferme comme ailleurs.
    const cas = { Fermer: m => cliquer(m, 'Fermer'), 'Échap': m => m.envoyer({ type: 'echap' }), '×': m => m.envoyer({ type: 'fermer' }) };
    for (const [nom, fermer] of Object.entries(cas)) {
        const { m, local } = machine({ page: 'projets', session: bloque() });
        ouvrirVisite(m);
        assert.equal(m.etat.nom, 'depart', nom);
        assert.deepEqual(fermer(m), [], nom);
        assert.deepEqual([m.etat.nom, m.vue()], ['repos', null], `sans session, ${nom} : bulle fermée`);
        assert.equal(local.lu(CLES.prefs)?.dismissed, true, `sans session, ${nom} : dismissed posé`);
    }
});

// Bulle ouverte, dedale.js envoie fermer au clic sur Dédale (choix 7 revu à la revue finale) : ouvrir n'y change rien.
test('ouvrir, bulle ouverte, pendant une visite comme ailleurs : rien ne se ferme ni ne change', () => {
    const cas = {
        visite: m => ouvrirVisite(m),
        'visite, étape 2': m => { ouvrirVisite(m); avancer(m); },
        menu: m => m.envoyer({ type: 'ouvrir' }),
        questions: m => { m.envoyer({ type: 'ouvrir' }); m.envoyer({ type: 'questions' }); },
        reponse: m => { m.envoyer({ type: 'ouvrir' }); m.envoyer({ type: 'questions' }); m.envoyer({ type: 'question', i: 2 }); }
    };
    for (const [nom, preparer] of Object.entries(cas)) {
        const { m, local, session } = machine();
        preparer(m);
        const avant = [m.etat, m.vue(), session.lu(CLES.visite), local.lu(CLES.prefs)];
        assert.deepEqual(m.envoyer({ type: 'ouvrir' }), [], nom);
        assert.deepEqual([m.etat, m.vue(), session.lu(CLES.visite), local.lu(CLES.prefs)], avant, `${nom} : le clic ne change rien, ni l'état ni les préférences`);
    }
    const p = machine({ page: 'projets' });
    ouvrirVisite(p.m);
    assert.deepEqual(p.m.envoyer({ type: 'ouvrir' }), []);
    assert.deepEqual([p.m.etat.nom, p.m.vue()?.texte], ['depart', "On commence par l'accueil"], 'départ vers l\'accueil : le clic ne rouvre pas le menu');
    const c = machine({ page: 'contact', session: stockage({ [CLES.visite]: { step: 6, page: 'contact', saut: 0 } }) });
    c.m.reprendre();
    avancer(c.m);
    assert.deepEqual(c.m.envoyer({ type: 'ouvrir' }), []);
    assert.deepEqual([c.m.etat.nom, c.m.vue()?.texte], ['fin', 'Quête accomplie !'], 'fin : le clic ne rouvre pas le menu');
});

test('Échap à la fin, ou × : retour au repos, « ? » gardé, dismissed non posé (choix 7)', () => {
    for (const ev of [{ type: 'echap' }, { type: 'fermer' }]) {
        const { m, local, session } = machine({ page: 'contact', session: stockage({ [CLES.visite]: { step: 6, page: 'contact', saut: 0 } }) });
        m.reprendre();
        avancer(m);
        assert.equal(m.etat.nom, 'fin');
        assert.deepEqual(m.envoyer(ev), [], ev.type);
        assert.deepEqual([m.etat.nom, m.vue(), m.marqueur()], ['repos', null, '?'], ev.type);
        assert.deepEqual(local.lu(CLES.prefs), { ...DEFAUT, done: true }, `${ev.type} : done gardé, dismissed non posé`);
        assert.equal(session.lu(CLES.visite), null);
    }
});

test('→ (suivant) : étape suivante en visite, fin à la dernière, rien ailleurs', () => {
    const { m } = machine();
    m.envoyer({ type: 'ouvrir' });
    m.envoyer({ type: 'suivant' });
    assert.equal(m.etat.nom, 'menu', 'le menu n\'avance pas');
    m.envoyer({ type: 'visite' });
    m.envoyer({ type: 'suivant' });
    assert.deepEqual(m.etat, { nom: 'visite', etape: 1 });
    const c = machine({ page: 'contact', session: stockage({ [CLES.visite]: { step: 6, page: 'contact', saut: 0 } }) }).m;
    c.reprendre();
    c.envoyer({ type: 'suivant' });
    assert.equal(c.etat.nom, 'fin');
});

test('stockage de session indisponible : la bulle dit où est la suite, et la visite se termine', () => {
    const { m } = machine({ session: bloque() });
    ouvrirVisite(m);
    assert.deepEqual(libelles(m.vue()), ['Suivant'], 'la suite est sur la même page');
    avancer(m);
    avancer(m);
    const v = m.vue();
    assert.equal(v.texte, `${scenario.visite[2].texte}\nLa suite de la visite est sur la page Projets`);
    assert.deepEqual(libelles(v), ['Fermer']);
    assert.deepEqual(m.envoyer({ type: 'suivant' }), [], '→ ne part pas');
    assert.deepEqual(cliquer(m, 'Fermer'), []);
    assert.equal(m.etat.nom, 'repos');
    const p = machine({ page: 'projets', session: bloque() }).m;
    assert.deepEqual(ouvrirVisite(p), []);
    assert.deepEqual(p.vue(), { texte: 'La suite de la visite est sur la page Accueil', boutons: [{ label: 'Fermer', ev: { type: 'fermer' } }] });
    const sansParcours = machine({ session: bloque(), utilisable: surPage('accueil', ['#parcours']) }).m;
    ouvrirVisite(sansParcours);
    avancer(sansParcours);
    const w = sansParcours.vue();
    assert.equal(w?.texte, `${scenario.visite[1].texte}\nLa suite de la visite est sur la page Projets`, 'dernière étape de la page inutilisable : la suite est annoncée une étape plus tôt');
    assert.deepEqual(libelles(w), ['Fermer']);
    assert.deepEqual(sansParcours.envoyer({ type: 'suivant' }), [], 'dernière étape de la page inutilisable : → ne part pas');
    assert.deepEqual(cliquer(sansParcours, 'Fermer'), [], 'Fermer ne part pas');
    assert.equal(sansParcours.etat.nom, 'repos');
});

/* ─── Réponses : goto, lien, téléchargement (6.7) ─────── */

test('goto vers la page courante : défilement vers la cible, Dédale au repos', () => {
    const { m, local } = machine({ page: 'accueil' });
    m.envoyer({ type: 'ouvrir' });
    m.envoyer({ type: 'questions' });
    m.envoyer({ type: 'question', i: 0 });
    const [voir] = m.vue().boutons;
    assert.equal(voir.label, 'Voir le parcours');
    assert.deepEqual(m.envoyer(voir.ev), [{ type: 'defiler', cible: '#parcours' }]);
    assert.equal(m.etat.nom, 'repos');
    assert.equal(local.lu(CLES.prefs)?.dismissed, true, 'fermeture après une réponse');
});

test('goto vers une autre page : dedale-goto écrit, lu une seule fois à l\'arrivée', () => {
    const local = stockage(), session = stockage();
    const p = creerMachine({ scenario, page: 'projets', local, session });
    p.envoyer({ type: 'ouvrir' });
    p.envoyer({ type: 'questions' });
    p.envoyer({ type: 'question', i: 3 });
    assert.deepEqual(cliquer(p, 'Voir le parcours'), [{ type: 'naviguer', page: 'accueil' }]);
    assert.deepEqual([p.etat.nom, p.vue()], ['repos', null], 'bulle fermée avant de partir');
    assert.equal(local.lu(CLES.prefs)?.dismissed, true, 'fermeture après une réponse');
    assert.deepEqual(session.lu(CLES.goto), { page: 'accueil', target: '#parcours' });
    const a = creerMachine({ scenario, page: 'accueil', local, session });
    assert.deepEqual(a.reprendre(), [{ type: 'defiler', cible: '#parcours' }]);
    assert.equal(a.etat.nom, 'repos');
    assert.equal(a.marqueur(), '', 'plus de marqueur à l\'arrivée');
    assert.equal(session.lu(CLES.goto), null, 'effacée dès sa lecture');
    assert.deepEqual(a.reprendre(), [], 'lue une seule fois');
    const ailleurs = stockage({ [CLES.goto]: { page: 'contact', target: '.contact-form-card' } });
    assert.deepEqual(creerMachine({ scenario, page: 'accueil', local, session: ailleurs }).reprendre(), []);
    assert.equal(ailleurs.lu(CLES.goto), null, 'clé pour une autre page : effacée aussi');
});

test('lien GitHub et CV : pas de changement d\'état, « +1 XP » au téléchargement', () => {
    const { m } = machine();
    m.envoyer({ type: 'ouvrir' });
    m.envoyer({ type: 'questions' });
    m.envoyer({ type: 'question', i: 4 });
    const [github] = m.vue().boutons;
    assert.deepEqual([github.type, github.href, github.label], ['link', 'https://github.com/Rayan-Madi', 'Ouvrir GitHub']);
    assert.deepEqual(m.envoyer(github.ev), []);
    assert.equal(m.etat.nom, 'reponse');
    m.envoyer({ type: 'retour' });
    m.envoyer({ type: 'question', i: 5 });
    assert.equal(m.vue().texte, 'Le voici.');
    assert.deepEqual(m.envoyer(m.vue().boutons[0].ev), [{ type: 'xp' }]);
    assert.equal(m.etat.nom, 'reponse');
});

/* ─── Touches (6.6) ───────────────────────────────────── */

test('touche() : → et Échap seulement, focus dans Dédale, hors champ, sans composition ni dialog ouvert', () => {
    const ctx = { dansDedale: true, dialogOuvert: false };
    const sur = (tagName, code, plus = {}) => ({ target: { tagName }, code, ...plus });
    assert.equal(touche(sur('BUTTON', 'ArrowRight'), ctx), 'suivant');
    assert.equal(touche(sur('A', 'Escape'), ctx), 'echap');
    assert.equal(touche(sur('BUTTON', 'Enter'), ctx), null, 'Entrée reste au bouton');
    assert.equal(touche(sur('BUTTON', 'ArrowLeft'), ctx), null);
    assert.equal(touche({ target: { tagName: 'BUTTON' }, key: 'ArrowRight' }, ctx), null, 'e.code seulement (AZERTY)');
    // Chaque exclusion vaut pour les deux touches.
    for (const code of ['ArrowRight', 'Escape']) {
        for (const t of ['INPUT', 'TEXTAREA', 'SELECT', 'VIDEO']) assert.equal(touche(sur(t, code), ctx), null, `${t}, ${code}`);
        assert.equal(touche(sur('DIV', code, { target: { tagName: 'DIV', isContentEditable: true } }), ctx), null, `contenteditable, ${code}`);
        assert.equal(touche(sur('BUTTON', code, { defaultPrevented: true }), ctx), null, `defaultPrevented, ${code}`);
        assert.equal(touche(sur('BUTTON', code, { isComposing: true }), ctx), null, `isComposing, ${code}`);
        assert.equal(touche(sur('BUTTON', code), { ...ctx, dialogOuvert: true }), null, `dialog ouvert, ${code}`);
        assert.equal(touche(sur('BUTTON', code), { ...ctx, dansDedale: false }), null, `focus hors de Dédale, ${code}`);
        // → seul (6.6) : Alt+→ est aussi « page suivante » du navigateur sous Windows.
        for (const mod of ['altKey', 'ctrlKey', 'metaKey']) assert.equal(touche(sur('BUTTON', code, { [mod]: true }), ctx), null, `${mod}, ${code}`);
    }
});

// Revue finale du lot 4 (E-07) : une → tenue enfoncée parcourait la visite, pages comprises (chaque répétition
// automatique du clavier comptait pour une étape). Un appui, une étape.
test('touche() : répétition automatique du clavier ignorée, un appui fait une seule étape', () => {
    const ctx = { dansDedale: true, dialogOuvert: false };
    for (const [code, attendu] of [['ArrowRight', 'suivant'], ['Escape', 'echap']]) {
        assert.equal(touche({ target: { tagName: 'BUTTON' }, code, repeat: false }, ctx), attendu, `${code}, premier appui`);
        assert.equal(touche({ target: { tagName: 'BUTTON' }, code, repeat: true }, ctx), null, `${code}, répétition`);
    }
});

// Revue finale du lot 4 (E-06) : valeurs de dedale-tour retouchées à la main. Une étape écrite en texte (« 1 ») était
// reprise avec un compteur à « 11 / 7 », et → finissait la visite (« Quête accomplie ! », done posé) ; un saut hors de
// 0..étape donnait un compteur négatif (« -48 / -43 ») ou faux (« 5 / 10 »). Comme les autres valeurs illisibles :
// étape non entière, visite arrêtée ; saut illisible, il vaut 0 (comme absent, 6.8).
test('reprise : étape écrite en texte, visite arrêtée ; saut hors de 0..étape ou non entier, compté 0', () => {
    for (const step of ['1', '0', 1.5, null, true]) {
        const { m, session, local } = machine({ session: stockage({ [CLES.visite]: { step, page: 'accueil', saut: 0 } }) });
        m.reprendre();
        assert.deepEqual([m.etat.nom, m.vue(), session.lu(CLES.visite)], ['repos', null, null], `étape ${JSON.stringify(step)}`);
        assert.equal(local.lu(CLES.prefs)?.done, false, `étape ${JSON.stringify(step)} : rien de fini`);
    }
    for (const [saut, compteur] of [[50, '2 / 7'], [2, '2 / 7'], [-3, '2 / 7'], [0.5, '2 / 7'], ['1', '2 / 7'], [1, '1 / 6']]) {
        const { m } = machine({ session: stockage({ [CLES.visite]: { step: 1, page: 'accueil', saut } }) });
        m.reprendre();
        assert.deepEqual([m.etat, m.vue().compteur], [{ nom: 'visite', etape: 1 }, compteur], `saut ${JSON.stringify(saut)}`);
    }
});
