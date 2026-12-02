import { DEFAULT_CONNECTION_CONFIG } from '../Defaults/index.js';
import { makeCommunitiesSocket } from './communities.js';
import { printVinzzstarWatermark } from '../Utils/vinzzstar-ui.js';
import { checkDependencies, ensurePackage, smartImport } from '../Utils/smart-brain.js';
import { getVpsIp, getVpsInfo } from '../Utils/vps-info.js';
import { resolveSenderPhone } from '../Utils/phone-detector.js';
import { toSmallCaps, toGraySmallCaps } from '../Utils/text-format.js';

// export the last socket layer
const makeWASocket = (config = {}) => {
    printVinzzstarWatermark({ silent: Boolean(config.silentWatermark) });
    checkDependencies({
        autoInstallCore: Boolean(config.autoInstallMissingPackages),
        silent: Boolean(config.silentWatermark)
    });
    const newConfig = {
        ...DEFAULT_CONNECTION_CONFIG,
        ...config
    };
    const sock = makeCommunitiesSocket(newConfig);
    sock.getVpsIp = getVpsIp;
    sock.getVpsInfo = getVpsInfo;
    sock.getSenderPhone = (msg) => resolveSenderPhone(msg, sock.signalRepository?.lidMapping);
    sock.toSmallCaps = toSmallCaps;
    sock.toGraySmallCaps = toGraySmallCaps;
    sock.ensurePackage = ensurePackage;
    sock.smartImport = smartImport;
    return sock;
};
export default makeWASocket;
//# sourceMappingURL=index.js.map