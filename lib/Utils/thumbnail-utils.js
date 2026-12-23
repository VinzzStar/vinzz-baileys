/**
 * Dynamic Thumbnail & ExternalAdReply Utilities
 * Generates pure-JS PNG thumbnails for Date/Time or Address without external dependencies.
 */
import zlib from 'zlib';
import fs from 'fs';

const FONT_5X7 = {
    '0': [0x3e, 0x51, 0x49, 0x45, 0x3e],
    '1': [0x00, 0x42, 0x7f, 0x40, 0x00],
    '2': [0x42, 0x61, 0x51, 0x49, 0x46],
    '3': [0x21, 0x41, 0x45, 0x4b, 0x31],
    '4': [0x18, 0x14, 0x12, 0x7f, 0x10],
    '5': [0x27, 0x45, 0x45, 0x45, 0x39],
    '6': [0x3c, 0x4a, 0x49, 0x49, 0x30],
    '7': [0x01, 0x71, 0x09, 0x05, 0x03],
    '8': [0x36, 0x49, 0x49, 0x49, 0x36],
    '9': [0x06, 0x49, 0x49, 0x29, 0x1e],
    'A': [0x7e, 0x11, 0x11, 0x11, 0x7e],
    'B': [0x7f, 0x49, 0x49, 0x49, 0x36],
    'C': [0x3e, 0x41, 0x41, 0x41, 0x22],
    'D': [0x7f, 0x41, 0x41, 0x22, 0x1c],
    'E': [0x7f, 0x49, 0x49, 0x49, 0x41],
    'F': [0x7f, 0x09, 0x09, 0x09, 0x01],
    'G': [0x3e, 0x41, 0x49, 0x49, 0x7a],
    'H': [0x7f, 0x08, 0x08, 0x08, 0x7f],
    'I': [0x00, 0x41, 0x7f, 0x41, 0x00],
    'J': [0x20, 0x40, 0x41, 0x3f, 0x01],
    'K': [0x7f, 0x08, 0x14, 0x22, 0x41],
    'L': [0x7f, 0x40, 0x40, 0x40, 0x40],
    'M': [0x7f, 0x02, 0x0c, 0x02, 0x7f],
    'N': [0x7f, 0x04, 0x08, 0x10, 0x7f],
    'O': [0x3e, 0x41, 0x41, 0x41, 0x3e],
    'P': [0x7f, 0x09, 0x09, 0x09, 0x06],
    'Q': [0x3e, 0x41, 0x51, 0x21, 0x5e],
    'R': [0x7f, 0x09, 0x19, 0x29, 0x46],
    'S': [0x46, 0x49, 0x49, 0x49, 0x31],
    'T': [0x01, 0x01, 0x7f, 0x01, 0x01],
    'U': [0x3f, 0x40, 0x40, 0x40, 0x3f],
    'V': [0x1f, 0x20, 0x40, 0x20, 0x1f],
    'W': [0x3f, 0x40, 0x38, 0x40, 0x3f],
    'X': [0x63, 0x14, 0x08, 0x14, 0x63],
    'Y': [0x07, 0x08, 0x70, 0x08, 0x07],
    'Z': [0x61, 0x51, 0x49, 0x45, 0x43],
    ':': [0x00, 0x36, 0x36, 0x00, 0x00],
    '-': [0x08, 0x08, 0x08, 0x08, 0x08],
    '.': [0x00, 0x60, 0x60, 0x00, 0x00],
    ',': [0x00, 0x50, 0x30, 0x00, 0x00],
    '/': [0x20, 0x10, 0x08, 0x04, 0x02],
    '|': [0x00, 0x00, 0x7f, 0x00, 0x00],
    '+': [0x08, 0x08, 0x3e, 0x08, 0x08],
    ' ': [0x00, 0x00, 0x00, 0x00, 0x00]
};

const crcTable = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) {
            c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
        }
        table[n] = c >>> 0;
    }
    return table;
})();

const crc32 = (buf) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
        c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
};

const pngChunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, 'ascii');
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([len, typeBuf, data, crcBuf]);
};

export const generateCardPng = (lines = ['VINZZSTAR'], options = {}) => {
    const width = options.width || 320;
    const height = options.height || 180;
    const bg = options.bgColor || [18, 22, 30];
    const border = options.borderColor || [235, 235, 245];
    const fg = options.textColor || [255, 255, 255];
    const accent = options.accentColor || [140, 180, 255];

    // RGBA raw buffer with filter byte 0 per row
    const stride = width * 4 + 1;
    const raw = Buffer.alloc(stride * height);

    for (let y = 0; y < height; y++) {
        const rowStart = y * stride;
        raw[rowStart] = 0;
        for (let x = 0; x < width; x++) {
            const p = rowStart + 1 + x * 4;
            const isBorder = x < 4 || x >= width - 4 || y < 4 || y >= height - 4;
            const rgb = isBorder ? border : bg;
            raw[p] = rgb[0];
            raw[p + 1] = rgb[1];
            raw[p + 2] = rgb[2];
            raw[p + 3] = 255;
        }
    }

    const drawText = (text, startX, startY, scale, color) => {
        const upper = String(text).toUpperCase();
        let cursorX = startX;
        for (const ch of upper) {
            const glyph = FONT_5X7[ch] || FONT_5X7[' '];
            for (let col = 0; col < 5; col++) {
                const bits = glyph[col];
                for (let row = 0; row < 7; row++) {
                    if ((bits >> row) & 1) {
                        for (let sy = 0; sy < scale; sy++) {
                            for (let sx = 0; sx < scale; sx++) {
                                const px = cursorX + col * scale + sx;
                                const py = startY + row * scale + sy;
                                if (px >= 6 && px < width - 6 && py >= 6 && py < height - 6) {
                                    const idx = py * stride + 1 + px * 4;
                                    raw[idx] = color[0];
                                    raw[idx + 1] = color[1];
                                    raw[idx + 2] = color[2];
                                }
                            }
                        }
                    }
                }
            }
            cursorX += 6 * scale;
        }
    };

    const cleanLines = lines.filter(Boolean).slice(0, 4);
    const scale = cleanLines.length <= 2 ? 3 : 2;
    const lineHeight = 9 * scale;
    const totalHeight = cleanLines.length * lineHeight;
    let y = Math.max(16, Math.floor((height - totalHeight) / 2));

    cleanLines.forEach((line, idx) => {
        const maxChars = Math.floor((width - 24) / (6 * scale));
        const clipped = String(line).slice(0, maxChars);
        const textWidth = clipped.length * 6 * scale;
        const x = Math.max(12, Math.floor((width - textWidth) / 2));
        drawText(clipped, x, y, scale, idx === 0 ? accent : fg);
        y += lineHeight + 4;
    });

    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 8; // bit depth
    ihdr[9] = 6; // RGBA
    ihdr[10] = 0;
    ihdr[11] = 0;
    ihdr[12] = 0;

    const idat = zlib.deflateSync(raw);
    return Buffer.concat([
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
        pngChunk('IHDR', ihdr),
        pngChunk('IDAT', idat),
        pngChunk('IEND', Buffer.alloc(0))
    ]);
};

export const formatDateInfo = (date = new Date(), locale = 'id-ID', timeZone = 'Asia/Jakarta') => {
    const dateStr = new Intl.DateTimeFormat(locale, {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone
    }).format(date);
    const timeStr = new Intl.DateTimeFormat(locale, {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
        timeZone
    }).format(date);
    return { dateStr, timeStr };
};

export const createDateThumbnail = (options = {}) => {
    const { dateStr, timeStr } = formatDateInfo(
        options.date || new Date(),
        options.locale || 'id-ID',
        options.timeZone || 'Asia/Jakarta'
    );
    const label = options.label || 'VINZZSTAR BOT';
    const png = generateCardPng([label, dateStr, timeStr]);
    return {
        buffer: png,
        title: dateStr,
        body: `${timeStr} • ${label}`
    };
};

export const createAddressThumbnail = (address = 'Indonesia', options = {}) => {
    const label = options.label || 'LOKASI';
    const parts = String(address).match(/.{1,22}(\s|$)/g) || [String(address)];
    const lines = [label, ...parts.map(p => p.trim()).slice(0, 3)];
    const png = generateCardPng(lines);
    return {
        buffer: png,
        title: String(address).slice(0, 80),
        body: options.body || 'VINZZSTAR LOCATION'
    };
};

export const resolveThumbnailBuffer = async (input) => {
    if (!input) return undefined;
    if (Buffer.isBuffer(input)) return input;
    if (input instanceof Uint8Array) return Buffer.from(input);
    if (typeof input === 'object' && typeof input.url === 'string') {
        return resolveThumbnailBuffer(input.url);
    }
    if (typeof input === 'string') {
        if (input.startsWith('http://') || input.startsWith('https://')) {
            const res = await fetch(input);
            if (res.ok) {
                return Buffer.from(await res.arrayBuffer());
            }
            return undefined;
        }
        if (input.startsWith('data:')) {
            const b64 = input.split(',')[1];
            return b64 ? Buffer.from(b64, 'base64') : undefined;
        }
        if (fs.existsSync(input)) {
            return fs.readFileSync(input);
        }
    }
    return undefined;
};

export const buildExternalAdReply = async (message = {}) => {
    const ad = message.externalAdReply ? { ...message.externalAdReply } : {};
    const thumbOpt = message.thumbnail;
    const isCompact = Boolean(message.compact || message.smallButton);

    if (thumbOpt === 'date' || message.dateThumbnail || thumbOpt?.type === 'date') {
        const dt = createDateThumbnail(typeof thumbOpt === 'object' ? thumbOpt : {});
        ad.title = ad.title || dt.title;
        ad.body = ad.body || dt.body;
        ad.thumbnail = ad.thumbnail || dt.buffer;
        ad.mediaType = ad.mediaType ?? 1;
    }
    else if (message.addressThumbnail || thumbOpt?.type === 'address') {
        const addrText = message.addressThumbnail || thumbOpt?.address || 'Alamat';
        const at = createAddressThumbnail(addrText, typeof thumbOpt === 'object' ? thumbOpt : {});
        ad.title = ad.title || at.title;
        ad.body = ad.body || at.body;
        ad.thumbnail = ad.thumbnail || at.buffer;
        ad.mediaType = ad.mediaType ?? 1;
    }
    else if (thumbOpt) {
        const buf = await resolveThumbnailBuffer(thumbOpt);
        if (buf) {
            ad.thumbnail = buf;
            ad.mediaType = ad.mediaType ?? 1;
        }
    }
    if (ad.thumbnail && !Buffer.isBuffer(ad.thumbnail)) {
        const resolved = await resolveThumbnailBuffer(ad.thumbnail);
        if (resolved) {
            ad.thumbnail = resolved;
        }
    }

    if (Object.keys(ad).length === 0) {
        return undefined;
    }

    if (typeof ad.renderLargerThumbnail === 'undefined') {
        ad.renderLargerThumbnail = !isCompact;
    }
    if (typeof ad.mediaType === 'undefined') {
        ad.mediaType = 1;
    }
    return ad;
};
