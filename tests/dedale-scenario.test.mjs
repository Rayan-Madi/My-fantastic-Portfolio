import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scenario } from '../assets/js/bot/scenario.js';
import { CLES } from '../assets/js/bot/machine.js';
import { PAGES_FACTICES, analyser, sondes, validerScenario, PAGES, TYPES } from './helpers/dedale.mjs';
import { fileExists } from './helpers/html.mjs';

// Spec 6.7, textes validés par Rayan le 26/11 : mot pour mot.
const VISITE = [
    ['accueil', '.profile-card', 'Voici Rayan, développeur full-stack en alternance chez Maestro Media et en 3ᵉ année de Bachelor à Paris.', ['Suivant']],
    ['accueil', '#scene-band', 'Cette galaxie est codée en Three.js. Chaque point est un projet. Essayez de la faire tourner.', ['Suivant']],
    ['accueil', '#parcours', "Diplômé concepteur développeur web et mobile. Avant Maestro Media, deux stages, dont la refonte du site d'une ONG présente dans 13 pays.", ['Voir ses projets →']],
    ['projets', '#sniper', 'Line : un jeu de tir 3D multijoueur, écrit sans moteur de jeu.', ['Voir la démo', 'Suivant']],
    ['projets', '#aithan', "Un assistant vocal dont l'IA tourne en local. Il a repris un projet au code public et en a remplacé tout le cerveau.", ['Voir la démo', 'Suivant']],
    ['projets', '#toutnight', 'Le plus proche de votre quotidien : une API Django, du temps réel en Node.js, React et Docker.', ['Suivant →']],
    ['contact', '.contact-form-card', 'Quête finale : lui écrire. Formulaire, mail ou LinkedIn, comme vous préférez.', ['Télécharger le CV (+1 XP)', 'Terminer']]
];
const QUESTIONS = [
    ['Que fait-il en ce moment ?', "En alternance chez Maestro Media pour 2026-2027, il y développe MaestroCall, l'outil d'appels de l'équipe commerciale.", 'Voir le parcours'],
    ['Son projet le plus technique ?', 'Line : rendu 3D, IA des personnages et multijoueur, sans moteur de jeu.', 'Voir le projet'],
    ['Quelles technos maîtrise-t-il ?', 'React et Django (Tout Night), PHP et WordPress (FEMED, en production), Three.js (Line), Python et IA locale (AITHAN), Next.js et Supabase chez Maestro Media.', 'Voir les projets'],
    ['A-t-il déjà travaillé en entreprise ?', 'Oui : il est en alternance chez Maestro Media, après deux stages, chez FEMED (site en production) et chez LDLC.', 'Voir le parcours'],
    ['Je peux voir son code ?', 'Tout est sur GitHub.', 'Ouvrir GitHub'],
    ['Je veux son CV', 'Le voici.', 'Télécharger le CV (+1 XP)']
];
const INTERFACE = {
    bonjour: 'Bonjour ! Je suis Dédale, le guide de ce portfolio. Je vous fais visiter ?',
    visite: 'Visite guidée (1 min)', questions: 'Une question précise', nonMerci: 'Non merci',
    ouvrir: 'Ouvrir le guide', afficher: 'Afficher le guide', masquer: 'Masquer le guide',
    quitter: 'Quitter la visite', retour: 'Retour', fermer: 'Fermer',
    depart: "On commence par l'accueil", fin: 'Quête accomplie !', xp: '+1 XP',
    suite: 'La suite de la visite est sur la page {page}'
};
const CV = 'assets/cv/Rayan-Madi-CV-alternance.pdf';
const factices = () => sondes(analyser(PAGES_FACTICES));
const avec = (page, de, vers) => sondes(analyser({ ...PAGES_FACTICES, [page]: PAGES_FACTICES[page].replace(de, vers) }));
const copie = modifier => { const s = structuredClone(scenario); modifier(s); return s; };
// Tout le texte lisible du scénario : étapes, questions, réponses, libellés, interface.
const textes = sc => [
    ...Object.values(sc.textes),
    ...sc.visite.flatMap(e => [e.texte, ...e.actions.map(a => a.label)]),
    ...sc.questions.flatMap(q => [q.question, q.reponse, q.action.label])
];

test('visite : les sept étapes, pages, cibles, textes et boutons mot pour mot', () => {
    assert.deepEqual(scenario.visite.map(e => [e.page, e.cible, e.texte, e.actions.map(a => a.label)]), VISITE);
});

test('questions : les six, réponses et actions mot pour mot', () => {
    assert.deepEqual(scenario.questions.map(q => [q.question, q.reponse, q.action.label]), QUESTIONS);
});

test('textes d\'interface mot pour mot', () => {
    assert.deepEqual(scenario.textes, INTERFACE);
});

test('pages : clés de data-page, fichiers et noms', () => {
    assert.deepEqual(PAGES, ['accueil', 'projets', 'contact']);
    assert.deepEqual(scenario.pages, { accueil: 'index.html', projets: 'mesprojets.html', contact: 'contact.html' });
    assert.deepEqual(scenario.noms, { accueil: 'Accueil', projets: 'Projets', contact: 'Contact' });
});

// Écrites en clair : les tests de la machine ne lisent les clés que par CLES.
test('clés de stockage de la spec 6.8 : dedale, dedale-tour, dedale-goto', () => {
    assert.deepEqual(CLES, { prefs: 'dedale', visite: 'dedale-tour', goto: 'dedale-goto' });
});

test('actions : types de la spec, page suivante portée par next, cibles des réponses', () => {
    assert.deepEqual(TYPES, ['next', 'goto', 'video', 'download', 'link', 'finish']);
    assert.deepEqual(scenario.visite.map(e => e.actions.map(a => a.type)),
        [['next'], ['next'], ['next'], ['video', 'next'], ['video', 'next'], ['next'], ['download', 'finish']]);
    assert.deepEqual(scenario.questions.map(({ action: a }) => [a.type, a.page ?? a.href, a.cible ?? null]), [
        ['goto', 'accueil', '#parcours'], ['goto', 'projets', '#sniper'], ['goto', 'projets', '.page-head'],
        ['goto', 'accueil', '#parcours'], ['link', 'https://github.com/Rayan-Madi', null], ['download', CV, null]
    ]);
    assert.equal(scenario.visite[6].actions[0].href, CV);
});

test('téléchargements : chaque fichier proposé existe dans le dépôt', () => {
    const hrefs = [...scenario.visite.flatMap(e => e.actions), ...scenario.questions.map(q => q.action)]
        .filter(a => a.type === 'download').map(a => a.href);
    assert.equal(hrefs.length, 2, 'étape 7 et « Je veux son CV »');
    for (const h of hrefs) assert.ok(fileExists(h), `${h} introuvable`);
});

test('textes : aucun tiret cadratin, vouvoiement, plus de « Sniper » (le jeu s\'appelle Line)', () => {
    const t = textes(scenario).join('\n');
    assert.ok(!t.includes('\u2014'), 'tiret cadratin');
    // Limites de mot Unicode : avec \b, le « te » de « Quête » passerait pour un tutoiement.
    assert.doesNotMatch(t, /(?<!\p{L})(tu|toi|ton|ta|tes|te)(?!\p{L})/iu);
    assert.doesNotMatch(t, /sniper/i);
});

test('validation : le scénario passe sur des pages qui ont toutes ses cibles', () => {
    assert.deepEqual(validerScenario(scenario, factices()), []);
});

test('témoin : #parcours retiré de l\'accueil, l\'étape 3 et deux réponses sont signalées', () => {
    assert.deepEqual(validerScenario(scenario, avec('accueil', ' id="parcours"', '')), [
        'étape 3 : cible #parcours absente de accueil',
        'question 1 : cible #parcours absente de accueil',
        'question 4 : cible #parcours absente de accueil'
    ]);
});

test('témoin : « Voir la démo » sur une fiche sans data-video est signalé', () => {
    assert.deepEqual(validerScenario(scenario, avec('projets', '<button class="play-demo" data-video="b.mp4">', '<button class="play-demo">')),
        ['étape 5 : « Voir la démo » sans data-video dans #aithan']);
});

test('témoins : type inconnu, étape sans bouton pour avancer, tiret cadratin, étape en moins', () => {
    const s = factices();
    assert.deepEqual(validerScenario(copie(sc => { sc.questions[4].action.type = 'web'; }), s), ['question 5 : type d\'action inconnu web']);
    assert.deepEqual(validerScenario(copie(sc => { sc.visite[1].actions = []; }), s), ['étape 2 : une action next attendue']);
    assert.deepEqual(validerScenario(copie(sc => { sc.visite[0].texte += ' \u2014 x'; }), s), ['tiret cadratin dans le scénario']);
    assert.deepEqual(validerScenario(copie(sc => { sc.visite.pop(); }), s), ['visite : 6 étapes au lieu de 7', 'étape 6 : une action finish attendue']);
});

// structuredClone garde les objets partagés (SUIVANT, CV) : on remplace l'action au lieu de la modifier.
test('témoins : question en moins, libellé vide, lien en http, CV sans fichier, texte ou question vide', () => {
    const s = factices();
    assert.deepEqual(validerScenario(copie(sc => { sc.questions.pop(); }), s), ['questions : 5 au lieu de 6']);
    assert.deepEqual(validerScenario(copie(sc => { sc.visite[0].actions = [{ type: 'next', label: '' }]; }), s), ['étape 1 : action sans libellé']);
    assert.deepEqual(validerScenario(copie(sc => { sc.questions[4].action.href = 'http://github.com/Rayan-Madi'; }), s), ['question 5 : lien en https attendu']);
    assert.deepEqual(validerScenario(copie(sc => { sc.questions[5].action = { ...sc.questions[5].action, href: '' }; }), s), ['question 6 : fichier à télécharger absent']);
    assert.deepEqual(validerScenario(copie(sc => { sc.visite[2].texte = ''; }), s), ['étape 3 : texte absent']);
    assert.deepEqual(validerScenario(copie(sc => { sc.questions[0].reponse = ''; sc.questions[1].question = ''; }), s),
        ['question 1 : question ou réponse absente', 'question 2 : question ou réponse absente']);
});

test('témoins : fichier ou nom de page manquant, deux actions pour avancer au lieu d\'une', () => {
    const s = factices();
    assert.deepEqual(validerScenario(copie(sc => { delete sc.pages.projets; }), s), ['pages : fichier ou nom manquant']);
    assert.deepEqual(validerScenario(copie(sc => { delete sc.noms.contact; }), s), ['pages : fichier ou nom manquant']);
    assert.deepEqual(validerScenario(copie(sc => { sc.visite[0].actions.push({ type: 'next', label: 'Suivant' }); }), s), ['étape 1 : une action next attendue']);
    assert.deepEqual(validerScenario(copie(sc => { sc.visite[6].actions.push({ type: 'finish', label: 'Terminer' }); }), s), ['étape 7 : une action finish attendue']);
});

test('témoins : tiret cadratin dans une question, une réponse, un libellé ou un texte d\'interface', () => {
    const s = factices();
    const cas = {
        question: sc => { sc.questions[1].question += ' \u2014 x'; },
        'réponse': sc => { sc.questions[2].reponse += ' \u2014 x'; },
        'libellé': sc => { sc.questions[4].action = { ...sc.questions[4].action, label: 'GitHub \u2014 x' }; },
        interface: sc => { sc.textes.fin += ' \u2014 x'; }
    };
    for (const [ou, modifier] of Object.entries(cas)) assert.deepEqual(validerScenario(copie(modifier), s), ['tiret cadratin dans le scénario'], ou);
});

test('témoins : étape ou réponse sans cible, signalée au lieu de lever une erreur', () => {
    const s = factices();
    const valider = sc => { try { return validerScenario(sc, s); } catch (e) { assert.fail(`validerScenario lève : ${e.message}`); } };
    assert.deepEqual(valider(copie(sc => { delete sc.visite[0].cible; })), ['étape 1 : cible absente']);
    assert.deepEqual(valider(copie(sc => { sc.questions[2].action = { ...sc.questions[2].action, cible: undefined }; })), ['question 3 : cible absente']);
    assert.ok(valider(copie(sc => { delete sc.visite[3].cible; })).includes('étape 4 : cible absente'), 'étape avec démo');
});

test('témoin des sondes : existe et aVideo lisent vraiment la page', () => {
    const s = factices();
    assert.equal(s.existe('accueil', '#parcours'), true);
    assert.equal(s.existe('accueil', '#sniper'), false);
    assert.equal(s.aVideo('projets', '#sniper'), true);
    assert.equal(s.aVideo('projets', '#toutnight'), false);
    assert.equal(s.aVideo(null, null), false);
});
