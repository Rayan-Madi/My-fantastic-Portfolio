/* ═══════════════════════════════════════════════════════
   Accueil, vignettes des projets.
   La vignette devient la fiche (spec 7.1) : au départ vers
   Projets, la vignette cliquée prend le nom proj si l'adresse
   vise sa fiche (quelle que soit sa forme : /mesprojets,
   /mesprojets.html, sous-chemin du miroir) ; sinon la
   transition est sautée. Au retour depuis le cache
   d'historique, le nom est retiré et le clic oublié.
   Aperçu au survol (spec 7.2) : après 150 ms, la démo muette
   en boucle couvre l'image ; à la sortie, et au retour depuis
   le cache d'historique, elle est arrêtée, son téléchargement
   coupé (source retirée, load) puis retirée. Seulement
   avec un pointeur fin qui survole, sans mouvement réduit ni
   économie de données (saveData n'existe que dans Chromium).
   data-preview répète le data-video de la fiche (un test les
   compare).
   ═══════════════════════════════════════════════════════ */

(() => {
    let cliquee = null;
    document.addEventListener('click', e => {
        cliquee = e.target.closest?.('.project-card[data-project]') ?? null;
    });

    addEventListener('pageswap', e => {
        if (!e.viewTransition) return;
        // Sautée ici, ou abandonnée en route : sa promesse ready est rejetée,
        // et sans suite prévue la console de la page en ferait une erreur.
        e.viewTransition.ready.catch(() => {});
        let url = null;
        try { url = new URL(e.activation?.entry?.url); } catch { /* adresse illisible : pas de fiche visée */ }
        const id = url && /\/mesprojets(?:\.html)?$/.test(url.pathname) ? url.hash.slice(1) : '';
        if (cliquee && id && cliquee.dataset.project === id) cliquee.style.viewTransitionName = 'proj';
        else e.viewTransition.skipTransition();
    });

    // persisted : page rendue par le cache d'historique (pageshow suit aussi
    // le premier chargement, parfois après un clic sur une vignette).
    addEventListener('pageshow', e => {
        if (!e.persisted) return;
        cliquee = null;
        document.querySelectorAll('.project-card').forEach(c => { c.style.viewTransitionName = ''; });
    });

    const apercu = matchMedia('(hover: hover) and (pointer: fine)').matches
        && !matchMedia('(prefers-reduced-motion: reduce)').matches
        && !navigator.connection?.saveData;
    if (!apercu) return;
    document.querySelectorAll('.project-card[data-preview]').forEach(carte => {
        let minuteur = 0, video = null;
        carte.addEventListener('mouseenter', () => {
            minuteur = setTimeout(() => {
                video = document.createElement('video');
                video.className = 'project-preview';
                video.muted = video.loop = video.playsInline = true;
                for (const a of ['muted', 'loop', 'playsinline']) video.setAttribute(a, '');
                video.setAttribute('aria-hidden', 'true');
                video.src = carte.dataset.preview;
                carte.querySelector('.project-cover').append(video);
                video.play().catch(() => { /* lecture refusée : l'image reste */ });
            }, 150);
        });
        const sortir = () => {
            clearTimeout(minuteur);
            if (video) {
                video.pause();
                video.removeAttribute('src');
                video.load();
                video.remove();
            }
            video = null;
        };
        carte.addEventListener('mouseleave', sortir);
        addEventListener('pageshow', e => { if (e.persisted) sortir(); });
    });
})();
