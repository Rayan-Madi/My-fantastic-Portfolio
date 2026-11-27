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
    const action = (a, ou, page, cible) => {
        if (!TYPES.includes(a?.type)) { p.push(`${ou} : type d'action inconnu ${a?.type}`); return; }
        if (!a.label) p.push(`${ou} : action sans libellé`);
        if (a.type === 'video' && !aVideo(page, cible)) p.push(`${ou} : « ${a.label} » sans data-video dans ${cible}`);
        if (a.type === 'goto' && !(PAGES.includes(a.page) && existe(a.page, a.cible))) p.push(`${ou} : cible ${a.cible} absente de ${a.page}`);
        if (a.type === 'link' && !/^https:\/\//.test(a.href)) p.push(`${ou} : lien en https attendu`);
        if (a.type === 'download' && !a.href) p.push(`${ou} : fichier à télécharger absent`);
    };
    v.forEach((e, i) => {
        const ou = `étape ${i + 1}`, avance = i === v.length - 1 ? 'finish' : 'next', actions = e.actions ?? [];
        if (!PAGES.includes(e.page) || !existe(e.page, e.cible)) p.push(`${ou} : cible ${e.cible} absente de ${e.page}`);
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
