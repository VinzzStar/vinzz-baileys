/**
 * Interactive, Button, Carousel & Combined Context Builder
 * Supports:
 * - All button types (buttonsMessage, templateMessage, listMessage, nativeFlowMessage)
 * - Compact / smaller buttons (compact: true / smallButton: true)
 * - Carousel / horizontal scroll messages (cards / carousel)
 * - Combined Channel Forward + Buttons + Thumbnail in 1 message
 * - Small Caps / Gray text styling
 */
import fs from 'fs';
import { WAProto } from '../Types/index.js';
import { applyTextStyle, toSmallCaps } from './text-format.js';
import { buildExternalAdReply, generateCardPng } from './thumbnail-utils.js';

const normalizeMediaInput = (input) => {
    if (!input) return undefined;
    if (Buffer.isBuffer(input) || input instanceof Uint8Array) return Buffer.from(input);
    if (typeof input === 'string') {
        if (fs.existsSync(input)) {
            return fs.readFileSync(input);
        }
        return { url: input };
    }
    if (typeof input === 'object' && typeof input.url === 'string' && fs.existsSync(input.url)) {
        return fs.readFileSync(input.url);
    }
    return input;
};

const normalizeNativeButton = (btn) => {
    if (!btn || typeof btn !== 'object') return null;
    if (btn.name && typeof btn.buttonParamsJson === 'string') {
        return { name: btn.name, buttonParamsJson: btn.buttonParamsJson };
    }
    const type = (btn.type || btn.name || 'reply').toLowerCase();
    const displayText = btn.text || btn.displayText || btn.title || 'Button';

    switch (type) {
        case 'reply':
        case 'quick_reply':
            return {
                name: 'quick_reply',
                buttonParamsJson: JSON.stringify({
                    display_text: displayText,
                    id: btn.id || btn.buttonId || displayText
                })
            };
        case 'url':
        case 'cta_url':
            return {
                name: 'cta_url',
                buttonParamsJson: JSON.stringify({
                    display_text: displayText,
                    url: btn.url,
                    merchant_url: btn.merchant_url || btn.url
                })
            };
        case 'call':
        case 'cta_call':
            return {
                name: 'cta_call',
                buttonParamsJson: JSON.stringify({
                    display_text: displayText,
                    phone_number: btn.phoneNumber || btn.phone_number || btn.number
                })
            };
        case 'copy':
        case 'cta_copy':
            return {
                name: 'cta_copy',
                buttonParamsJson: JSON.stringify({
                    display_text: displayText,
                    id: btn.id || 'copy_btn',
                    copy_code: btn.copyCode || btn.copy_code || btn.code || ''
                })
            };
        case 'select':
        case 'single_select': {
            const normSections = (btn.sections || []).map(sec => ({
                title: sec.title || '',
                highlight_label: sec.highlight_label || '',
                rows: (sec.rows || []).map(r => ({
                    header: r.header || '',
                    title: r.title || '',
                    description: r.description || '',
                    id: r.id || r.rowId || r.title || ''
                }))
            }));
            return {
                name: 'single_select',
                buttonParamsJson: JSON.stringify({
                    title: displayText,
                    sections: normSections
                })
            };
        }
        case 'catalog':
        case 'cta_catalog':
            return {
                name: 'cta_catalog',
                buttonParamsJson: JSON.stringify({
                    business_phone_number: btn.businessOwnerJid || btn.phoneNumber || ''
                })
            };
        case 'reminder':
        case 'cta_reminder':
            return {
                name: 'cta_reminder',
                buttonParamsJson: JSON.stringify({
                    display_text: displayText,
                    id: btn.id || 'reminder_btn'
                })
            };
        case 'location':
        case 'send_location':
            return {
                name: 'send_location',
                buttonParamsJson: JSON.stringify({})
            };
        default:
            return {
                name: type,
                buttonParamsJson: typeof btn.params === 'string'
                    ? btn.params
                    : JSON.stringify(btn.params || { display_text: displayText, id: btn.id || displayText })
            };
    }
};

export const buildCombinedContextInfo = async (message = {}) => {
    const ctx = message.contextInfo ? { ...message.contextInfo } : {};

    // Forward Newsletter / Saluran support
    const nl = message.forwardNewsletter || message.newsletter || message.channel;
    if (nl && (nl.jid || nl.newsletterJid)) {
        ctx.isForwarded = ctx.isForwarded ?? true;
        ctx.forwardingScore = ctx.forwardingScore ?? message.forwardingScore ?? 999;
        ctx.forwardedNewsletterMessageInfo = {
            newsletterJid: nl.jid || nl.newsletterJid,
            newsletterName: nl.name || nl.newsletterName || 'Channel',
            serverMessageId: nl.serverMessageId ?? nl.messageId ?? 100,
            contentType: nl.contentType ?? 1,
            accessibilityText: nl.accessibilityText
        };
    }
    else if (message.isForwarded) {
        ctx.isForwarded = true;
        ctx.forwardingScore = ctx.forwardingScore ?? message.forwardingScore ?? 1;
    }

    // Thumbnail / ExternalAdReply (including Date or Address thumbnail)
    const adReply = await buildExternalAdReply(message);
    if (adReply) {
        ctx.externalAdReply = {
            ...(ctx.externalAdReply || {}),
            ...adReply
        };
    }

    return Object.keys(ctx).length > 0 ? ctx : undefined;
};

export const buildInteractiveMessageContent = async (message, options, prepareMediaFn) => {
    const styleOpts = {
        smallCaps: message.smallCaps,
        grayText: message.grayText,
        grayMode: message.grayMode,
        fontStyle: message.fontStyle
    };
    const isCompact = Boolean(message.compact || message.smallButton);
    const contextInfo = await buildCombinedContextInfo(message);

    // 1. Carousel / Horizontal Scroll Message ("pesan gulir ke samping")
    if (Array.isArray(message.cards || message.carousel)) {
        const rawCards = message.cards || message.carousel;
        const cards = [];
        for (const card of rawCards) {
            const cardButtons = (card.interactiveButtons || card.buttons || [])
                .map(b => {
                    const nb = normalizeNativeButton(
                        (styleOpts.smallCaps || styleOpts.grayText) && b?.text
                            ? { ...b, text: toSmallCaps(b.text) }
                            : b
                    );
                    return nb;
                })
                .filter(Boolean);

            let header = {
                title: toSmallCaps(card.title || ''),
                subtitle: toSmallCaps(card.subtitle || ''),
                hasMediaAttachment: false
            };

            const cardImage = normalizeMediaInput(card.image || message.image);
            const cardVideo = normalizeMediaInput(card.video);

            if (cardVideo && prepareMediaFn) {
                const media = await prepareMediaFn({ video: cardVideo }, options);
                header = { ...header, hasMediaAttachment: true, videoMessage: media.videoMessage };
            }
            else if (cardImage && prepareMediaFn) {
                const media = await prepareMediaFn({ image: cardImage }, options);
                header = { ...header, hasMediaAttachment: true, imageMessage: media.imageMessage };
            }
            else if (prepareMediaFn) {
                // WhatsApp carousel cards require a media attachment to render
                const fallbackPng = generateCardPng([card.title || 'VINZZSTAR', card.body || '']);
                const media = await prepareMediaFn({ image: fallbackPng }, options);
                header = { ...header, hasMediaAttachment: true, imageMessage: media.imageMessage };
            }

            cards.push({
                header: WAProto.Message.InteractiveMessage.Header.create(header),
                body: WAProto.Message.InteractiveMessage.Body.create({
                    text: applyTextStyle(card.body || card.text || '', styleOpts)
                }),
                footer: WAProto.Message.InteractiveMessage.Footer.create({
                    text: toSmallCaps(card.footer || '')
                }),
                nativeFlowMessage: WAProto.Message.InteractiveMessage.NativeFlowMessage.create({
                    buttons: cardButtons,
                    ...(isCompact ? { messageParamsJson: JSON.stringify({ bottom_sheet: { in_thread_buttons_limit: 2 } }) } : {})
                })
            });
        }

        return {
            viewOnceMessage: {
                message: {
                    messageContextInfo: {
                        deviceListMetadata: {},
                        deviceListMetadataVersion: 2
                    },
                    interactiveMessage: WAProto.Message.InteractiveMessage.create({
                        body: { text: applyTextStyle(message.text || message.body || '', styleOpts) },
                        footer: { text: toSmallCaps(message.footer || '') },
                        header: message.title ? { title: toSmallCaps(message.title), hasMediaAttachment: false } : undefined,
                        carouselMessage: WAProto.Message.InteractiveMessage.CarouselMessage.create({
                            cards,
                            messageVersion: 1
                        }),
                        contextInfo
                    })
                }
            }
        };
    }

    // 2. Native Flow / Interactive Buttons
    const nativeBtns = message.interactiveButtons || message.nativeButtons;
    const hasNativeTypedButtons = Array.isArray(message.buttons) && message.buttons.some(b =>
        b && (b.name || (b.type && typeof b.type === 'string' && ['url', 'cta_url', 'call', 'cta_call', 'copy', 'cta_copy', 'select', 'single_select', 'catalog', 'cta_catalog', 'reminder', 'cta_reminder', 'location', 'send_location', 'reply', 'quick_reply'].includes(b.type.toLowerCase())))
    );

    if (Array.isArray(nativeBtns) || hasNativeTypedButtons) {
        const rawList = Array.isArray(nativeBtns) ? nativeBtns : message.buttons;
        const buttons = rawList.map(normalizeNativeButton).filter(Boolean);

        let header = message.title || message.subtitle
            ? {
                title: applyTextStyle(message.title || '', styleOpts),
                subtitle: applyTextStyle(message.subtitle || '', styleOpts),
                hasMediaAttachment: false
            }
            : undefined;

        if (message.image && prepareMediaFn) {
            const media = await prepareMediaFn({ image: message.image }, options);
            header = { ...(header || {}), hasMediaAttachment: true, imageMessage: media.imageMessage };
        }
        else if (message.video && prepareMediaFn) {
            const media = await prepareMediaFn({ video: message.video }, options);
            header = { ...(header || {}), hasMediaAttachment: true, videoMessage: media.videoMessage };
        }
        else if (message.document && prepareMediaFn) {
            const media = await prepareMediaFn({ document: message.document, mimetype: message.mimetype || 'application/pdf', fileName: message.fileName || 'file.pdf' }, options);
            header = { ...(header || {}), hasMediaAttachment: true, documentMessage: media.documentMessage };
        }

        // PATCH: locationHeader support for native flow (interactiveButtons)
        if (message.locationHeader) {
            const lh = message.locationHeader;
            const thumbBuf = normalizeMediaInput(lh.thumbnail || message.thumbnail);
            header = {
                ...(header || {}),
                hasMediaAttachment: true,
                locationMessage: {
                    degreesLatitude: lh.degreesLatitude ?? 0,
                    degreesLongitude: lh.degreesLongitude ?? 0,
                    name: lh.title || lh.name || '',
                    address: lh.subtitle || lh.address || '',
                    jpegThumbnail: Buffer.isBuffer(thumbBuf) ? thumbBuf : undefined
                }
            };
        }

        const nativeFlowMessage = {
            buttons,
            ...(isCompact
                ? {
                    messageParamsJson: JSON.stringify({
                        bottom_sheet: { in_thread_buttons_limit: Math.min(2, buttons.length || 1) }
                    })
                }
                : {})
        };

        return {
            viewOnceMessage: {
                message: {
                    messageContextInfo: {
                        deviceListMetadata: {},
                        deviceListMetadataVersion: 2
                    },
                    interactiveMessage: WAProto.Message.InteractiveMessage.create({
                        header,
                        body: { text: applyTextStyle(message.text || message.caption || message.body || '', styleOpts) },
                        footer: { text: applyTextStyle(message.footer || '', styleOpts) },
                        nativeFlowMessage,
                        contextInfo
                    })
                }
            }
        };
    }

    // 3. List Message
    if (Array.isArray(message.sections)) {
        return {
            listMessage: WAProto.Message.ListMessage.create({
                title: applyTextStyle(message.title || '', styleOpts),
                description: applyTextStyle(message.text || message.description || '', styleOpts),
                buttonText: applyTextStyle(message.buttonText || 'Menu', styleOpts),
                footerText: applyTextStyle(message.footer || '', styleOpts),
                listType: message.listType ?? WAProto.Message.ListMessage.ListType.SINGLE_SELECT,
                sections: message.sections,
                contextInfo
            })
        };
    }

    // 4. Legacy / ButtonV2 Buttons Message (renders floating pill buttons side-by-side with gap + supports externalAdReply!)
    if (Array.isArray(message.buttons)) {
        const formattedButtons = message.buttons.map((b, idx) => {
            if (b.nativeFlowInfo) {
                return {
                    buttonId: b.buttonId || b.id || `btn_${idx + 1}`,
                    buttonText: { displayText: b.buttonText?.displayText || b.text || b.displayText || `Button ${idx + 1}` },
                    type: b.type || 2,
                    nativeFlowInfo: b.nativeFlowInfo
                };
            }
            if (b.sections && !b.buttonId) {
                const normSections = b.sections.map(sec => ({
                    ...sec,
                    rows: (sec.rows || []).map(r => ({
                        header: r.header || '',
                        title: r.title || '',
                        description: r.description || '',
                        id: r.id || r.rowId || r.title || ''
                    }))
                }));
                return {
                    type: 2,
                    nativeFlowInfo: {
                        name: 'single_select',
                        paramsJson: JSON.stringify({
                            title: b.text || b.displayText || 'Menu',
                            sections: normSections
                        })
                    }
                };
            }
            return {
                buttonId: b.buttonId || b.id || `btn_${idx + 1}`,
                buttonText: { displayText: b.buttonText?.displayText || b.text || b.displayText || `Button ${idx + 1}` },
                type: b.type || 1
            };
        });

        const btnMsg = {
            contentText: applyTextStyle(message.text || message.caption || '', styleOpts),
            footerText: toSmallCaps(message.footer || ''),
            buttons: formattedButtons,
            headerType: message.locationHeader ? 6 : (message.headerType ?? 1),
            viewOnce: true,
            contextInfo
        };

        if (message.locationHeader) {
            const lh = message.locationHeader;
            const thumbBuf = normalizeMediaInput(lh.thumbnail || message.thumbnail);
            btnMsg.locationMessage = {
                degreesLatitude: lh.degreesLatitude ?? 0,
                degreesLongitude: lh.degreesLongitude ?? 0,
                name: lh.title || lh.name || '',
                address: lh.subtitle || lh.address || '',
                jpegThumbnail: Buffer.isBuffer(thumbBuf) ? thumbBuf : undefined
            };
        }

        if (message.image && prepareMediaFn) {
            const media = await prepareMediaFn({ image: message.image }, options);
            btnMsg.imageMessage = media.imageMessage;
            btnMsg.headerType = 4;
        }
        else if (message.video && prepareMediaFn) {
            const media = await prepareMediaFn({ video: message.video }, options);
            btnMsg.videoMessage = media.videoMessage;
            btnMsg.headerType = 5;
        }
        else if (message.document && prepareMediaFn) {
            const media = await prepareMediaFn({ document: message.document, mimetype: message.mimetype || 'application/pdf', fileName: message.fileName || 'file.pdf' }, options);
            btnMsg.documentMessage = media.documentMessage;
            btnMsg.headerType = 3;
        }

        return {
            buttonsMessage: WAProto.Message.ButtonsMessage.create(btnMsg)
        };
    }

    // 5. Template Buttons Message
    if (Array.isArray(message.templateButtons)) {
        return {
            templateMessage: WAProto.Message.TemplateMessage.create({
                hydratedTemplate: {
                    hydratedContentText: applyTextStyle(message.text || message.caption || '', styleOpts),
                    hydratedFooterText: applyTextStyle(message.footer || '', styleOpts),
                    hydratedButtons: message.templateButtons
                },
                contextInfo
            })
        };
    }

    return null;
};

export const getInteractiveAdditionalNodes = (message) => {
    if (!message || typeof message !== 'object') return [];

    // Unwrap viewOnce / ephemeral wrappers
    let inner = message;
    for (let i = 0; i < 4; i++) {
        if (inner?.viewOnceMessage?.message) inner = inner.viewOnceMessage.message;
        else if (inner?.viewOnceMessageV2?.message) inner = inner.viewOnceMessageV2.message;
        else if (inner?.viewOnceMessageV2Extension?.message) inner = inner.viewOnceMessageV2Extension.message;
        else if (inner?.ephemeralMessage?.message) inner = inner.ephemeralMessage.message;
        else break;
    }

    if (inner?.interactiveMessage) {
        const hasCarousel = Boolean(inner.interactiveMessage.carouselMessage);
        const firstCardBtn = inner.interactiveMessage.carouselMessage?.cards?.[0]?.nativeFlowMessage?.buttons?.[0]?.name;
        const flowName = hasCarousel ? (firstCardBtn || 'quick_reply') : 'mixed';
        return [
            {
                tag: 'biz',
                attrs: {},
                content: [
                    {
                        tag: 'interactive',
                        attrs: {
                            type: 'native_flow',
                            v: '1'
                        },
                        content: [
                            {
                                tag: 'native_flow',
                                attrs: {
                                    v: '9',
                                    name: flowName
                                }
                            }
                        ]
                    }
                ]
            }
        ];
    }

    if (inner?.buttonsMessage) {
        return [
            {
                tag: 'biz',
                attrs: {},
                content: [
                    {
                        tag: 'interactive',
                        attrs: {
                            type: 'native_flow',
                            v: '1'
                        },
                        content: [
                            {
                                tag: 'native_flow',
                                attrs: {
                                    v: '9',
                                    name: 'mixed'
                                }
                            }
                        ]
                    }
                ]
            }
        ];
    }

    if (inner?.buttonsMessage) {
        return [
            {
                tag: 'biz',
                attrs: {},
                content: [
                    {
                        tag: 'interactive',
                        attrs: { type: 'native_flow', v: '1' },
                        content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }]
                    }
                ]
            }
        ];
    }

    if (inner?.listMessage) {
        return [
            {
                tag: 'biz',
                attrs: {},
                content: [
                    {
                        tag: 'list',
                        attrs: { v: '2', type: 'product_list' }
                    }
                ]
            }
        ];
    }

    if (inner?.templateMessage) {
        return [
            {
                tag: 'biz',
                attrs: {},
                content: [
                    {
                        tag: 'hsm',
                        attrs: { tag: 'AUTHENTICATION', category: '' }
                    }
                ]
            }
        ];
    }

    return [];
};