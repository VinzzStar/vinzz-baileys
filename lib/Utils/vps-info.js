/**
 * VPS IP & System Info Reader
 * Reads local network interface IPs, public IPv4/IPv6, ISP/Geo info, and server specs.
 */
import os from 'os';

export const getLocalIps = () => {
    const interfaces = os.networkInterfaces();
    const ips = [];
    for (const [name, addrs] of Object.entries(interfaces)) {
        if (!Array.isArray(addrs)) continue;
        for (const addr of addrs) {
            if (!addr.internal) {
                ips.push({
                    interface: name,
                    family: addr.family,
                    address: addr.address
                });
            }
        }
    }
    return ips;
};

export const getPublicIp = async ({ timeoutMs = 3000 } = {}) => {
    const endpoints = [
        'https://api.ipify.org?format=json',
        'https://ifconfig.me/ip',
        'https://icanhazip.com'
    ];

    for (const url of endpoints) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
            const res = await fetch(url, { signal: controller.signal });
            if (!res.ok) continue;
            const text = (await res.text()).trim();
            if (url.includes('format=json')) {
                const parsed = JSON.parse(text);
                if (parsed?.ip) return parsed.ip;
            }
            else if (text) {
                return text;
            }
        }
        catch {
            // try next endpoint
        }
        finally {
            clearTimeout(timer);
        }
    }
    return null;
};

export const getIpGeoInfo = async ({ timeoutMs = 3000 } = {}) => {
    const endpoints = [
        'https://ipwho.is/',
        'http://ip-api.com/json/'
    ];

    for (const url of endpoints) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
            const res = await fetch(url, { signal: controller.signal });
            if (!res.ok) continue;
            const data = await res.json();
            if (url.includes('ipwho.is') && data?.success !== false) {
                return {
                    ip: data.ip || null,
                    isp: data.connection?.isp || null,
                    org: data.connection?.org || null,
                    asn: data.connection?.asn ? `AS${data.connection.asn}` : null,
                    country: data.country || null,
                    region: data.region || null,
                    city: data.city || null,
                    timezone: data.timezone?.id || null
                };
            }
            if (url.includes('ip-api.com') && data?.status === 'success') {
                return {
                    ip: data.query || null,
                    isp: data.isp || null,
                    org: data.org || null,
                    asn: data.as || null,
                    country: data.country || null,
                    region: data.regionName || null,
                    city: data.city || null,
                    timezone: data.timezone || null
                };
            }
        }
        catch {
            // try next endpoint
        }
        finally {
            clearTimeout(timer);
        }
    }
    return null;
};

const formatUptime = (seconds) => {
    const d = Math.floor(seconds / 86400);
    const h = Math.floor((seconds % 86400) / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    const parts = [];
    if (d > 0) parts.push(`${d}d`);
    if (h > 0) parts.push(`${h}h`);
    if (m > 0) parts.push(`${m}m`);
    parts.push(`${s}s`);
    return parts.join(' ');
};

export const getVpsIp = async (options = {}) => {
    const publicIp = await getPublicIp(options);
    if (publicIp) return publicIp;
    const local = getLocalIps();
    const ipv4 = local.find(item => item.family === 'IPv4');
    return ipv4?.address || local[0]?.address || '127.0.0.1';
};

export const getVpsInfo = async (options = {}) => {
    const [geo, fallbackIp, localIps] = await Promise.all([
        getIpGeoInfo(options),
        getPublicIp(options),
        Promise.resolve(getLocalIps())
    ]);
    const cpus = os.cpus() || [];
    const totalMemMB = Math.round(os.totalmem() / 1024 / 1024);
    const freeMemMB = Math.round(os.freemem() / 1024 / 1024);
    const uptimeSeconds = Math.floor(os.uptime());

    return {
        publicIp: geo?.ip || fallbackIp || null,
        isp: geo?.isp || null,
        org: geo?.org || null,
        asn: geo?.asn || null,
        country: geo?.country || null,
        region: geo?.region || null,
        city: geo?.city || null,
        timezone: geo?.timezone || null,
        primaryLocalIp: localIps.find(i => i.family === 'IPv4')?.address || '127.0.0.1',
        localIps,
        hostname: os.hostname(),
        platform: os.platform(),
        osRelease: os.release(),
        arch: os.arch(),
        nodeVersion: process.version,
        cpuModel: cpus[0]?.model?.trim() || 'Unknown',
        cpuCores: cpus.length,
        totalMemMB,
        freeMemMB,
        usedMemMB: totalMemMB - freeMemMB,
        uptimeSeconds,
        uptimeFormatted: formatUptime(uptimeSeconds)
    };
};
