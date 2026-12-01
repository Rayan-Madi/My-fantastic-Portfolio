// Couleurs et contraste WCAG 2.x, sans arrondi, pour les tests (un seul
// calcul, partagé par les tests de Projets et de la page 404).

/** Couleur opaque en [r, g, b] : #rgb, #rrggbb, rgb() ou rgba(…, 1) ; null pour une forme non gérée (nom, hsl, transparence). */
export function rgb(c) {
    let m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c);
    if (m) {
        const h = m[1].length === 3 ? [...m[1]].map(x => x + x).join('') : m[1];
        return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
    }
    m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*1(?:\.0*)?\s*)?\)$/i.exec(c);
    return m ? m.slice(1, 4).map(Number) : null;
}

/** Luminance relative d'une couleur [r, g, b]. */
export const luminance = c => {
    const [r, g, b] = c.map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** Rapport de contraste entre deux couleurs [r, g, b], de 1 à 21. */
export const contraste = (a, b) => {
    const [claire, sombre] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (claire + 0.05) / (sombre + 0.05);
};

/** Couleur en [r, g, b, a] : les formes de rgb(), ou rgba(r, g, b, a) ; null sinon. */
export function rgba(c) {
    const opaque = rgb(c);
    if (opaque) return [...opaque, 1];
    const m = /^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d*\.?\d+)\s*\)$/i.exec(c);
    return m ? [...m.slice(1, 4).map(Number), Number(m[4])] : null;
}

/** Couleur [r, g, b, a] posée sur une couleur opaque [r, g, b]. */
export const composer = ([r, g, b, a], dessous) => [r, g, b].map((c, i) => c * a + dessous[i] * (1 - a));
