// Keep destination links crawlable even when scripts are disabled.
export class LanguageSwitch {
    constructor() {
        const link = document.querySelector('.lang-switch a[hreflang]');
        if (!link) return;
        const update = () => {
            link.search = location.search;
            link.hash = location.hash;
        };
        update();
        window.addEventListener('hashchange', update);
    }
}
