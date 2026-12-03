import {TranslationMessages} from 'react-admin';
import englishMessages from 'ra-language-english';
import pos from './catalog/pos/th.json';
import extra from './catalog/extra/th.json';
import {mergePos} from './mergePos';

const messages: TranslationMessages = {
    ...englishMessages,
    pos: {
        ...mergePos(pos, extra),
        search: 'ค้นหา',
        configuration: 'ตั้งค่า',
        language: 'ภาษา',
        theme: {name: 'ธีม', light: 'สว่าง', dark: 'มืด'},
    },
};

export default messages;
