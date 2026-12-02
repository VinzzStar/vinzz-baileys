/**
 * Smart Dependency Brain
 * Detects missing packages, attempts auto-installation when enabled, or provides graceful fallbacks.
 */
import { createRequire } from 'module';
import { execSync } from 'child_process';
import { logStatus } from './vinzzstar-ui.js';

const require = createRequire(import.meta.url);

const CORE_PACKAGES = [
    '@hapi/boom',
    'pino',
    'ws',
    'protobufjs',
    'libsignal',
    'lru-cache',
    'p-queue',
    'async-mutex',
    'music-metadata',
    '@cacheable/node-cache'
];

const OPTIONAL_PACKAGES = [
    'qrcode-terminal',
    'jimp',
    'sharp',
    'link-preview-js'
];

export const isPackageInstalled = (pkgName) => {
    try {
        require.resolve(pkgName);
        return true;
    }
    catch {
        return false;
    }
};

export const installPackage = (pkgName, { save = false, silent = false } = {}) => {
    const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const saveFlag = save ? '--save' : '--no-save';
    try {
        if (!silent) {
            logStatus('BRAIN', `Package "${pkgName}" tidak ditemukan. Menginstall otomatis...`, 'warn');
        }
        execSync(`${npmCmd} install ${pkgName} ${saveFlag} --no-audit --no-fund`, {
            stdio: silent ? 'ignore' : 'inherit'
        });
        if (!silent) {
            logStatus('BRAIN', `Package "${pkgName}" berhasil diinstall!`, 'ok');
        }
        return true;
    }
    catch (err) {
        if (!silent) {
            logStatus('BRAIN', `Gagal install "${pkgName}": ${err?.message || err}`, 'error');
        }
        return false;
    }
};

export const ensurePackage = async (pkgName, { autoInstall = true, save = false, silent = false } = {}) => {
    if (isPackageInstalled(pkgName)) {
        return true;
    }
    if (!autoInstall) {
        return false;
    }
    return installPackage(pkgName, { save, silent });
};

export const smartImport = async (pkgName, { autoInstall = true, fallback = null, silent = false } = {}) => {
    try {
        return await import(pkgName);
    }
    catch (err) {
        if (autoInstall) {
            const installed = installPackage(pkgName, { silent });
            if (installed) {
                try {
                    return await import(pkgName);
                }
                catch {
                    // fall through to fallback
                }
            }
        }
        if (!silent) {
            logStatus('BRAIN', `Menggunakan fallback untuk "${pkgName}" (${err?.code || 'missing'})`, 'warn');
        }
        return fallback;
    }
};

export const checkDependencies = ({ autoInstallCore = false, silent = false } = {}) => {
    const missingCore = CORE_PACKAGES.filter(pkg => !isPackageInstalled(pkg));
    const missingOptional = OPTIONAL_PACKAGES.filter(pkg => !isPackageInstalled(pkg));

    if (autoInstallCore && missingCore.length > 0) {
        for (const pkg of missingCore) {
            installPackage(pkg, { save: true, silent });
        }
    }

    const stillMissingCore = CORE_PACKAGES.filter(pkg => !isPackageInstalled(pkg));
    if (!silent && stillMissingCore.length > 0) {
        logStatus('BRAIN', `Core package kurang: ${stillMissingCore.join(', ')}`, 'error');
    }

    return {
        ok: stillMissingCore.length === 0,
        missingCore: stillMissingCore,
        missingOptional
    };
};
