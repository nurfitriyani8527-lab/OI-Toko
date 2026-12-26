import './bootstrap';
import '../css/app.css';
import { createRoot } from 'react-dom/client';
import { createInertiaApp } from '@inertiajs/react';
import OiPageLoader from './Components/OiPageLoader';

const pages = import.meta.glob('./Pages/**/*.jsx');

createInertiaApp({
    title: (title) => {
        if (!title) return 'Oi Toko — Asisten AI WhatsApp Multi-Cabang';
        return /oi\s*(ai|toko)/i.test(title) ? title : `${title} — Oi AI`;
    },
    resolve: async (name) => {
        const loader = pages[`./Pages/${name}.jsx`];
        if (!loader) {
            throw new Error(`Halaman Inertia tidak ditemukan: ${name}`);
        }
        const mod = await loader();
        return mod.default ?? mod;
    },
    setup({ el, App, props }) {
        createRoot(el).render(
            <>
                <App {...props} />
                <OiPageLoader />
            </>
        );
    },
    progress: {
        color: '#D98A1C',
        showSpinner: false,
    },
});
