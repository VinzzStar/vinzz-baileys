/**
 * VINZZSTAR UI & Watermark Module
 * Displays the bright-white boxed VINZZSTAR banner and provides clean terminal formatting.
 */
const ANSI = {
    reset: '\x1b[0m',
    bold: '\x1b[1m',
    dim: '\x1b[2m',
    white: '\x1b[97m',
    brightWhite: '\x1b[1;97m',
    gray: '\x1b[90m',
    cyan: '\x1b[96m',
    green: '\x1b[92m',
    yellow: '\x1b[93m',
    red: '\x1b[91m',
    bgBlack: '\x1b[40m'
};

const VINZZSTAR_ART = [
    '██╗   ██╗██╗███╗   ██╗███████╗███████╗███████╗████████╗ █████╗ ██████╗ ',
    '██║   ██║██║████╗  ██║╚══███╔╝╚══███╔╝██╔════╝╚══██╔══╝██╔══██╗██╔══██╗',
    '██║   ██║██║██╔██╗ ██║  ███╔╝   ███╔╝ ███████╗   ██║   ███████║██████╔╝',
    '╚██╗ ██╔╝██║██║╚██╗██║ ███╔╝   ███╔╝  ╚════██║   ██║   ██╔══██║██╔══██╗',
    ' ╚████╔╝ ██║██║ ╚████║███████╗███████╗███████║   ██║   ██║  ██║██║  ██║',
    '  ╚═══╝  ╚═╝╚═╝  ╚═══╝╚══════╝╚══════╝╚══════╝   ╚═╝   ╚═╝  ╚═╝╚═╝  ╚═╝'
];

let watermarkShown = false;

export const printVinzzstarWatermark = (options = {}) => {
    const { force = false, vpsIp = null, version = '7.0.0-VINZZSTAR', silent = false } = options;
    if (silent || (watermarkShown && !force)) {
        return;
    }
    watermarkShown = true;

    const innerWidth = 76;
    const padLine = (text = '', align = 'center') => {
        const cleanLen = text.replace(/\x1b\[[0-9;]*m/g, '').length;
        const space = Math.max(0, innerWidth - cleanLen);
        if (align === 'left') {
            return '  ' + text + ' '.repeat(Math.max(0, space - 2));
        }
        const left = Math.floor(space / 2);
        const right = space - left;
        return ' '.repeat(left) + text + ' '.repeat(right);
    };

    const top = `${ANSI.brightWhite}╔${'═'.repeat(innerWidth)}╗${ANSI.reset}`;
    const empty = `${ANSI.brightWhite}║${' '.repeat(innerWidth)}║${ANSI.reset}`;
    const sep = `${ANSI.brightWhite}╠${'═'.repeat(innerWidth)}╣${ANSI.reset}`;
    const bottom = `${ANSI.brightWhite}╚${'═'.repeat(innerWidth)}╝${ANSI.reset}`;

    const lines = [top, empty];
    for (const artLine of VINZZSTAR_ART) {
        lines.push(`${ANSI.brightWhite}║${padLine(artLine, 'center')}║${ANSI.reset}`);
    }
    lines.push(empty);
    lines.push(sep);
    lines.push(`${ANSI.brightWhite}║${padLine(`BAILEYS CUSTOM EDITION  •  v${version}`, 'center')}║${ANSI.reset}`);
    lines.push(`${ANSI.brightWhite}║${padLine('ALL BUTTONS • CAROUSEL • ANTI-RECONNECT PAIRING • WA & WA BUSINESS', 'center')}║${ANSI.reset}`);
    if (vpsIp) {
        lines.push(`${ANSI.brightWhite}║${padLine(`VPS IP: ${vpsIp}`, 'center')}║${ANSI.reset}`);
    }
    lines.push(bottom);

    console.log('\n' + lines.join('\n') + '\n');
};

export const formatBox = (title, rows = [], color = ANSI.brightWhite) => {
    const width = 64;
    const hr = '─'.repeat(width);
    const out = [`${color}┌${hr}┐${ANSI.reset}`];
    if (title) {
        const pad = Math.max(0, width - title.length - 2);
        out.push(`${color}│ ${ANSI.bold}${title}${ANSI.reset}${color}${' '.repeat(pad)} │${ANSI.reset}`);
        out.push(`${color}├${hr}┤${ANSI.reset}`);
    }
    for (const row of rows) {
        const str = String(row);
        const cleanLen = str.replace(/\x1b\[[0-9;]*m/g, '').length;
        const pad = Math.max(0, width - cleanLen - 2);
        out.push(`${color}│ ${str}${' '.repeat(pad)} │${ANSI.reset}`);
    }
    out.push(`${color}└${hr}┘${ANSI.reset}`);
    return out.join('\n');
};

export const logStatus = (label, message, level = 'info') => {
    const badgeColor = level === 'error'
        ? ANSI.red
        : level === 'warn'
            ? ANSI.yellow
            : level === 'ok'
                ? ANSI.green
                : ANSI.cyan;
    console.log(`${badgeColor}[VINZZSTAR:${label}]${ANSI.reset} ${message}`);
};

export { ANSI };
