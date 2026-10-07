/* Glisser horizontal pour faire tourner la galaxie.

   pointercancel compte autant que pointerup : quand un geste vertical
   devient un défilement de page, le navigateur annule le pointeur sans
   pointerup, et sans cette écoute la caméra sautait au geste suivant.
   Les pointeurs non principaux (second doigt) sont ignorés. */
export function attachDrag(target, win, onDrag) {
    let dragging = false, lastX = 0;

    target.addEventListener('pointerdown', e => {
        if (!e.isPrimary) return;
        dragging = true;
        lastX = e.clientX;
    });

    const stop = e => { if (e.isPrimary) dragging = false; };
    win.addEventListener('pointerup', stop);
    win.addEventListener('pointercancel', stop);

    win.addEventListener('pointermove', e => {
        if (!dragging || !e.isPrimary) return;
        onDrag(e.clientX - lastX);
        lastX = e.clientX;
    });

    return { get dragging() { return dragging; } };
}
