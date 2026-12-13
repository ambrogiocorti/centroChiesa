/* Centro Chiesa – service worker: sito installabile e leggibile offline.
   - Pagine e risorse del sito: subito dalla cache, aggiornate in background.
   - Dati (assets/data/…): prima dalla rete, dalla cache se si è offline.
   Cambiare VERSION a ogni modifica importante di HTML/CSS/JS. */
var VERSION = 'cc-v3';
var SHELL = [
    './', 'index.html', 'bibbia.html', 'capitolo.html', 'introduzione.html', 'giorno.html', 'calendario.html', 'ore.html',
    'paramenti.html', 'preghiere.html', 'chiesa.html', 'dettaglio-chiesa.html', 'glossario.html', 'santi.html', 'catechismo.html',
    'lezione-catechismo.html', 'cerca.html', 'chi-siamo.html', 'fonti.html', 'privacy.html',
    'assets/css/style.css', 'assets/fonts/fonts.css', 'assets/fonts/inter-latin-wght-normal.woff2', 'assets/fonts/lora-latin-wght-normal.woff2',
    'assets/img/logo.svg', 'assets/img/favicon.svg',
    'assets/js/main.js', 'assets/js/bible-menu.js', 'assets/js/lang.js', 'assets/js/lang-pages-en.js', 'assets/js/theme.js',
    'assets/js/liturgy.js', 'assets/js/liturgy-en.js', 'assets/js/scripture.js',
    'assets/data/libri.json', 'assets/data/preghiere.json', 'assets/data/glossario.json'
];

self.addEventListener('install', function (e) {
    e.waitUntil(caches.open(VERSION).then(function (c) {
        // Una pagina che manca (es. non ancora pubblicata) non deve bloccare l'installazione
        return Promise.all(SHELL.map(function (u) { return c.add(u).catch(function () {}); }));
    }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
    e.waitUntil(caches.keys().then(function (keys) {
        return Promise.all(keys.filter(function (k) { return k !== VERSION && k.indexOf('cc-') === 0; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
    var req = e.request;
    if (req.method !== 'GET') return;
    var url = new URL(req.url);
    if (url.origin !== location.origin || url.pathname.indexOf('/admin') === 0) return;
    if (url.pathname.indexOf('/assets/data/') !== -1) {
        // Rete prima (testi del giorno sempre aggiornati), cache come riserva
        e.respondWith(fetch(req).then(function (res) {
            if (res.ok) { var copy = res.clone(); caches.open(VERSION).then(function (c) { c.put(url.pathname, copy); }); }
            return res;
        }).catch(function () { return caches.match(url.pathname); }));
        return;
    }
    // Cache prima, aggiornamento in background
    var key = req.mode === 'navigate' ? url.pathname : req;
    e.respondWith(caches.match(key, { ignoreSearch: req.mode === 'navigate' }).then(function (hit) {
        var net = fetch(req).then(function (res) {
            if (res.ok) { var copy = res.clone(); caches.open(VERSION).then(function (c) { c.put(key, copy); }); }
            return res;
        }).catch(function () { return hit || caches.match('index.html'); });
        return hit || net;
    }));
});
