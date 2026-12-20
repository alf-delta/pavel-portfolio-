import '../style.css'; // Auto-inject styles via Vite

import { SmoothScroll } from './js/modules/SmoothScroll';
import { Configurator } from './js/modules/Configurator';
import { IdentityDecoder } from './js/modules/IdentityDecoder';
import { CaseStudyNav } from './js/modules/CaseStudyNav';
import { CaseFilter } from './js/modules/CaseFilter';
import { LanguageSwitch } from './js/modules/LanguageSwitch';
import { ScrollUI } from './js/modules/ScrollUI';
// Mobile Viewport Fix (Removed in favor of CSS svh)
// const setVh = () => { ... }

document.addEventListener("DOMContentLoaded", () => {
    // 1. System Core
    const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (motion) new SmoothScroll();
    if (motion && matchMedia('(min-width: 961px)').matches) {
        import('./js/modules/Background').then(({ Background }) => new Background());
    }
    new ScrollUI();

    // 2. Feature Modules
    new Configurator();
    new IdentityDecoder();
    new CaseStudyNav();
    new CaseFilter();
    new LanguageSwitch();
});
