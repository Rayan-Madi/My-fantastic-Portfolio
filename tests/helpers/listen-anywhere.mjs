// Préchargé (node --import) dans un serveur qu'un test lance tel que le
// README l'écrit. Le programme garde le port et l'hôte qu'il a choisis,
// et les annonce comme d'habitude ; seule l'écoute se fait sur un port
// libre. L'adresse demandée et l'adresse réelle partent sur stderr, en une
// ligne JSON après ECOUTE. Le test ne dépend donc pas d'un 4173 libre (un
// serveur d'aperçu peut déjà l'occuper). À ne jamais importer dans le
// processus du test : il y changerait l'écoute de tous les serveurs.
import { Server } from 'node:net';

const MARK = 'ECOUTE ';

const listen = Server.prototype.listen;
Server.prototype.listen = function (port, ...rest) {
    const options = port !== null && typeof port === 'object';
    const demande = options ? { port: port.port, host: port.host } : { port, host: typeof rest[0] === 'string' ? rest[0] : undefined };
    this.once('listening', () => {
        const { port: reel, address } = this.address();
        process.stderr.write(`${MARK}${JSON.stringify({ demande, reel: { port: reel, host: address } })}\n`);
    });
    return listen.call(this, options ? { ...port, port: 0 } : 0, ...rest);
};
