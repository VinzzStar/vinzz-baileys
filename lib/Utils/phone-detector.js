/**
 * Sender Phone Number Detector
 * Extracts actual phone numbers (not @s.whatsapp.net or @lid JIDs) from messages.
 */
import { isLidUser, isPnUser, jidDecode } from '../WABinary/index.js';

export const extractPhoneNumber = (jid) => {
    if (!jid || typeof jid !== 'string') return null;
    if (isLidUser(jid)) return null;
    const decoded = jidDecode(jid);
    if (!decoded?.user) return null;
    if (decoded.server === 'g.us' || decoded.server === 'newsletter' || decoded.server === 'broadcast') {
        return null;
    }
    const digits = decoded.user.replace(/\D/g, '');
    return digits.length >= 6 ? digits : null;
};

export const resolveSenderPhone = async (msg, lidMapping = null) => {
    if (!msg?.key) return null;
    const key = msg.key;

    // 1. Prefer explicit PN fields provided by Baileys v7 when available
    const directCandidates = [
        key.participantPn,
        key.senderPn,
        key.remoteJidAlt,
        key.participant,
        key.remoteJid
    ];

    for (const candidate of directCandidates) {
        if (!candidate) continue;
        if (isPnUser(candidate) || (!isLidUser(candidate) && candidate.includes('@s.whatsapp.net'))) {
            const phone = extractPhoneNumber(candidate);
            if (phone) return phone;
        }
    }

    // 2. Fallback: resolve LID to PN via Signal lidMapping if available
    const lidCandidate = [key.participant, key.remoteJid].find(j => isLidUser(j));
    if (lidCandidate && lidMapping?.getPNForLID) {
        try {
            const pnJid = await lidMapping.getPNForLID(lidCandidate);
            const phone = extractPhoneNumber(pnJid);
            if (phone) return phone;
        }
        catch {
            // ignore mapping lookup errors
        }
    }

    return null;
};
