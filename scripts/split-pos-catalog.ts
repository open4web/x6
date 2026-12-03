import {mkdirSync, writeFileSync} from 'fs';
import {dirname, resolve} from 'path';
import {posExtra} from '../src/i18n/posCatalog';
import {extraUi} from '../src/i18n/extraUi';

const root = resolve(process.cwd());

function writeJson(kind: 'pos' | 'extra', locale: string, data: unknown) {
    const file = resolve(root, 'src/i18n/catalog', kind, `${locale}.json`);
    mkdirSync(dirname(file), {recursive: true});
    writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
}

Object.entries(posExtra).forEach(([locale, data]) => writeJson('pos', locale, data));
Object.entries(extraUi).forEach(([locale, data]) => writeJson('extra', locale, data));

const posKeys = Object.keys(posExtra).sort().join(',');
const extraKeys = Object.keys(extraUi).sort().join(',');
if (posKeys !== extraKeys) {
    throw new Error(`locale mismatch pos=${posKeys} extra=${extraKeys}`);
}
console.log(`split pos catalogs: ${posKeys}`);
