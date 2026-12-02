// Dédale, logique pure (6.2) : ni DOM ni stockage global, stockages et
// utilisable(selecteur) passés en paramètre, lus sous try/catch.
export const CLES = { prefs: 'dedale', visite: 'dedale-tour', goto: 'dedale-goto' };
export const PAGES = ['accueil', 'projets', 'contact'];
export const TYPES = ['next', 'goto', 'video', 'download', 'link', 'finish'];

// Validation (8.1) : liste des problèmes, vide si tout va bien.
export function validerScenario(sc, { existe, aVideo }) {
    const p = [], v = sc.visite ?? [], q = sc.questions ?? [];
    if (v.length !== 7) p.push(`visite : ${v.length} étapes au lieu de 7`);
    if (q.length !== 6) p.push(`questions : ${q.length} au lieu de 6`);
    const vise = (ou, page, cible) => {
        if (!cible) p.push(`${ou} : cible absente`);
        else if (!(PAGES.includes(page) && existe(page, cible))) p.push(`${ou} : cible ${cible} absente de ${page}`);
    };
    const action = (a, ou, page, cible) => {
        if (!TYPES.includes(a?.type)) { p.push(`${ou} : type d'action inconnu ${a?.type}`); return; }
        if (!a.label) p.push(`${ou} : action sans libellé`);
        if (a.type === 'video' && !(cible && aVideo(page, cible))) p.push(`${ou} : « ${a.label} » sans data-video dans ${cible}`);
        if (a.type === 'goto') vise(ou, a.page, a.cible);
        if (a.type === 'link' && !/^https:\/\//.test(a.href)) p.push(`${ou} : lien en https attendu`);
        if (a.type === 'download' && !a.href) p.push(`${ou} : fichier à télécharger absent`);
    };
    v.forEach((e, i) => {
        const ou = `étape ${i + 1}`, avance = i === v.length - 1 ? 'finish' : 'next', actions = e.actions ?? [];
        vise(ou, e.page, e.cible);
        if (!e.texte) p.push(`${ou} : texte absent`);
        if (actions.filter(a => a.type === avance).length !== 1) p.push(`${ou} : une action ${avance} attendue`);
        actions.forEach(a => action(a, ou, e.page, e.cible));
    });
    q.forEach((x, i) => {
        const ou = `question ${i + 1}`;
        if (!x.question || !x.reponse) p.push(`${ou} : question ou réponse absente`);
        action(x.action, ou, null, null);
    });
    if (PAGES.some(k => !sc.pages?.[k] || !sc.noms?.[k])) p.push('pages : fichier ou nom manquant');
    if (JSON.stringify(sc).includes('\u2014')) p.push('tiret cadratin dans le scénario');
    return p;
}

export function lire(s, cle) {
    try { return JSON.parse(s.getItem(cle)); } catch { return null; }
}

// null efface ; false si le stockage refuse.
export function ecrire(s, cle, valeur) {
    try {
        if (valeur == null) s.removeItem(cle); else s.setItem(cle, JSON.stringify(valeur));
        return true;
    } catch { return false; }
}

export function lirePrefs(local) {
    const p = lire(local, CLES.prefs), ok = p?.v === 1;
    return { v: 1, dismissed: ok && p.dismissed === true, done: ok && p.done === true, hidden: ok && p.hidden === true };
}

// done : « ? » ; sinon dismissed : rien ; sinon « ! » (6.4).
export const marqueur = p => p.done ? '?' : p.dismissed ? '' : '!';

// Touche reçue par Dédale (6.6) : 'suivant', 'echap' ou null (ignorée,
// aussi avec Alt, Ctrl ou Méta : Alt+→ fait avancer le navigateur).
const CHAMP = /^(INPUT|TEXTAREA|SELECT|VIDEO)$/;
export function touche(e, { dansDedale, dialogOuvert }) {
    const t = e.target;
    if (!dansDedale || dialogOuvert || e.defaultPrevented || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || CHAMP.test(t?.tagName) || t?.isContentEditable) return null;
    return { ArrowRight: 'suivant', Escape: 'echap' }[e.code] ?? null;
}

export function creerMachine({ scenario, page, local, session, utilisable = () => true }) {
    const V = scenario.visite, T = scenario.textes;
    let prefs = lirePrefs(local), saut = 0, suite = true;
    const repos = () => ({ nom: prefs.hidden ? 'masque' : 'repos' });
    let etat = repos();
    const poser = o => { Object.assign(prefs, o); ecrire(local, CLES.prefs, prefs); };
    const ici = i => V[i].page === page;
    const suiteVers = p => T.suite.replace('{page}', scenario.noms[p]);
    // Après i : la prochaine étape d'une autre page, ou utilisable ici.
    const prochaine = i => { let j = i + 1; while (j < V.length && ici(j) && !utilisable(V[j].cible)) j++; return j; };
    const bouton = (label, ev, action) => ({ label, ev, ...action });
    const masquer = () => bouton(T.masquer, { type: 'masquer' });

    // Toute fermeture de la bulle sans visite terminée pose dismissed (6.4).
    function fermer() {
        if (etat.nom !== 'fin') poser({ dismissed: true });
        if (etat.nom === 'visite' || etat.nom === 'depart') ecrire(session, CLES.visite, null);
        etat = repos();
        return [];
    }
    function finir() {
        poser({ done: true });
        ecrire(session, CLES.visite, null);
        etat = { nom: 'fin' };
        return [];
    }
    // Étape i, ou la suivante utilisable ; une étape d'une autre page fait partir.
    function allerA(i) {
        for (; i < V.length; i++) {
            if (!ici(i)) {
                ecrire(session, CLES.visite, { step: i, page: V[i].page, saut });
                etat = { nom: 'depart' };
                return [{ type: 'naviguer', page: V[i].page }];
            }
            if (utilisable(V[i].cible)) {
                etat = { nom: 'visite', etape: i };
                suite = ecrire(session, CLES.visite, { step: i, page, saut });
                return [];
            }
            saut++;
        }
        return finir();
    }
    function lancer() {
        saut = 0;
        if (ici(0)) return allerA(0);
        if (ecrire(session, CLES.visite, { step: 0, page: V[0].page, saut })) {
            etat = { nom: 'depart', texte: T.depart };
            return [{ type: 'naviguer', page: V[0].page }];
        }
        etat = { nom: 'depart', texte: suiteVers(V[0].page), fermer: true };
        return [];
    }
    function agir(a) {
        const n = etat.nom;
        if (n === 'visite' && a.type === 'next') return allerA(etat.etape + 1);
        if (n === 'visite' && a.type === 'finish') return finir();
        if (n === 'visite' && a.type === 'video') return [{ type: 'video', cible: V[etat.etape].cible }];
        if (a.type === 'download') return [{ type: 'xp' }];
        if (a.type !== 'goto') return [];
        // goto hors visite : Dédale reste au repos (6.7).
        fermer();
        if (a.page === page) return [{ type: 'defiler', cible: a.cible }];
        ecrire(session, CLES.goto, { page: a.page, target: a.cible });
        return [{ type: 'naviguer', page: a.page }];
    }

    function vue() {
        const n = etat.nom;
        if (n === 'menu') return { texte: T.bonjour, boutons: [bouton(T.visite, { type: 'visite' }), bouton(T.questions, { type: 'questions' }), bouton(T.nonMerci, { type: 'fermer' })], pied: masquer() };
        if (n === 'questions') return { texte: '', boutons: [...scenario.questions.map((q, i) => bouton(q.question, { type: 'question', i })), bouton(T.retour, { type: 'retour' })], pied: masquer() };
        if (n === 'reponse') {
            const q = scenario.questions[etat.i];
            return { texte: q.reponse, boutons: [bouton(q.action.label, { type: 'action', a: q.action }, q.action), bouton(T.retour, { type: 'retour' })], pied: masquer() };
        }
        if (n === 'fin') return { texte: T.fin, boutons: [bouton(T.fermer, { type: 'fermer' })], pied: masquer() };
        if (n === 'depart') return etat.texte ? { texte: etat.texte, boutons: etat.fermer ? [bouton(T.fermer, { type: 'fermer' })] : [] } : null;
        if (n !== 'visite') return null;
        const i = etat.etape, e = V[i], j = prochaine(i);
        const plusTard = V.filter((x, k) => k > i && x.page === page && !utilisable(x.cible)).length;
        const v = { texte: e.texte, cible: e.cible, compteur: `${i + 1 - saut} / ${V.length - saut - plusTard}`, pied: bouton(T.quitter, { type: 'quitter' }) };
        // Sans stockage de session, la visite ne change pas de page (6.5).
        if (!suite && j < V.length && !ici(j)) return { ...v, texte: `${e.texte}\n${suiteVers(V[j].page)}`, boutons: [bouton(T.fermer, { type: 'fermer' })] };
        return { ...v, boutons: e.actions.map(a => bouton(a.label, { type: 'action', a }, a)) };
    }

    function envoyer(ev) {
        const n = etat.nom, t = ev.type;
        if (n === 'masque') {
            if (t === 'afficher') { poser({ hidden: false }); etat = repos(); }
            return [];
        }
        if (t === 'masquer') { fermer(); poser({ hidden: true }); etat = repos(); return []; }
        // Au départ, la page change déjà : rien ne l'annule (sans stockage, Fermer ferme).
        if (t === 'echap' || t === 'fermer' || t === 'quitter') return n === 'repos' || (n === 'depart' && !etat.fermer) ? [] : fermer();
        // Premier clic : plus de « ! » (2).
        if (t === 'ouvrir' && n === 'repos') { poser({ dismissed: true }); etat = { nom: 'menu' }; }
        if (t === 'visite' && n === 'menu') return lancer();
        if (t === 'questions' && n === 'menu') etat = { nom: 'questions' };
        if (t === 'question' && n === 'questions' && scenario.questions[ev.i]) etat = { nom: 'reponse', i: ev.i };
        if (t === 'retour') etat = n === 'reponse' ? { nom: 'questions' } : n === 'questions' ? { nom: 'menu' } : etat;
        if (t === 'suivant') {
            const b = n === 'visite' && vue().boutons.find(x => x.type === 'next' || x.type === 'finish');
            return b ? agir(b) : [];
        }
        if (t === 'action') return agir(ev.a);
        return [];
    }

    // Chargement ou cache d'historique : visite reprise ou arrêtée, goto lu une fois.
    function reprendre() {
        prefs = lirePrefs(local);
        // Masqué ou non, comme choisi sur une autre page (6.4) ; bulle ouverte gardée sinon.
        if (prefs.hidden || !['menu', 'questions', 'reponse'].includes(etat.nom)) etat = repos();
        const t = lire(session, CLES.visite), g = lire(session, CLES.goto), fx = [];
        if (g) ecrire(session, CLES.goto, null);
        if (t?.page === page && V[t.step]?.page === page) {
            saut = Number(t.saut) || 0;
            fx.push(...allerA(t.step));
        } else if (t) {
            ecrire(session, CLES.visite, null);
            poser({ dismissed: true });
        }
        if (g?.page === page && etat.nom !== 'visite') fx.push({ type: 'defiler', cible: g.target });
        return fx;
    }

    return { get etat() { return etat; }, get prefs() { return { ...prefs }; }, marqueur: () => marqueur(prefs), vue, envoyer, reprendre };
}
