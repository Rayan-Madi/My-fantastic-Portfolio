// Dédale, contenu (spec 6.7) : textes validés par Rayan le 26/11. À changer
// ici sans toucher à la logique ; les tests les valident.
const SUIVANT = { type: 'next', label: 'Suivant' };
const DEMO = { type: 'video', label: 'Voir la démo' };
const CV = { type: 'download', label: 'Télécharger le CV (+1 XP)', href: 'assets/cv/Rayan-Madi-CV-alternance.pdf' };
const PARCOURS = { type: 'goto', label: 'Voir le parcours', page: 'accueil', cible: '#parcours' };

export const scenario = {
    pages: { accueil: 'index.html', projets: 'mesprojets.html', contact: 'contact.html' },
    noms: { accueil: 'Accueil', projets: 'Projets', contact: 'Contact' },
    textes: {
        bonjour: 'Bonjour ! Je suis Dédale, le guide de ce portfolio. Je vous fais visiter ?',
        visite: 'Visite guidée (1 min)',
        questions: 'Une question précise',
        nonMerci: 'Non merci',
        ouvrir: 'Ouvrir le guide',
        afficher: 'Afficher le guide',
        masquer: 'Masquer le guide',
        quitter: 'Quitter la visite',
        retour: 'Retour',
        fermer: 'Fermer',
        depart: "On commence par l'accueil",
        fin: 'Quête accomplie !',
        xp: '+1 XP',
        suite: 'La suite de la visite est sur la page {page}'
    },
    visite: [
        { page: 'accueil', cible: '.profile-card', texte: 'Voici Rayan, développeur full-stack en alternance chez Maestro Media et en 3ᵉ année de Bachelor à Paris.', actions: [SUIVANT] },
        { page: 'accueil', cible: '#scene-band', texte: 'Cette galaxie est codée en Three.js. Chaque point est un projet. Essayez de la faire tourner.', actions: [SUIVANT] },
        { page: 'accueil', cible: '#parcours', texte: "Diplômé concepteur développeur web et mobile. Avant Maestro Media, deux stages, dont la refonte du site d'une ONG présente dans 13 pays.", actions: [{ type: 'next', label: 'Voir ses projets →' }] },
        { page: 'projets', cible: '#sniper', texte: 'Line : un jeu de tir 3D multijoueur, écrit sans moteur de jeu.', actions: [DEMO, SUIVANT] },
        { page: 'projets', cible: '#aithan', texte: "Un assistant vocal dont l'IA tourne en local. Il a repris un projet au code public et en a remplacé tout le cerveau.", actions: [DEMO, SUIVANT] },
        { page: 'projets', cible: '#toutnight', texte: 'Le plus proche de votre quotidien : une API Django, du temps réel en Node.js, React et Docker.', actions: [{ type: 'next', label: 'Suivant →' }] },
        { page: 'contact', cible: '.contact-form-card', texte: 'Quête finale : lui écrire. Formulaire, mail ou LinkedIn, comme vous préférez.', actions: [CV, { type: 'finish', label: 'Terminer' }] }
    ],
    questions: [
        { question: 'Que fait-il en ce moment ?', reponse: "En alternance chez Maestro Media pour 2026-2027, il y développe MaestroCall, l'outil d'appels de l'équipe commerciale.", action: PARCOURS },
        { question: 'Son projet le plus technique ?', reponse: 'Line : rendu 3D, IA des personnages et multijoueur, sans moteur de jeu.', action: { type: 'goto', label: 'Voir le projet', page: 'projets', cible: '#sniper' } },
        { question: 'Quelles technos maîtrise-t-il ?', reponse: 'React et Django (Tout Night), PHP et WordPress (FEMED, en production), Three.js (Line), Python et IA locale (AITHAN), Next.js et Supabase chez Maestro Media.', action: { type: 'goto', label: 'Voir les projets', page: 'projets', cible: '.page-head' } },
        { question: 'A-t-il déjà travaillé en entreprise ?', reponse: 'Oui : il est en alternance chez Maestro Media, après deux stages, chez FEMED (site en production) et chez LDLC.', action: PARCOURS },
        { question: 'Je peux voir son code ?', reponse: 'Tout est sur GitHub.', action: { type: 'link', label: 'Ouvrir GitHub', href: 'https://github.com/Rayan-Madi' } },
        { question: 'Je veux son CV', reponse: 'Le voici.', action: CV }
    ]
};
