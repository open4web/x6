import {TranslationMessages} from 'react-admin';
import englishMessages from 'ra-language-english';
import pos from './catalog/pos/es.json';
import extra from './catalog/extra/es.json';
import {mergePos} from './mergePos';

const messages: TranslationMessages = {
    ...englishMessages,
    pos: {
        ...mergePos(pos, extra),
        search: 'Buscar',
        configuration: 'Configuración',
        language: 'Idioma',
        theme: {name: 'Tema', light: 'Claro', dark: 'Oscuro'},
    },
};

export default messages;
