import {TranslationMessages} from 'react-admin';
import englishMessages from 'ra-language-english';
import pos from './catalog/pos/id.json';
import extra from './catalog/extra/id.json';
import {mergePos} from './mergePos';

const messages: TranslationMessages = {
    ...englishMessages,
    pos: {
        ...mergePos(pos, extra),
        search: 'Cari',
        configuration: 'Pengaturan',
        language: 'Bahasa',
        theme: {name: 'Tema', light: 'Terang', dark: 'Gelap'},
    },
};

export default messages;
