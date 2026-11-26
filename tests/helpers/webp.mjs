function checkWebp(buf) {
    if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') throw new Error('pas un WebP');
}

// Dimensions d'un WebP, lues dans l'en-tête (lossy, lossless, étendu).
export function webpSize(buf) {
    checkWebp(buf);
    const chunk = buf.toString('ascii', 12, 16);
    if (chunk === 'VP8 ') return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
    if (chunk === 'VP8L') {
        const bits = buf.readUInt32LE(21);
        return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
    if (chunk === 'VP8X') return { width: buf.readUIntLE(24, 3) + 1, height: buf.readUIntLE(27, 3) + 1 };
    throw new Error(`bloc WebP inconnu : ${chunk}`);
}

// Blocs d'un WebP dans l'ordre, { id, data } ; erreur si le fichier est tronqué.
export function webpChunks(buf) {
    checkWebp(buf);
    const declared = buf.readUInt32LE(4) + 8;
    if (declared !== buf.length) throw new Error(`taille RIFF ${declared} octets, fichier ${buf.length}`);
    const chunks = [];
    for (let o = 12; o < buf.length; ) {
        const id = buf.toString('ascii', o, o + 4), size = buf.readUInt32LE(o + 4);
        if (o + 8 + size > buf.length) throw new Error(`bloc '${id}' tronqué`);
        chunks.push({ id, data: buf.subarray(o + 8, o + 8 + size) });
        o += 8 + size + (size & 1);
    }
    return chunks;
}

/* WebP fabriqué pour les témoins, l'inverse de webpSize : en-tête RIFF
   dont la taille déclarée est celle du fichier, bloc VP8X de la taille
   voulue, puis un bloc de remplissage jusqu'à `octets`. Assez pour
   webpSize et webpChunks, rien d'affichable. */
export function fauxWebp(largeur, hauteur, octets = 30) {
    if (octets !== 30 && octets < 38) throw new Error(`fauxWebp : 30 octets, ou 38 au moins (reçu ${octets})`);
    const b = Buffer.alloc(octets);
    b.write('RIFF', 0); b.writeUInt32LE(octets - 8, 4); b.write('WEBP', 8);
    b.write('VP8X', 12); b.writeUInt32LE(10, 16);
    b.writeUIntLE(largeur - 1, 24, 3); b.writeUIntLE(hauteur - 1, 27, 3);
    if (octets > 30) { b.write('FILL', 30); b.writeUInt32LE(octets - 38, 34); }
    return b;
}
