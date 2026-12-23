/**
 * Interactive, Button, Carousel & Combined Context Builder
 * Supports:
 * - Modern NativeFlow interactive buttons (quick_reply, single_select, cta_url, cta_copy, cta_call, cta_catalog, cta_reminder, send_location, open_webview, galaxy_message, mpm, etc.)
 * - Auto-detection of button types from shorthand objects (e.g. { id, text }, { text, sections }, { text, url }, etc.)
 * - Combined Photo/Video/Document/Location header + ExternalAdReply Thumbnail + Multi-type Buttons in 1 message
 * - Carousel / horizontal scroll messages (cards / carousel)
 * - Legacy ButtonsMessage (opt-in via legacyButtons: true), ListMessage, and TemplateMessage
 * - Small Caps / Gray text styling & Compact bottom_sheet mode
 */
import fs from 'fs';
import { WAProto } from '../Types/index.js';
import { applyTextStyle, toSmallCaps } from './text-format.js';
import { buildExternalAdReply, generateCardPng } from './thumbnail-utils.js';

const ensureJpegThumbnail = async (buf) => {
    if (!Buffer.isBuffer(buf) || buf.length < 3) return undefined;
    const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    if (isJpeg && buf.length <= 65536) return buf;
    try {
        const { default: sharp } = await import('sharp');
        return await sharp(buf).resize(300, 300, { fit: 'cover' }).jpeg({ quality: 80 }).toBuffer();
    }
    catch {
        return isJpeg ? buf : undefined;
    }
};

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

const normalizeSections = (sections = []) =>
    sections.map(sec => ({
        title: sec.title || '',
        highlight_label: sec.highlight_label || '',
        rows: (sec.rows || []).map(r => ({
            header: r.header || '',
            title: r.title || '',
            description: r.description || '',
            id: r.id || r.rowId || r.title || ''
        }))
    }));

const inferButtonType = (btn) => {
    const explicit = btn.type || btn.name;
    if (typeof explicit === 'string' && explicit.trim()) {
        return explicit.trim().toLowerCase();
    }
    if (Array.isArray(btn.sections)) return 'single_select';
    if (btn.url) return 'cta_url';
    if (btn.copyCode || btn.copy_code || btn.code) return 'cta_copy';
    if (btn.phoneNumber || btn.phone_number || btn.number) return 'cta_call';
    if (btn.flowId || btn.flow_id || btn.flowAction || btn.flow_action) return 'galaxy_message';
    if (btn.webviewUrl || btn.webview_url) return 'open_webview';
    if (btn.businessOwnerJid || btn.business_phone_number) return 'cta_catalog';
    return 'quick_reply';
};

export const normalizeNativeButton = (btn, styleOpts = {}) => {
    if (!btn || typeof btn !== 'object') return null;

    // Direct NativeFlow format
    if (btn.name && typeof btn.buttonParamsJson === 'string') {
        return { name: btn.name, buttonParamsJson: btn.buttonParamsJson };
    }
    if (btn.name && (btn.params || btn.buttonParamsJson)) {
        const rawParams = btn.buttonParamsJson || btn.params;
        return {
            name: btn.name,
            buttonParamsJson: typeof rawParams === 'string' ? rawParams : JSON.stringify(rawParams)
        };
    }

    // Legacy-style nativeFlowInfo wrapper
    if (btn.nativeFlowInfo?.name) {
        const rawParams = btn.nativeFlowInfo.paramsJson ?? btn.nativeFlowInfo.buttonParamsJson ?? {};
        return {
            name: btn.nativeFlowInfo.name,
            buttonParamsJson: typeof rawParams === 'string' ? rawParams : JSON.stringify(rawParams)
        };
    }

    const type = inferButtonType(btn);
    const rawDisplayText = btn.text || btn.displayText || btn.buttonText?.displayText || btn.title || 'Button';
    const displayText = (styleOpts.smallCaps || styleOpts.grayText)
        ? toSmallCaps(rawDisplayText)
        : rawDisplayText;
    const id = btn.id || btn.buttonId || rawDisplayText;

    switch (type) {
        case 'reply':
        case 'quick_reply':
            return {
                name: 'quick_reply',
                buttonParamsJson: JSON.stringify({
                    display_text: displayText,
                    id
                })
            };

        case 'select':
        case 'list':
        case 'single_select':
            return {
                name: 'single_select',
                buttonParamsJson: JSON.stringify({
                    title: displayText,
                    sections: normalizeSections(btn.sections)
                })
            };

        case 'url':
        case 'cta_url':
            return {
                name: 'cta_url',
                buttonParamsJson: JSON.stringify({
                    display_text: displayText,
                    url: btn.url,
                    merchant_url: btn.merchant_url || btn.merchantUrl || btn.url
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

        case 'catalog':
        case 'cta_catalog':
            return {
                name: 'cta_catalog',
                buttonParamsJson: JSON.stringify({
                    business_phone_number: btn.businessOwnerJid || btn.business_phone_number || btn.phoneNumber || ''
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

        case 'cancel_reminder':
        case 'cta_cancel_reminder':
            return {
                name: 'cta_cancel_reminder',
                buttonParamsJson: JSON.stringify({
                    display_text: displayText,
                    id: btn.id || 'cancel_reminder_btn'
                })
            };

        case 'location':
        case 'send_location':
            return {
                name: 'send_location',
                buttonParamsJson: JSON.stringify({})
            };

        case 'address':
        case 'address_message':
            return {
                name: 'address_message',
                buttonParamsJson: JSON.stringify({
                    display_text: displayText,
                    id: btn.id || 'address_btn',
                    ...(btn.params || {})
                })
            };

        case 'webview':
        case 'open_webview':
            return {
                name: 'open_webview',
                buttonParamsJson: JSON.stringify({
                    title: displayText,
                    link: btn.link || {
                        in_app_webview: btn.inAppWebview ?? true,
                        url: btn.webviewUrl || btn.webview_url || btn.url
                    }
                })
            };

        case 'flow':
        case 'galaxy_message':
            return {
                name: 'galaxy_message',
                buttonParamsJson: JSON.stringify({
                    flow_message_version: btn.flowMessageVersion || btn.flow_message_version || '3',
                    flow_token: btn.flowToken || btn.flow_token || 'unused',
                    flow_id: btn.flowId || btn.flow_id || '',
                    flow_cta: displayText,
                    flow_action: btn.flowAction || btn.flow_action || 'navigate',
                    ...(btn.flowActionPayload || btn.flow_action_payload
                        ? { flow_action_payload: btn.flowActionPayload || btn.flow_action_payload }
                        : {})
                })
            };

        case 'mpm':
            return {
                name: 'mpm',
                buttonParamsJson: JSON.stringify({
                    thumbnail_product_id: btn.thumbnailProductId || btn.thumbnail_product_id || '',
                    business_owner_jid: btn.businessOwnerJid || btn.business_owner_jid || '',
                    product_header_image: btn.productHeaderImage || btn.product_header_image,
                    sections: btn.sections || []
                })
            };

        default:
            return {
                name: type,
                buttonParamsJson: typeof btn.params === 'string'
                    ? btn.params
                    : JSON.stringify(btn.params || { display_text: displayText, id })
            };
    }
};

const buildInteractiveHeader = async (message, options, prepareMediaFn, styleOpts) => {
    let header = (message.title || message.subtitle)
        ? {
            title: applyTextStyle(message.title || '', styleOpts),
            subtitle: applyTextStyle(message.subtitle || '', styleOpts),
            hasMediaAttachment: false
        }
        : undefined;

    const imageInput = normalizeMediaInput(message.image);
    const videoInput = normalizeMediaInput(message.video);
    const docInput = normalizeMediaInput(message.document);

    if (imageInput && prepareMediaFn) {
        const media = await prepareMediaFn({ image: imageInput }, options);
        header = { ...(header || {}), hasMediaAttachment: true, imageMessage: media.imageMessage };
    }
    else if (videoInput && prepareMediaFn) {
        const media = await prepareMediaFn({ video: videoInput }, options);
        header = { ...(header || {}), hasMediaAttachment: true, videoMessage: media.videoMessage };
    }
    else if (docInput && prepareMediaFn) {
        const media = await prepareMediaFn({
            document: docInput,
            mimetype: message.mimetype || 'application/pdf',
            fileName: message.fileName || 'file.pdf'
        }, options);
        header = { ...(header || {}), hasMediaAttachment: true, documentMessage: media.documentMessage };
    }

    if (message.locationHeader) {
        const lh = message.locationHeader;
        const rawThumb = normalizeMediaInput(lh.thumbnail || message.thumbnail);
        const jpegThumb = await ensureJpegThumbnail(rawThumb);
        header = {
            ...(header || {}),
            hasMediaAttachment: true,
            locationMessage: {
                degreesLatitude: lh.degreesLatitude ?? 0,
                degreesLongitude: lh.degreesLongitude ?? 0,
                name: lh.title || lh.name || '',
                address: lh.subtitle || lh.address || '',
                jpegThumbnail: jpegThumb
            }
        };
    }

    return header;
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
                .map(b => normalizeNativeButton(b, styleOpts))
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

        const outerBodyText = [
            message.title ? `*${toSmallCaps(message.title)}*` : '',
            applyTextStyle(message.text || message.body || '', styleOpts)
        ].filter(Boolean).join('\n');

        return {
            viewOnceMessage: {
                message: {
                    messageContextInfo: {
                        deviceListMetadata: {},
                        deviceListMetadataVersion: 2
                    },
                    interactiveMessage: WAProto.Message.InteractiveMessage.create({
                        body: { text: outerBodyText },
                        footer: { text: toSmallCaps(message.footer || '') },
                        carouselMessage: WAProto.Message.InteractiveMessage.CarouselMessage.create({
                            cards,
                            messageVersion: 1,
                            carouselCardType: 1
                        }),
                        contextInfo
                    })
                }
            }
        };
    }

    // 2. Modern NativeFlow / Interactive Buttons (default for `buttons`, `interactiveButtons`, `nativeButtons`)
    const useLegacyButtons = Boolean(message.legacyButtons || message.useLegacyButtons);
    const nativeBtns = message.interactiveButtons || message.nativeButtons;
    const rawButtons = Array.isArray(nativeBtns)
        ? nativeBtns
        : (!useLegacyButtons && Array.isArray(message.buttons) ? message.buttons : null);

    if (Array.isArray(rawButtons)) {
        const buttons = rawButtons.map(b => normalizeNativeButton(b, styleOpts)).filter(Boolean);
        const header = await buildInteractiveHeader(message, options, prepareMediaFn, styleOpts);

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

    // 4. Legacy ButtonsMessage (opt-in via legacyButtons: true)
    if (useLegacyButtons && Array.isArray(message.buttons)) {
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
                return {
                    type: 2,
                    nativeFlowInfo: {
                        name: 'single_select',
                        paramsJson: JSON.stringify({
                            title: b.text || b.displayText || 'Menu',
                            sections: normalizeSections(b.sections)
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
            const rawThumb = normalizeMediaInput(lh.thumbnail || message.thumbnail);
            const jpegThumb = await ensureJpegThumbnail(rawThumb);
            btnMsg.locationMessage = {
                degreesLatitude: lh.degreesLatitude ?? 0,
                degreesLongitude: lh.degreesLongitude ?? 0,
                name: lh.title || lh.name || '',
                address: lh.subtitle || lh.address || '',
                jpegThumbnail: jpegThumb
            };
        }

        const imageInput = normalizeMediaInput(message.image);
        const videoInput = normalizeMediaInput(message.video);
        const docInput = normalizeMediaInput(message.document);

        if (imageInput && prepareMediaFn) {
            const media = await prepareMediaFn({ image: imageInput }, options);
            btnMsg.imageMessage = media.imageMessage;
            btnMsg.headerType = 4;
        }
        else if (videoInput && prepareMediaFn) {
            const media = await prepareMediaFn({ video: videoInput }, options);
            btnMsg.videoMessage = media.videoMessage;
            btnMsg.headerType = 5;
        }
        else if (docInput && prepareMediaFn) {
            const media = await prepareMediaFn({
                document: docInput,
                mimetype: message.mimetype || 'application/pdf',
                fileName: message.fileName || 'file.pdf'
            }, options);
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
        const cardBtns = (inner.interactiveMessage.carouselMessage?.cards || [])
            .flatMap(c => c?.nativeFlowMessage?.buttons || []);
        const nativeBtns = hasCarousel
            ? cardBtns
            : (inner.interactiveMessage.nativeFlowMessage?.buttons || []);
        const uniqueNames = [...new Set(nativeBtns.map(b => b?.name).filter(Boolean))];
        const specializedFlow = uniqueNames.length === 1 && ['galaxy_message', 'mpm'].includes(uniqueNames[0])
            ? uniqueNames[0]
            : 'mixed';
        const flowName = hasCarousel ? 'mixed' : specializedFlow;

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

/**
 * Builder ButtonV2 untuk menyusun pesan tombol interaktif + thumbnail/media dalam 1 pesan.
 * Mendukung quick_reply (addButton), single_select (addSelectButton/addRawButton),
 * cta_url, cta_copy, cta_call, locationHeader thumbnail, dan media header.
 */
export class ButtonV2 {
    constructor(sock) {
        this.sock = sock;
        this._title = '';
        this._subtitle = '';
        this._body = '';
        this._footer = '';
        this._thumbnail = null;
        this._image = null;
        this._video = null;
        this._contextInfo = {};
        this._buttons = [];
        this._externalAdReply = null;
    }

    setTitle(title) {
        this._title = title || '';
        return this;
    }

    setSubtitle(subtitle) {
        this._subtitle = subtitle || '';
        return this;
    }

    setBody(body) {
        this._body = body || '';
        return this;
    }

    setFooter(footer) {
        this._footer = footer || '';
        return this;
    }

    setThumbnail(thumb) {
        this._thumbnail = thumb;
        return this;
    }

    setRawThumbnail(thumb) {
        this._thumbnail = thumb;
        return this;
    }

    setImage(image) {
        this._image = image;
        return this;
    }

    setVideo(video) {
        this._video = video;
        return this;
    }

    setExternalAdReply(adReply) {
        this._externalAdReply = adReply;
        return this;
    }

    setContextInfo(ctx = {}) {
        this._contextInfo = { ...this._contextInfo, ...ctx };
        return this;
    }

    addButton(displayText, id) {
        this._buttons.push({
            buttonId: id || displayText,
            buttonText: { displayText: displayText || 'Button' },
            type: 1
        });
        return this;
    }

    addUrlButton(displayText, url, merchantUrl) {
        return this.addRawButton({
            buttonText: { displayText },
            buttonId: url,
            type: 1,
            nativeFlowInfo: {
                name: 'cta_url',
                paramsJson: JSON.stringify({
                    display_text: displayText,
                    url,
                    merchant_url: merchantUrl || url
                })
            }
        });
    }

    addCopyButton(displayText, copyCode, id = 'copy_btn') {
        return this.addRawButton({
            buttonText: { displayText },
            buttonId: id,
            type: 1,
            nativeFlowInfo: {
                name: 'cta_copy',
                paramsJson: JSON.stringify({
                    display_text: displayText,
                    id,
                    copy_code: copyCode
                })
            }
        });
    }

    addCallButton(displayText, phoneNumber) {
        return this.addRawButton({
            buttonText: { displayText },
            buttonId: phoneNumber,
            type: 1,
            nativeFlowInfo: {
                name: 'cta_call',
                paramsJson: JSON.stringify({
                    display_text: displayText,
                    phone_number: phoneNumber
                })
            }
        });
    }

    addSelectButton(displayText, sections = [], listTitle) {
        return this.addRawButton({
            buttonText: { displayText },
            buttonId: displayText,
            type: 1,
            nativeFlowInfo: {
                name: 'single_select',
                paramsJson: JSON.stringify({
                    title: listTitle || displayText,
                    sections: normalizeSections(sections)
                })
            }
        });
    }

    addRawButton(btn) {
        if (!btn || typeof btn !== 'object') return this;
        if (btn.name && (btn.buttonParamsJson || btn.paramsJson || btn.params)) {
            const rawParams = btn.buttonParamsJson ?? btn.paramsJson ?? btn.params;
            this._buttons.push({
                buttonId: btn.buttonId || btn.id || btn.name,
                buttonText: { displayText: btn.displayText || btn.text || btn.title || btn.name },
                type: btn.type || 1,
                nativeFlowInfo: {
                    name: btn.name,
                    paramsJson: typeof rawParams === 'string' ? rawParams : JSON.stringify(rawParams)
                }
            });
            return this;
        }
        this._buttons.push(btn);
        return this;
    }

    buildPayload() {
        const hasLocationHeader = Boolean(
            (this._title || this._subtitle || this._thumbnail) && !this._image && !this._video
        );
        const ctaFlowNames = new Set([
            'cta_copy',
            'cta_url',
            'cta_call',
            'cta_catalog',
            'cta_reminder',
            'cta_cancel_reminder',
            'send_location',
            'address_message',
            'open_webview',
            'galaxy_message',
            'mpm'
        ]);
        const needsModernInteractive = this._buttons.some((b) =>
            ctaFlowNames.has(b?.nativeFlowInfo?.name || b?.name)
        );

        const payload = needsModernInteractive
            ? {
                title: this._title || '',
                subtitle: this._subtitle || '',
                text: this._body || '',
                footer: this._footer || '',
                interactiveButtons: this._buttons,
                contextInfo: { ...this._contextInfo }
            }
            : {
                legacyButtons: true,
                text: this._body || '',
                footer: this._footer || '',
                buttons: this._buttons,
                contextInfo: { ...this._contextInfo }
            };

        if (this._image) payload.image = this._image;
        if (this._video) payload.video = this._video;
        if (this._externalAdReply) payload.externalAdReply = this._externalAdReply;

        if (hasLocationHeader) {
            payload.locationHeader = {
                title: this._title,
                subtitle: this._subtitle,
                thumbnail: this._thumbnail
            };
        }
        else if (this._thumbnail) {
            payload.thumbnail = this._thumbnail;
        }

        return payload;
    }

    async send(jid, options = {}) {
        if (!this.sock?.sendMessage) {
            throw new Error('ButtonV2 requires a valid Baileys socket instance');
        }
        return this.sock.sendMessage(jid, this.buildPayload(), options);
    }
}
