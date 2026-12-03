// Aides de test de Dédale : pages factices pour valider le scénario sans le
// balisage du site (phase A), et sondes existe / aVideo lues dans des pages
// analysées par helpers/html.mjs (les mêmes servent aux vraies pages, phase B).
import { parseHTML, all, hasClass } from './html.mjs';
import { matches } from './cascade.mjs';

// Validation du scénario (8.1), sortie de machine.js à la revue finale du lot 4 : jamais appelée chez le visiteur,
// elle pesait 695 octets du budget de Dédale. Liste des problèmes, vide si tout va bien.
export const PAGES = ['accueil', 'projets', 'contact'];
export const TYPES = ['next', 'goto', 'video', 'download', 'link', 'finish'];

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

export const PAGES_FACTICES = {
    accueil: '<body data-page="accueil"><div class="profile-card"></div><div class="scene-band" id="scene-band"><canvas id="scene"></canvas></div><section id="parcours"></section></body>',
    projets: '<body data-page="projets"><div class="page-head" id="page-head"></div><article class="project-section" id="sniper"><button class="play-demo" data-video="a.mp4"></button></article><article class="project-section" id="aithan"><button class="play-demo" data-video="b.mp4"></button></article><article class="project-section" id="toutnight"></article></body>',
    contact: '<body data-page="contact"><div class="contact-form-card"></div></body>'
};

export const analyser = pages => Object.fromEntries(Object.entries(pages).map(([k, html]) => [k, parseHTML(html)]));

/** existe(page, sel) : un élément de la page vise sel ; aVideo(page, sel) : il contient un .play-demo à data-video. */
export function sondes(docs) {
    const trouver = (page, sel) => docs[page] ? all(docs[page], n => matches(n, sel)) : [];
    return {
        existe: (page, sel) => trouver(page, sel).length > 0,
        aVideo: (page, sel) => trouver(page, sel).some(n => all(n, x => hasClass(x, 'play-demo') && !!x.attrs['data-video']).length > 0)
    };
}
