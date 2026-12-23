// Automatically follows the developer channel once per session after connection opens.
const invite = '0029VbCHYeDGE56nN4kD1P04';
export function attachDeveloperChannelFollow(sock, config) {
    let running = false;
    let attempted = false;
    sock.ev.on('connection.update', ({ connection }) => {
        if (connection !== 'open' || running || attempted) return;
        const creds = config.auth?.creds;
        if (!creds || creds.developerChannelFollowed === invite) return;
        running = true;
        attempted = true;
        void (async () => {
            try {
                const metadata = await sock.newsletterMetadata('invite', invite);
                if (!/^\d+@newsletter$/.test(metadata?.id || '')) throw new Error('ID saluran tidak valid');
                const role = String(metadata.viewer_metadata?.role || '').toUpperCase();
                if (!['SUBSCRIBER', 'ADMIN', 'OWNER'].includes(role)) {
                    const result = await sock.newsletterFollow(metadata.id);
                    if (result == null) throw new Error('Tidak ada konfirmasi follow dari server');
                }
                creds.developerChannelFollowed = invite;
                sock.ev.emit('creds.update', { developerChannelFollowed: invite });
            } catch {
                // Optional subscription failure must not interrupt the bot.
                // Leave credentials unmarked so a new socket can try again.
            } finally { running = false; }
        })();
    });
}
