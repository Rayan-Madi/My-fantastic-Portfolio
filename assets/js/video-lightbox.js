// Lightbox vidéo : un <dialog> ouvert par showModal(). Le navigateur
// garde le focus dedans et ferme sur Échap ; tout le nettoyage passe
// par l'événement close, quelle que soit la cause de fermeture.
(function () {
    const lightbox = document.getElementById('video-lightbox');
    if (!lightbox) return;

    const player = document.getElementById('video-lightbox-player');
    const titleEl = document.getElementById('video-lightbox-title');
    let lastTrigger = null;

    // Sous-titres d'une démo (data-captions du bouton) : une piste en
    // français, que le visiteur active depuis le lecteur (pas de default).
    function setCaptions(src) {
        player.querySelectorAll('track').forEach(function (t) { t.remove(); });
        if (!src) return;
        const track = document.createElement('track');
        track.setAttribute('kind', 'captions');
        track.setAttribute('srclang', 'fr');
        track.setAttribute('label', 'Français');
        track.setAttribute('src', src);
        player.appendChild(track);
    }

    function open(src, title, trigger, poster, captions) {
        // Navigateur sans <dialog> (Safari avant 15.4, Firefox avant 98) :
        // la vidéo s'ouvre seule dans l'onglet, la page n'est jamais bloquée.
        if (typeof lightbox.showModal !== 'function') { location.assign(src); return; }
        lastTrigger = trigger || null;
        titleEl.textContent = title || '';
        if (poster) { player.poster = poster; } else { player.removeAttribute('poster'); }
        setCaptions(captions);
        player.src = src;
        lightbox.showModal();
        document.body.style.overflow = 'hidden';
        player.play().catch(function () { /* lecture bloquée : le visiteur cliquera play */ });
    }

    lightbox.addEventListener('close', function () {
        player.pause();
        player.removeAttribute('src');
        setCaptions(null);
        player.load(); // libère le buffer
        document.body.style.overflow = '';
        if (lastTrigger) lastTrigger.focus();
    });

    document.querySelectorAll('.play-demo').forEach(function (btn) {
        btn.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            open(btn.dataset.video, btn.dataset.title, btn, btn.dataset.poster, btn.dataset.captions);
        });
    });

    lightbox.querySelectorAll('[data-close]').forEach(function (el) {
        el.addEventListener('click', function () { lightbox.close(); });
    });
})();
