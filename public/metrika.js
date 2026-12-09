(function () {
    const storageKey = 'tal-analytics-consent-v1';
    const maxAge = 180 * 24 * 60 * 60 * 1000;
    let started = false;

    function readChoice(verifyWrite = false) {
        try {
            const serialized = localStorage.getItem(storageKey);
            const stored = JSON.parse(serialized);
            if ((stored?.choice === 'accepted' || stored?.choice === 'rejected') &&
                Number.isFinite(stored.savedAt) && stored.savedAt <= Date.now() &&
                Date.now() - stored.savedAt < maxAge) {
                if (verifyWrite && stored.choice === 'accepted') {
                    // Toggle a probe flag: an unchanged write can succeed even on read-only storage.
                    localStorage.setItem(storageKey, JSON.stringify({ ...stored, writeCheck: !stored.writeCheck }));
                }
                return stored.choice;
            }
        } catch { /* Without browser storage, ask again on the next page. */ }
    }

    let choice = readChoice(true);

    function startMetrika() {
        if (started) return;
        started = true;
        (function(m,e,t,r,i,k,a){
            m[i]=m[i]||function(){(m[i].a=m[i].a||[]).push(arguments)};
            m[i].l=1*new Date();
            for (var j = 0; j < document.scripts.length; j++) {if (document.scripts[j].src === r) { return; }}
            k=e.createElement(t),a=e.getElementsByTagName(t)[0],k.async=1,k.src=r,a.parentNode.insertBefore(k,a)
        })(window, document,'script','https://mc.yandex.ru/metrika/tag.js?id=114962712', 'ym');

        ym(114962712, 'init', {ssr:true, webvisor:true, clickmap:true, ecommerce:"dataLayer", referrer: document.referrer, url: location.href, accurateTrackBounce:true, trackLinks:true});
    }

    if (choice === 'accepted') startMetrika();

    function stopAndReload() {
        try {
            if (started) ym(114962712, 'destruct');
        } catch { /* Reload must still stop the counter if its shutdown fails. */ }
        location.reload();
    }

    // Reload also stops a loaded counter after consent changes in another tab or history entry.
    function refreshChoice() {
        if (readChoice() !== choice) stopAndReload();
    }
    window.addEventListener('storage', (event) => {
        if (event.key === storageKey || event.key === null) refreshChoice();
    });
    window.addEventListener('pageshow', (event) => {
        if (event.persisted) refreshChoice();
    });

    document.addEventListener('DOMContentLoaded', () => {
        const banner = document.querySelector('[data-cookie-banner]');
        const settings = document.querySelector('[data-cookie-settings]');
        const preferences = document.querySelector('[data-cookie-preferences]');
        const analytics = preferences.querySelector('[data-cookie-analytics]');
        const save = preferences.querySelector('[data-cookie-save]');

        settings.hidden = false;
        banner.hidden = Boolean(choice);
        // Keep footer links and keyboard focus clear of the fixed banner at every text size.
        new ResizeObserver(() => {
            document.documentElement.style.setProperty('--cookie-consent-space', `${banner.hidden ? 0 : banner.offsetHeight + 32}px`);
        }).observe(banner);

        settings.addEventListener('click', () => {
            analytics.checked = choice === 'accepted';
            preferences.showModal();
            settings.setAttribute('aria-expanded', 'true');
        });
        preferences.addEventListener('close', () => {
            settings.setAttribute('aria-expanded', 'false');
            settings.focus({ preventScroll: true });
        });
        preferences.addEventListener('click', (event) => {
            const bounds = preferences.getBoundingClientRect();
            if (event.target === preferences && (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom)) preferences.close();
        });

        function saveChoice(nextChoice) {
            choice = nextChoice;
            try {
                localStorage.setItem(storageKey, JSON.stringify({ choice, savedAt: Date.now() }));
            } catch {
                // Clear an older acceptance if storage cannot save the new choice.
                try { localStorage.removeItem(storageKey); } catch { /* Storage is unavailable. */ }
            }
            if (choice === 'rejected' && started) {
                stopAndReload();
                return;
            }
            if (choice === 'accepted') startMetrika();
            banner.hidden = true;
            if (preferences.open) preferences.close();
            else document.querySelector('main').focus({ preventScroll: true });
        }

        document.querySelectorAll('[data-cookie-accept]').forEach((button) => {
            button.addEventListener('click', () => saveChoice('accepted'));
        });
        save.addEventListener('click', () => saveChoice(analytics.checked ? 'accepted' : 'rejected'));
    });
})();
