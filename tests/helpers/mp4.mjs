// Taille d'affichage d'une vidéo MP4, lue dans la boîte tkhd de sa piste
// vidéo (largeur et hauteur en virgule fixe 16.16, en fin de boîte).
// Aucune dépendance ; erreur si le fichier n'en a pas.
const CONTAINERS = new Set(['moov', 'trak', 'mdia']);

function* boxes(buf, start, end) {
    for (let o = start; o + 8 <= end; ) {
        let size = buf.readUInt32BE(o), head = 8;
        const type = buf.toString('latin1', o + 4, o + 8);
        if (size === 1) { size = Number(buf.readBigUInt64BE(o + 8)); head = 16; }
        else if (size === 0) size = end - o;
        if (size < head || o + size > end) throw new Error(`boîte MP4 '${type}' tronquée`);
        yield { type, start: o + head, end: o + size };
        o += size;
    }
}

export function mp4Size(buf) {
    const walk = (start, end) => {
        for (const box of boxes(buf, start, end)) {
            if (box.type === 'tkhd') {
                const width = buf.readUInt32BE(box.end - 8) / 65536, height = buf.readUInt32BE(box.end - 4) / 65536;
                if (width && height) return { width, height };
            } else if (CONTAINERS.has(box.type)) {
                const found = walk(box.start, box.end);
                if (found) return found;
            }
        }
        return null;
    };
    const size = walk(0, buf.length);
    if (!size) throw new Error('aucune piste vidéo (tkhd) dans ce MP4');
    return size;
}

// Types de pistes (« vide », « soun »…), lus dans la boîte hdlr de chaque piste.
export function mp4Pistes(buf) {
    const types = [];
    const walk = (start, end) => {
        for (const box of boxes(buf, start, end)) {
            if (box.type === 'hdlr') types.push(buf.toString('latin1', box.start + 8, box.start + 12));
            else if (CONTAINERS.has(box.type)) walk(box.start, box.end);
        }
    };
    walk(0, buf.length);
    return types;
}

// Durée en secondes, lue dans la boîte mvhd (versions 0 et 1).
export function mp4Duree(buf) {
    for (const box of boxes(buf, 0, buf.length)) {
        if (box.type !== 'moov') continue;
        for (const b of boxes(buf, box.start, box.end)) {
            if (b.type !== 'mvhd') continue;
            const v1 = buf[b.start] === 1;
            const echelle = buf.readUInt32BE(b.start + (v1 ? 20 : 12));
            const duree = v1 ? Number(buf.readBigUInt64BE(b.start + 24)) : buf.readUInt32BE(b.start + 16);
            return duree / echelle;
        }
    }
    throw new Error('aucune boîte mvhd dans ce MP4');
}
