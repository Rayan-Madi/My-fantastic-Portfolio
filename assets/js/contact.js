/* ═══════════════════════════════════════════════════════
   Envoi du formulaire vers Formspree, sans quitter la page.
   En cas d'échec, on renvoie vers l'adresse directe plutôt
   que d'afficher une alerte qui ne mène nulle part.
   Réussi, le bouton dit « Envoyé » avec une coche pendant
   2,5 s (spec 7.3), en plus du message.
   Pendant l'envoi, le bouton est dit inactif (aria-disabled)
   sans être désactivé : désactivé, il perdait le focus, qui
   ne lui revenait pas. Un second envoi est refusé ici.
   De l'envoi au retour d'« Envoyer », le libellé garde sa
   largeur de repos : le bouton ne change pas de taille.
   ═══════════════════════════════════════════════════════ */

(() => {
    const form = document.getElementById('contact-form');
    if (!form) return;

    const status = document.getElementById('form-status');
    const btn = form.querySelector('.submit-btn');
    const label = btn.querySelector('span');
    const initial = label.textContent;
    let envoye = 0;   // minuteur de l'état « Envoyé »
    let enCours = false;

    const repos = () => {
        btn.classList.remove('ok');
        label.textContent = initial;
        label.style.minWidth = '';
    };

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (enCours) return;
        enCours = true;
        clearTimeout(envoye);
        btn.classList.remove('ok');
        btn.setAttribute('aria-disabled', 'true');
        label.style.minWidth = `${label.getBoundingClientRect().width}px`;
        label.textContent = 'Envoi…';
        status.textContent = '';
        status.className = 'form-status';

        try {
            const res = await fetch(form.action, {
                method: 'POST',
                body: new FormData(form),
                headers: { Accept: 'application/json' }
            });
            if (!res.ok) throw new Error(res.status);

            form.reset();
            status.textContent = 'Message envoyé. Je réponds sous 24 h.';
            status.className = 'form-status ok';
            btn.classList.add('ok');
            label.textContent = 'Envoyé';
            envoye = setTimeout(repos, 2500);
        } catch (err) {
            status.innerHTML =
                'L\'envoi a échoué. Écrivez-moi directement à ' +
                '<a href="mailto:madirayan75015@gmail.com">madirayan75015@gmail.com</a>.';
            status.className = 'form-status err';
            repos();
        } finally {
            enCours = false;
            btn.removeAttribute('aria-disabled');
        }
    });
})();
