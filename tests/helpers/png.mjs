// PNG pour les tests : dimensions, pixels (8 bits par canal, RVB ou RVBA,
// sans entrelacement : ce que rend Page.captureScreenshot d'Edge) et PNG
// fabriqué pour les témoins. node:zlib seul, aucune dépendance.
import { crc32, deflateSync, inflateSync } from 'node:zlib';

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// Blocs du fichier, dans l'ordre : { type, data }.
function blocs(buf) {
    if (!buf.subarray(0, 8).equals(SIGNATURE)) throw new Error('pas un PNG');
    const out = [];
    for (let o = 8; o < buf.length; ) {
        const n = buf.readUInt32BE(o), type = buf.toString('latin1', o + 4, o + 8);
        if (o + 12 + n > buf.length) throw new Error(`bloc ${type} tronqué`);
        out.push({ type, data: buf.subarray(o + 8, o + 8 + n) });
        o += 12 + n;
    }
    if (out[0]?.type !== 'IHDR') throw new Error('PNG sans IHDR en tête');
    return out;
}

export function pngSize(buf) {
    const [ihdr] = blocs(buf);
    return { width: ihdr.data.readUInt32BE(0), height: ihdr.data.readUInt32BE(4) };
}

/** { width, height, rgb(x, y) -> [r, g, b] } ; les filtres PNG 0 à 4 sont défaits. */
export function pngPixels(buf) {
    const b = blocs(buf), ihdr = b[0].data;
    const width = ihdr.readUInt32BE(0), height = ihdr.readUInt32BE(4);
    const [profondeur, type, entrelacement] = [ihdr[8], ihdr[9], ihdr[12]];
    const canaux = { 2: 3, 6: 4 }[type];
    if (profondeur !== 8 || !canaux || entrelacement !== 0) {
        throw new Error(`PNG non géré : profondeur ${profondeur}, type ${type}, entrelacement ${entrelacement}`);
    }
    const brut = inflateSync(Buffer.concat(b.filter(x => x.type === 'IDAT').map(x => x.data)));
    const ligne = width * canaux, px = Buffer.alloc(ligne * height);
    for (let y = 0; y < height; y++) {
        const filtre = brut[y * (ligne + 1)], src = y * (ligne + 1) + 1, dst = y * ligne;
        for (let i = 0; i < ligne; i++) {
            const a = i >= canaux ? px[dst + i - canaux] : 0;
            const h = y > 0 ? px[dst - ligne + i] : 0;
            const c = y > 0 && i >= canaux ? px[dst - ligne + i - canaux] : 0;
            const p = a + h - c, pa = Math.abs(p - a), pb = Math.abs(p - h), pc = Math.abs(p - c);
            const predit = [0, a, h, (a + h) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? h : c][filtre];
            if (predit === undefined) throw new Error(`filtre PNG inconnu : ${filtre}`);
            px[dst + i] = (brut[src + i] + predit) & 0xff;
        }
    }
    return { width, height, rgb: (x, y) => { const o = (y * width + x) * canaux; return [px[o], px[o + 1], px[o + 2]]; } };
}

/** PNG fait de lignes déjà filtrées (pour chacune, l'octet du filtre puis
    ses octets), tel quel : les témoins du décodeur y écrivent chaque filtre
    à la main, et les formes non gérées (type, profondeur, entrelacement). */
export function pngDeLignes(width, height, lignes, { type = 2, profondeur = 8, entrelacement = 0 } = {}) {
    const bloc = (nom, data) => {
        const t = Buffer.from(nom, 'latin1'), taille = Buffer.alloc(4), crc = Buffer.alloc(4);
        taille.writeUInt32BE(data.length);
        crc.writeUInt32BE(crc32(Buffer.concat([t, data])));
        return Buffer.concat([taille, t, data, crc]);
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = profondeur; ihdr[9] = type; ihdr[12] = entrelacement;
    return Buffer.concat([SIGNATURE, bloc('IHDR', ihdr), bloc('IDAT', deflateSync(Buffer.from(lignes))), bloc('IEND', Buffer.alloc(0))]);
}

/** PNG RVB fabriqué pour les témoins : couleur(x, y) -> [r, g, b], filtre 0. */
export function fauxPng(width, height, couleur) {
    const brut = Buffer.alloc((width * 3 + 1) * height);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) brut.set(couleur(x, y), y * (width * 3 + 1) + 1 + x * 3);
    }
    return pngDeLignes(width, height, brut);
}
