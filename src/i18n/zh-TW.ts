import {TranslationMessages} from 'react-admin';
import chineseMessages from './chinese';
import pos from './catalog/pos/zh-TW.json';
import extra from './catalog/extra/zh-TW.json';
import {mergePos} from './mergePos';

const messages: TranslationMessages = {
    ...chineseMessages,
    pos: {
        ...mergePos(pos, extra),
        search: '搜尋',
        configuration: '設定',
        language: '語言',
        theme: {name: '主題', light: '亮', dark: '暗'},
    },
};

export default messages;
