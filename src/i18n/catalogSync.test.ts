import assert from 'assert';
import {readFileSync} from 'fs';
import {posExtra} from './posCatalog';
import {extraUi} from './extraUi';

for (const locale of Object.keys(posExtra)) {
    const pos = JSON.parse(readFileSync(new URL(`./catalog/pos/${locale}.json`, import.meta.url), 'utf8'));
    const extra = JSON.parse(readFileSync(new URL(`./catalog/extra/${locale}.json`, import.meta.url), 'utf8'));
    assert.deepStrictEqual(pos, (posExtra as Record<string, unknown>)[locale], locale + ' pos');
    assert.deepStrictEqual(extra, (extraUi as Record<string, unknown>)[locale], locale + ' extra');
}

console.log('catalog sync ok');
