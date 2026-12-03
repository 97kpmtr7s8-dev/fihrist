import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { installClientApiInterceptor } from './lib/clientApi.ts';

';

installClientApiInterceptor();

createRoot(document.getElementById('root')!).render(<App />);
