// Taille d'affichage d'une vidéo MP4, lue dans la boîte tkhd de sa piste
// vidéo (largeur et hauteur en virgule fixe 16.16, en fin de boîte).
// Aucune dépendance ; erreur si le fichier n'en a pas.
const CONTAINERS = new Set(['moov', 'trak']);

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
