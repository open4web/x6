import 'proxy-polyfill';

import {createRoot} from 'react-dom/client';
import './index.css'

import App from './App';
import { installClientHeaders } from './utils/clientHeaders';

installClientHeaders();

const root = document.getElementById('root');
if (root) {
    createRoot(root).render(<App />);
}
