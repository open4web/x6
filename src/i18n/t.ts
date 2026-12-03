import zhPos from './catalog/pos/zh.json';
import zhExtra from './catalog/extra/zh.json';
import enPos from './catalog/pos/en.json';
import enExtra from './catalog/extra/en.json';
import {mergePos, PosDict} from './mergePos';

const catalogs: Record<string, PosDict> = {
    zh: mergePos(zhPos, zhExtra),
    en: mergePos(enPos, enExtra),
};

type JsonModule = {default: PosDict};

function pair(pos: Promise<JsonModule>, extra: Promise<JsonModule>): Promise<PosDict> {
    return Promise.all([pos, extra]).then(([left, right]) => mergePos(left.default, right.default));
}

const loaders: Record<string, () => Promise<PosDict>> = {
    'zh-TW': () => pair(import('./catalog/pos/zh-TW.json'), import('./catalog/extra/zh-TW.json')),
    fr: () => pair(import('./catalog/pos/fr.json'), import('./catalog/extra/fr.json')),
    ja: () => pair(import('./catalog/pos/ja.json'), import('./catalog/extra/ja.json')),
    ko: () => pair(import('./catalog/pos/ko.json'), import('./catalog/extra/ko.json')),
    th: () => pair(import('./catalog/pos/th.json'), import('./catalog/extra/th.json')),
    vi: () => pair(import('./catalog/pos/vi.json'), import('./catalog/extra/vi.json')),
    id: () => pair(import('./catalog/pos/id.json'), import('./catalog/extra/id.json')),
    es: () => pair(import('./catalog/pos/es.json'), import('./catalog/extra/es.json')),
};

const pending = new Map<string, Promise<void>>();

export function hasPosCatalog(locale: string): boolean {
    return !!catalogs[locale];
}

export function ensurePosCatalog(locale: string): Promise<void> {
    if (catalogs[locale] || !loaders[locale]) {
        return Promise.resolve();
    }
    let job = pending.get(locale);
    if (!job) {
        job = loaders[locale]().then(data => {
            catalogs[locale] = data;
        }).finally(() => {
            pending.delete(locale);
        });
        pending.set(locale, job);
    }
    return job;
}

function readLocale(): string {
    const keys = ['RaStore.locale', 'locale'];
    for (const key of keys) {
        const raw = localStorage.getItem(key);
        if (!raw) {
            continue;
        }
        try {
            const parsed = JSON.parse(raw);
            if (typeof parsed === 'string' && parsed) {
                return parsed;
            }
        } catch {
            if (raw) {
                return raw;
            }
        }
    }
    return 'zh';
}

function lookup(source: PosDict | undefined, path: string): string | undefined {
    if (!source) {
        return undefined;
    }
    return path.split('.').reduce((acc: any, key) => (acc == null ? acc : acc[key]), source);
}

function interpolate(text: string, vars?: Record<string, string | number>) {
    if (!vars) {
        return text;
    }
    return Object.entries(vars).reduce((acc, [key, value]) => acc.replace(new RegExp(`%\\{${key}\\}`, 'g'), String(value)), text);
}

export function tPos(key: string, vars?: Record<string, string | number>): string {
    const locale = readLocale();
    const path = key.startsWith('pos.') ? key.slice(4) : key;
    const text =
        lookup(catalogs[locale], path) ||
        lookup(catalogs.en, path) ||
        lookup(catalogs.zh, path) ||
        key;
    return interpolate(String(text), vars);
}
