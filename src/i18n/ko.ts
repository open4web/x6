import {TranslationMessages} from 'react-admin';
import englishMessages from 'ra-language-english';
import pos from './catalog/pos/ko.json';
import extra from './catalog/extra/ko.json';
import {mergePos} from './mergePos';

const messages: TranslationMessages = {
    ...englishMessages,
    pos: {
        ...mergePos(pos, extra),
        search: '검색',
        configuration: '설정',
        language: '언어',
        theme: {name: '테마', light: '밝게', dark: '어둡게'},
    },
};

export default messages;
