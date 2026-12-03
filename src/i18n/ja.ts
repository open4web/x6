import {TranslationMessages} from 'react-admin';
import englishMessages from 'ra-language-english';
import pos from './catalog/pos/ja.json';
import extra from './catalog/extra/ja.json';
import {mergePos} from './mergePos';

const messages: TranslationMessages = {
    ...englishMessages,
    pos: {
        ...mergePos(pos, extra),
        search: '検索',
        configuration: '設定',
        language: '言語',
        theme: {name: 'テーマ', light: 'ライト', dark: 'ダーク'},
    },
};

export default messages;
