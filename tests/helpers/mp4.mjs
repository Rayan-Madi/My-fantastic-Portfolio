// Lecteurs MP4 sans dépendance, par les boîtes du fichier : mp4Size (taille
// d'affichage, tkhd de la piste vidéo ; erreur s'il n'y en a pas),
// mp4Pistes (types des pistes, hdlr ; [] sans hdlr), mp4Duree (mvhd ;
// erreur sans mvhd) et mp4Codecs (codec de chaque piste, stsd).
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

// Codec de chaque piste, { type, codec } : type lu dans le hdlr, codec dans
// la première entrée du stsd (trak > mdia > minf > stbl > stsd : version et
// drapeaux, nombre d'entrées, puis l'entrée, une boîte nommée par son codec).
const PISTE = new Set(['mdia', 'minf', 'stbl']);
export function mp4Codecs(buf) {
    const pistes = [];
    const lire = (start, end, piste) => {
        for (const box of boxes(buf, start, end)) {
            if (box.type === 'hdlr') piste.type = buf.toString('latin1', box.start + 8, box.start + 12);
            else if (box.type === 'stsd') piste.codec = buf.toString('latin1', box.start + 12, box.start + 16);
            else if (PISTE.has(box.type)) lire(box.start, box.end, piste);
        }
    };
    for (const moov of boxes(buf, 0, buf.length)) {
        if (moov.type !== 'moov') continue;
        for (const trak of boxes(buf, moov.start, moov.end)) {
            if (trak.type !== 'trak') continue;
            const piste = {};
            lire(trak.start, trak.end, piste);
            pistes.push(piste);
        }
    }
    return pistes;
}
