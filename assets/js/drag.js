/* Glisser horizontal pour faire tourner la galaxie.

   pointercancel compte autant que pointerup : quand un geste vertical
   devient un défilement de page, le navigateur annule le pointeur sans
   pointerup, et sans cette écoute la caméra sautait au geste suivant.
   Les pointeurs non principaux (second doigt) sont ignorés.

   Seul le bouton principal lance le glissé (button 0) : un clic droit
   ouvre le menu contextuel, qui garde souvent le pointerup, et le clic du
   milieu lance le défilement automatique. Un mouvement sans aucun bouton
   enfoncé (buttons à 0) prouve qu'un pointerup s'est perdu : le glissé
   s'arrête là, sans tourner, sinon la galaxie suivrait le simple survol.
   Le doigt et le stylet envoient button 0 à l'appui et buttons à 1 tant
   qu'ils touchent : rien ne change pour eux. */
export function attachDrag(target, win, onDrag) {
    let dragging = false, lastX = 0;

    target.addEventListener('pointerdown', e => {
        if (!e.isPrimary || e.button !== 0) return;
        dragging = true;
        lastX = e.clientX;
    });

    const stop = e => { if (e.isPrimary) dragging = false; };
    win.addEventListener('pointerup', stop);
    win.addEventListener('pointercancel', stop);

    win.addEventListener('pointermove', e => {
        if (!dragging || !e.isPrimary) return;
        if (e.buttons === 0) { dragging = false; return; }
        onDrag(e.clientX - lastX);
        lastX = e.clientX;
    });

    return { get dragging() { return dragging; } };
}
