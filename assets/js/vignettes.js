/* ═══════════════════════════════════════════════════════
   Accueil, vignettes des projets.
   La vignette devient la fiche (spec 7.1) : au départ vers
   Projets, la vignette cliquée prend le nom proj si l'adresse
   vise sa fiche (quelle que soit sa forme : /mesprojets,
   /mesprojets.html, sous-chemin du miroir) ; sinon la
   transition est sautée. Au retour depuis le cache
   d'historique, le nom est retiré et le clic oublié.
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
})();
