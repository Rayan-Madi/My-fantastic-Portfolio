// Aides de test de Dédale : pages factices pour valider le scénario sans le
// balisage du site (phase A), et sondes existe / aVideo lues dans des pages
// analysées par helpers/html.mjs (les mêmes servent aux vraies pages, phase B).
import { parseHTML, all, hasClass } from './html.mjs';
import { matches } from './cascade.mjs';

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
