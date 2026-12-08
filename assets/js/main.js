/* =========================================================
   Centro Chiesa – componenti comuni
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

    var NAV_ITEMS = [
        { href: 'index.html', key: 'nav_home', label: 'Home' },
        { id: 'bible-menu-container' },
        { href: 'giorno.html', key: 'nav_today', label: 'Oggi' },
        { href: 'paramenti.html', key: 'nav_vestments', label: 'Paramenti' },
        { href: 'chiesa.html', key: 'nav_church', label: 'Chiesa', match: ['dettaglio-chiesa.html'] },
        { href: 'catechismo.html', key: 'nav_catechism', label: 'Catechismo', match: ['lezione-catechismo.html'] }
    ];

    function currentPage() {
        var p = location.pathname.split('/').pop();
        return p === '' ? 'index.html' : p;
    }

    function buildNav() {
        var nav = document.querySelector('body > header nav');
        if (!nav) return;
        var page = currentPage();
        var ul = document.createElement('ul');
        NAV_ITEMS.forEach(function (item) {
            var li = document.createElement('li');
            if (item.id) {
                li.id = item.id;
            } else {
                var a = document.createElement('a');
                a.href = item.href;
                a.setAttribute('data-lang-key', item.key);
                a.textContent = item.label;
                if (page === item.href || (item.match && item.match.indexOf(page) !== -1)) {
                    a.classList.add('active');
                    a.setAttribute('aria-current', 'page');
                }
                li.appendChild(a);
            }
            ul.appendChild(li);
        });
        nav.innerHTML = '';
        nav.setAttribute('aria-label', 'Navigazione principale');
        nav.id = 'main-nav';
        nav.appendChild(ul);
    }

    function buildFooter() {
        var footer = document.querySelector('body > footer');
        if (!footer) return;
        var year = new Date().getFullYear();
        footer.innerHTML =
            '<div class="container">' +
            '<div class="footer-grid">' +
            '<div><h4 style="font-family:var(--font-heading);font-size:1.1rem;text-transform:none;letter-spacing:0;color:var(--text-color)">Centro Chiesa</h4>' +
            '<p data-lang-key="footer_about">La fede cattolica spiegata in modo semplice: Bibbia, liturgia, Chiesa e catechismo.</p></div>' +
            '<div><h4 data-lang-key="footer_discover">Scopri</h4><ul>' +
            '<li><a href="bibbia.html" data-lang-key="nav_bible">Bibbia</a></li>' +
            '<li><a href="giorno.html" data-lang-key="nav_today">Oggi</a></li>' +
            '<li><a href="paramenti.html" data-lang-key="nav_vestments">Paramenti</a></li></ul></div>' +
            '<div><h4 data-lang-key="footer_learn">Impara</h4><ul>' +
            '<li><a href="chiesa.html" data-lang-key="nav_church">Chiesa</a></li>' +
            '<li><a href="catechismo.html" data-lang-key="nav_catechism">Catechismo</a></li>' +
            '<li><a href="chiesa.html#glossario" data-lang-key="footer_glossary">Glossario</a></li></ul></div>' +
            '<div><h4 data-lang-key="footer_info">Info</h4><ul>' +
            '<li><a href="index.html#contatti" data-lang-key="contact_title">Scrivici</a></li></ul></div>' +
            '</div>' +
            '<div class="footer-bottom"><p data-lang-key="footer_text">&copy; ' + year + ' Ambrogio Corti – Centro Chiesa</p></div>' +
            '</div>';
    }

    // Rito scelto (romano, ambrosiano, bizantino): vale per tutto il sito
    var RITE_LABELS = {
        roman: { it: 'Romano', en: 'Roman' },
        ambrosian: { it: 'Ambrosiano', en: 'Ambrosian' },
        byzantine: { it: 'Bizantino', en: 'Byzantine' }
    };
    function getRite() {
        var q = new URLSearchParams(location.search).get('rito');
        if (q && RITE_LABELS[q]) return q;
        try { var s = localStorage.getItem('rite'); if (s && RITE_LABELS[s]) return s; } catch (e) { /* */ }
        return 'roman';
    }
    function buildRiteSelect() {
        var controls = document.querySelector('.header-controls');
        if (!controls || document.getElementById('rite-select')) return;
        var sel = document.createElement('select');
        sel.id = 'rite-select';
        sel.className = 'control-btn rite-select';
        sel.setAttribute('aria-label', 'Rito');
        sel.title = 'Rito liturgico';
        function fill() {
            var en = window.CC.lang() === 'en', cur = getRite();
            sel.innerHTML = Object.keys(RITE_LABELS).map(function (k) {
                return '<option value="' + k + '"' + (k === cur ? ' selected' : '') + '>' + (en ? 'Rite: ' : 'Rito: ') + RITE_LABELS[k][en ? 'en' : 'it'] + '</option>';
            }).join('');
        }
        fill();
        sel.addEventListener('change', function () { window.CC.setRite(sel.value); });
        document.addEventListener('languagechange', fill);
        // Su schermi stretti il selettore va nel menu, per non allargare l'intestazione
        var mq = window.matchMedia('(max-width: 600px)');
        function place() {
            var ul = document.querySelector('#main-nav ul');
            if (mq.matches && ul) {
                var li = document.getElementById('rite-select-item') || document.createElement('li');
                li.id = 'rite-select-item';
                li.appendChild(sel);
                ul.insertBefore(li, ul.firstChild);
            } else {
                controls.insertBefore(sel, controls.firstChild);
                var old = document.getElementById('rite-select-item'); if (old) old.remove();
            }
        }
        place();
        if (mq.addEventListener) mq.addEventListener('change', place);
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
            if (e.target.closest && e.target.closest('nav a') && document.body.classList.contains('menu-open')) {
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

    buildNav();
    buildRiteSelect();
    buildFooter();
    setupMobileMenu();
    addSkipLink();
})();
