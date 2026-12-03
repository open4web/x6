import {TranslationMessages} from 'react-admin';
import englishMessages from 'ra-language-english';
import pos from './catalog/pos/vi.json';
import extra from './catalog/extra/vi.json';
import {mergePos} from './mergePos';

const messages: TranslationMessages = {
    ...englishMessages,
    pos: {
        ...mergePos(pos, extra),
        search: 'Tìm kiếm',
        configuration: 'Cấu hình',
        language: 'Ngôn ngữ',
        theme: {name: 'Giao diện', light: 'Sáng', dark: 'Tối'},
    },
};

export default messages;
