/* =========================================================
   Pane e Parola – componenti comuni
   - menu di navigazione (definito una sola volta qui)
   - footer
   - menu mobile
   ========================================================= */
(function () {
    'use strict';

    // Applica subito il tema salvato per evitare lampi di colore
    try {
        var saved = localStorage.getItem('theme');
        var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
        document.documentElement.setAttribute('data-theme', saved || (prefersDark ? 'dark' : 'light'));
    } catch (e) { /* storage non disponibile */ }

    // Menu principale: 4 voci con sottomenu (la voce Bibbia è costruita da bible-menu.js)
    var NAV_ITEMS = [
        { id: 'bible-menu-container' },
        { key: 'nav_liturgy', label: 'Liturgia', href: 'giorno.html', children: [
            { href: 'giorno.html', key: 'nav_today_long', label: 'Oggi nella liturgia' },
            { href: 'messa.html', key: 'nav_mass', label: 'La Messa ambrosiana' },
            { href: 'ore.html', key: 'footer_hours', label: 'Liturgia delle Ore' },
            { href: 'calendario.html', key: 'nav_calendar', label: 'Calendario liturgico' },
            { href: 'paramenti.html', key: 'nav_vestments_long', label: 'Paramenti e colori' }
        ] },
        { key: 'nav_prayers', label: 'Preghiere', href: 'preghiere.html', children: [
            { href: 'preghiere.html', key: 'nav_prayers_daily', label: 'Preghiere quotidiane' },
            { href: 'preghiere.html#rosario', key: 'rosary_title', label: 'Il Rosario' }
        ] },
        { key: 'nav_faith', label: 'Fede', href: 'chiesa.html', children: [
            { href: 'chiesa.html', key: 'nav_church_long', label: 'La Chiesa', match: ['dettaglio-chiesa.html'] },
            { href: 'catechismo.html', key: 'nav_catechism', label: 'Catechismo', match: ['lezione-catechismo.html'] },
            { href: 'santi.html', key: 'nav_saints', label: 'Santi' },
            { href: 'glossario.html', key: 'footer_glossary', label: 'Glossario' }
        ] }
    ];

    // Pulsante di ricerca nell'header (porta a cerca.html)
    function addSearchButton() {
        var controls = document.querySelector('body > header .header-controls');
        if (!controls || controls.querySelector('.search-btn')) return;
        var a = document.createElement('a');
        a.href = 'cerca.html';
        a.className = 'control-btn search-btn';
        a.setAttribute('aria-label', 'Cerca nel sito');
        a.setAttribute('title', 'Cerca');
        a.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M15.5 15.5 21 21" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
        if (currentPage() === 'cerca.html') a.setAttribute('aria-current', 'page');
        controls.insertBefore(a, controls.firstChild);
    }

    function currentPage() {
        var p = location.pathname.split('/').pop();
        return p === '' ? 'index.html' : p;
    }

    function isCurrent(item, page) {
        var base = item.href.split('#')[0];
        return !item.href.includes('#') && (page === base || (item.match && item.match.indexOf(page) !== -1));
    }

    function buildNav() {
        var nav = document.querySelector('body > header nav');
        if (!nav) return;
        var page = currentPage();
        var ul = document.createElement('ul');
        NAV_ITEMS.forEach(function (item) {
            var li = document.createElement('li');
            if (item.id) { li.id = item.id; ul.appendChild(li); return; }
            li.className = 'nav-dropdown nav-group';
            var active = item.children.some(function (c) { return isCurrent(c, page); });
            var btn = document.createElement('a');
            btn.href = item.href;
            btn.className = 'nav-dropdown-btn' + (active ? ' active' : '');
            btn.setAttribute('aria-haspopup', 'true');
            btn.setAttribute('aria-expanded', 'false');
            btn.innerHTML = '<span data-lang-key="' + item.key + '">' + item.label + '</span> <span class="caret" aria-hidden="true">▾</span>';
            li.appendChild(btn);
            var menu = document.createElement('div');
            menu.className = 'nav-dropdown-menu';
            item.children.forEach(function (c) {
                var a = document.createElement('a');
                a.href = c.href;
                a.setAttribute('data-lang-key', c.key);
                a.textContent = c.label;
                if (isCurrent(c, page)) { a.classList.add('active'); a.setAttribute('aria-current', 'page'); }
                menu.appendChild(a);
            });
            li.appendChild(menu);
            setupDropdown(li, btn);
            ul.appendChild(li);
        });
        nav.innerHTML = '';
        nav.setAttribute('aria-label', 'Navigazione principale');
        nav.id = 'main-nav';
        nav.appendChild(ul);
    }

    // Sottomenu: si apre al passaggio del mouse su desktop, al tocco su telefono (a fisarmonica)
    var hoverable = window.matchMedia('(hover: hover) and (min-width: 961px)');
    function setupDropdown(li, btn) {
        var timer = null;
        function setOpen(open) {
            if (open) document.querySelectorAll('.nav-group.open').forEach(function (o) { if (o !== li) { o.classList.remove('open'); o.firstChild.setAttribute('aria-expanded', 'false'); } });
            li.classList.toggle('open', open);
            btn.setAttribute('aria-expanded', String(open));
        }
        li.addEventListener('mouseenter', function () { if (hoverable.matches) { clearTimeout(timer); setOpen(true); } });
        li.addEventListener('mouseleave', function () { if (hoverable.matches) timer = setTimeout(function () { setOpen(false); }, 250); });
        btn.addEventListener('click', function (e) {
            if (hoverable.matches) return; // su desktop il clic apre la pagina principale della sezione
            e.preventDefault();
            setOpen(!li.classList.contains('open'));
        });
        btn.addEventListener('keydown', function (e) {
            if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); var f = li.querySelector('.nav-dropdown-menu a'); if (f) f.focus(); }
        });
        li.addEventListener('focusout', function () {
            setTimeout(function () { if (hoverable.matches && !li.contains(document.activeElement)) setOpen(false); }, 0);
        });
        document.addEventListener('click', function (e) { if (!li.contains(e.target) && hoverable.matches) setOpen(false); });
        document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && li.classList.contains('open')) { setOpen(false); btn.focus(); } });
    }

    // Motto del sito sotto il nome nell'header
    function addMotto() {
        var text = document.querySelector('body > header .logo-text');
        if (!text || text.parentNode.classList.contains('logo-words')) return;
        var wrap = document.createElement('span');
        wrap.className = 'logo-words';
        text.parentNode.insertBefore(wrap, text);
        wrap.appendChild(text);
        var motto = document.createElement('span');
        motto.className = 'logo-motto';
        motto.setAttribute('data-lang-key', 'site_motto');
        motto.textContent = 'in cammino nella fede';
        wrap.appendChild(motto);
    }

    function buildFooter() {
        var footer = document.querySelector('body > footer');
        if (!footer) return;
        var year = new Date().getFullYear();
        footer.innerHTML =
            '<div class="container">' +
            '<div class="footer-grid">' +
            '<div><h4 class="footer-brand">Pane e Parola</h4>' +
            '<p class="footer-motto" data-lang-key="site_motto">in cammino nella fede</p>' +
            '<p data-lang-key="footer_about">La fede cattolica spiegata in modo semplice: Bibbia, liturgia, Chiesa e catechismo.</p></div>' +
            '<div><h4 data-lang-key="footer_discover">Scopri</h4><ul>' +
            '<li><a href="bibbia.html" data-lang-key="nav_bible">Bibbia</a></li>' +
            '<li><a href="giorno.html" data-lang-key="nav_today">Oggi</a></li>' +
            '<li><a href="ore.html" data-lang-key="footer_hours">Liturgia delle Ore</a></li>' +
            '<li><a href="calendario.html" data-lang-key="nav_calendar">Calendario liturgico</a></li>' +
            '<li><a href="paramenti.html" data-lang-key="nav_vestments">Paramenti</a></li>' +
            '<li><a href="preghiere.html" data-lang-key="nav_prayers">Preghiere</a></li>' +
            '<li><a href="cerca.html" data-lang-key="search_eyebrow">Cerca</a></li></ul></div>' +
            '<div><h4 data-lang-key="footer_learn">Impara</h4><ul>' +
            '<li><a href="chiesa.html" data-lang-key="nav_church">Chiesa</a></li>' +
            '<li><a href="catechismo.html" data-lang-key="nav_catechism">Catechismo</a></li>' +
            '<li><a href="santi.html" data-lang-key="nav_saints">Santi</a></li>' +
            '<li><a href="glossario.html" data-lang-key="footer_glossary">Glossario</a></li></ul></div>' +
            '<div><h4 data-lang-key="footer_info">Info</h4><ul>' +
            '<li><a href="chi-siamo.html" data-lang-key="about_title">Chi siamo</a></li>' +
            '<li><a href="chi-siamo.html#contatti" data-lang-key="contact_title">Scrivici</a></li>' +
            '<li><a href="fonti.html" data-lang-key="sources_title">Fonti</a></li>' +
            '<li><a href="privacy.html" data-lang-key="privacy_title">Privacy</a></li>' +
            '<li><a href="uso-offline.html" data-lang-key="offline_title">Usa senza Internet</a></li></ul></div>' +
            '</div>' +
            '<div class="footer-bottom"><p data-lang-key="footer_text">&copy; ' + year + ' Ambrogio Corti – Pane e Parola</p></div>' +
            '</div>';
    }

    // Rito scelto (romano o ambrosiano): si cambia nelle pagine Oggi e Paramenti e resta salvato
    var RITE_LABELS = {
        roman: { it: 'Romano', en: 'Roman' },
        ambrosian: { it: 'Ambrosiano', en: 'Ambrosian' }
    };
    function getRite() {
        var q = new URLSearchParams(location.search).get('rito');
        if (q && RITE_LABELS[q]) return q;
        try { var s = localStorage.getItem('rite'); if (s && RITE_LABELS[s]) return s; } catch (e) { /* */ }
        return 'roman';
    }
    function setupMobileMenu() {
        var toggle = document.querySelector('.menu-toggle');
        if (!toggle) return;
        toggle.setAttribute('aria-expanded', 'false');
        toggle.setAttribute('aria-controls', 'main-nav');
        toggle.addEventListener('click', function () {
            var open = document.body.classList.toggle('menu-open');
            toggle.setAttribute('aria-expanded', String(open));
        });
        document.addEventListener('click', function (e) {
            if (e.target.closest && e.target.closest('nav a') && !e.target.closest('.nav-dropdown-btn') && document.body.classList.contains('menu-open')) {
                document.body.classList.remove('menu-open');
                toggle.setAttribute('aria-expanded', 'false');
            }
        });
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') {
                document.body.classList.remove('menu-open');
                toggle.setAttribute('aria-expanded', 'false');
            }
        });
    }

    function addSkipLink() {
        var main = document.querySelector('main');
        if (!main) return;
        if (!main.id) main.id = 'contenuto';
        var a = document.createElement('a');
        a.href = '#' + main.id;
        a.className = 'skip-link';
        a.textContent = 'Vai al contenuto';
        document.body.insertBefore(a, document.body.firstChild);
    }

    // Utilità condivise dai caricatori di pagina
    window.CC = window.CC || {};
    window.CC.lang = function () {
        try { return localStorage.getItem('language') || 'it'; } catch (e) { return 'it'; }
    };
    window.CC.t = function (obj, field) {
        // Restituisce obj[field_en] se la lingua è EN e il campo esiste, altrimenti obj[field]
        if (!obj) return '';
        if (window.CC.lang() === 'en' && obj[field + '_en']) return obj[field + '_en'];
        return obj[field] || '';
    };
    window.CC.param = function (name) {
        return new URLSearchParams(location.search).get(name);
    };
    window.CC.escape = function (s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    };
    window.CC.fetchJSON = function (path) {
        return fetch(path, { cache: 'no-cache' }).then(function (r) {
            if (!r.ok) throw new Error(r.status + ' ' + path);
            return r.json();
        }).catch(function (err) {
            if (!navigator.onLine) offlineMissing();
            throw err;
        });
    };

    window.CC.RITE_LABELS = RITE_LABELS;
    window.CC.rite = getRite;
    window.CC.riteLabel = function (k) { var l = RITE_LABELS[k || getRite()]; return window.CC.lang() === 'en' ? l.en : l.it; };
    window.CC.setRite = function (k) {
        if (!RITE_LABELS[k]) return;
        try { localStorage.setItem('rite', k); } catch (e) { /* */ }
        var url = new URL(location.href);
        if (url.searchParams.has('rito')) { url.searchParams.set('rito', k); history.replaceState(null, '', url); }
        document.documentElement.setAttribute('data-rite', k);
        var sel = document.getElementById('rite-select'); if (sel) sel.value = k;
        document.dispatchEvent(new CustomEvent('ritechange', { detail: { rite: k } }));
    };
    document.documentElement.setAttribute('data-rite', getRite());

    // Sito installabile come app e leggibile offline (sw.js)
    if ('serviceWorker' in navigator && location.protocol === 'https:') {
        window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
        // Ogni tanto il service worker prepara i prossimi giorni di liturgia (7, o 40 se è stato scaricato il pacchetto Liturgia)
        var askPrefetch = function (force) {
            if (!navigator.onLine) return;
            try {
                var last = +localStorage.getItem('cc-prefetch-at') || 0;
                if (!force && Date.now() - last < 3 * 3600 * 1000) return;
                localStorage.setItem('cc-prefetch-at', String(Date.now()));
            } catch (e) { /* */ }
            navigator.serviceWorker.ready.then(function (reg) {
                var packs = [];
                try { packs = JSON.parse(localStorage.getItem('cc-offline-packs') || '[]'); } catch (e) { /* */ }
                if (reg.active) reg.active.postMessage({ type: 'prefetch', days: packs.indexOf('liturgia') !== -1 ? 40 : 7, lang: window.CC.lang() });
            });
        };
        window.CC.prefetch = askPrefetch;
        window.addEventListener('load', function () { setTimeout(function () { askPrefetch(false); }, 2500); });
        window.addEventListener('online', function () { askPrefetch(false); });
    }

    // Avviso discreto quando manca la connessione
    var offlineBar = null, missingShown = false;
    function offlineText() {
        var en = window.CC.lang() === 'en';
        if (missingShown) return en
            ? 'You are offline and part of this page is not saved on this device yet. <a href="uso-offline.html">Download for offline use</a>'
            : 'Sei offline e una parte di questa pagina non è ancora salvata sul dispositivo. <a href="uso-offline.html">Scarica per l’uso offline</a>';
        return en
            ? 'You are offline: everything already saved is still available. <a href="uso-offline.html">What can I read?</a>'
            : 'Sei offline: tutto ciò che è già salvato resta disponibile. <a href="uso-offline.html">Cosa posso leggere?</a>';
    }
    function showOfflineBar(mode) {
        if (!document.body) return;
        if (!offlineBar) {
            offlineBar = document.createElement('div');
            offlineBar.className = 'net-status';
            offlineBar.setAttribute('role', 'status');
            document.body.appendChild(offlineBar);
        }
        clearTimeout(offlineBar._t);
        offlineBar.classList.toggle('is-online', mode === 'online');
        if (mode === 'online') {
            offlineBar.innerHTML = window.CC.lang() === 'en' ? 'Back online' : 'Di nuovo online';
            offlineBar._t = setTimeout(function () { offlineBar.hidden = true; }, 3000);
        } else {
            offlineBar.innerHTML = offlineText();
        }
        offlineBar.hidden = false;
        document.documentElement.classList.toggle('is-offline', mode !== 'online');
    }
    function offlineMissing() { missingShown = true; showOfflineBar('offline'); }
    window.addEventListener('offline', function () { showOfflineBar('offline'); });
    window.addEventListener('online', function () { missingShown = false; if (offlineBar && !offlineBar.hidden) showOfflineBar('online'); });
    document.addEventListener('languagechange', function () { if (offlineBar && !offlineBar.hidden && !offlineBar.classList.contains('is-online')) offlineBar.innerHTML = offlineText(); });
    if (!navigator.onLine) {
        if (document.body) showOfflineBar('offline');
        else document.addEventListener('DOMContentLoaded', function () { if (!navigator.onLine) showOfflineBar('offline'); });
    }

    buildNav();
    addSearchButton();
    addMotto();
    buildFooter();
    setupMobileMenu();
    addSkipLink();
})();
