// Edge de test sous charge (lot 4) : ce que le banc d'essai fait pour qu'une suite complète ne tombe pas par lenteur.
// node --test joue les fichiers de test en parallèle : quatre d'entre eux ouvraient chacun leur Edge en même temps, avec
// les autres tests du dépôt, et à chaque suite complète un test différent tombait (revue de la tâche 9 : cinq pannes
// différentes en sept passages, aucune en jouant les fichiers un par un). Mesuré à deux fichiers seulement : les tests
// de durée de dedale-visite (défilement doux, marche de 400 ms) joués en même temps qu'un fichier qui affiche le vrai
// site (galaxie en WebGL logiciel) tombent 5 fois sur 7, version d'avant comprise ; seuls, jamais.
import { createServer } from 'node:net';

// 1. Fermeture. close() de tools/capture.mjs attend la sortie de tous les processus d'Edge, listés par PowerShell,
// puis supprime le profil. Le listage a 10 s pour répondre : passé ce délai il est arrêté et close() échoue, avant
// d'avoir supprimé le profil (vu : tous les tests verts, le crochet after en échec, la suite rouge). La fermeture est
// donc reprise, une fois : Edge est déjà sorti, la reprise reliste ses processus et supprime le profil. Un second
// échec, ou toute autre erreur, est rendu tel quel.

/** Message de processusDe (tools/capture.mjs) quand son listage ne répond pas à temps. */
export const LISTAGE_LENT = /^processusDe : listage des processus sans réponse après \d+ ms/;

/** Joue `fermer()` ; si le listage des processus a été trop lent, le rejoue (`essais` appels au plus). */
export async function fermerSousCharge(fermer, { essais = 2 } = {}) {
    for (let essai = 1; ; essai++) {
        try {
            return await fermer();
        } catch (e) {
            if (essai >= essais || !LISTAGE_LENT.test(e?.message)) throw e;
        }
    }
}

// 2. Tour de rôle. Un seul banc a Edge ouvert à la fois (`places`), d'un processus de test à l'autre ; les suivants
// attendent que la place soit rendue. Une place est un canal nommé de Windows que le processus écoute : un seul peut
// écouter un nom donné, et le système le libère quand ce processus s'arrête, même brutalement (aucun verrou ne reste
// derrière un test interrompu). L'écoute ne garde pas le processus en vie. Au bout d'`attente` ms sans place, le banc
// passe quand même (place null) : jamais bloqué sans fin. Hors de Windows, pas de limite (place null tout de suite) :
// un fichier de socket resterait derrière un processus arrêté brutalement.

const ecouter = chemin => new Promise(fin => {
    const s = createServer();
    s.unref();
    s.once('error', () => fin(null));
    s.listen(chemin, () => fin(s));
});

/** Attend une des `places` du nom `nom` ; rend { place (son rang, ou null si aucune), rendre() }. */
export async function prendreTour({ nom = 'dedale-banc-edge', places = 1, attente = 600000, pas = 100 } = {}) {
    const limite = Date.now() + attente;
    while (process.platform === 'win32') {
        for (let place = 0; place < places; place++) {
            const s = await ecouter(`\\\\.\\pipe\\${nom}-${place}`);
            if (s) return { place, rendre: () => new Promise(fin => s.close(() => fin())) };
        }
        if (Date.now() >= limite) break;
        await new Promise(r => setTimeout(r, pas));
    }
    return { place: null, rendre: async () => {} };
}
