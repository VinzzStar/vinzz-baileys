/**
 * Text Formatting Utilities
 * Supports Small Caps ("huruf kecil capslock") and Gray/Muted WhatsApp & ANSI styling.
 */
const SMALL_CAPS_MAP = {
    a: 'ᴀ', b: 'ʙ', c: 'ᴄ', d: 'ᴅ', e: 'ᴇ', f: 'ꜰ', g: 'ɢ', h: 'ʜ', i: 'ɪ',
    j: 'ᴊ', k: 'ᴋ', l: 'ʟ', m: 'ᴍ', n: 'ɴ', o: 'ᴏ', p: 'ᴘ', q: 'ǫ', r: 'ʀ',
    s: 'ꜱ', t: 'ᴛ', u: 'ᴜ', v: 'ᴠ', w: 'ᴡ', x: 'x', y: 'ʏ', z: 'ᴢ'
};

export const toSmallCaps = (input = '') => {
    const str = String(input);
    // Preserve URLs so links remain clickable
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    return str.split(urlRegex).map((part, idx) => {
        if (idx % 2 === 1) return part;
        return part.replace(/[a-zA-Z]/g, ch => SMALL_CAPS_MAP[ch.toLowerCase()] || ch);
    }).join('');
};

export const toGraySmallCaps = (input = '', mode = 'none') => {
    const small = toSmallCaps(input);
    if (mode === 'mono') {
        return small
            .split('\n')
            .map(line => (line.trim() ? `\`${line}\`` : ''))
            .join('\n');
    }
    if (mode === 'codeblock') {
        return `\`\`\`\n${small}\n\`\`\``;
    }
    if (mode === 'quote') {
        return small
            .split('\n')
            .map(line => (line.trim() ? `> ${line}` : '>'))
            .join('\n');
    }
    return small;
};

export const toAnsiGraySmallCaps = (input = '') => {
    return `\x1b[90m${toSmallCaps(input)}\x1b[0m`;
};

export const applyTextStyle = (text, options = {}) => {
    if (!text) return text;
    if (options.grayText || options.fontStyle === 'gray-smallcaps') {
        return toGraySmallCaps(text, options.grayMode || 'none');
    }
    if (options.smallCaps || options.fontStyle === 'smallcaps') {
        return toSmallCaps(text);
    }
    return text;
};
