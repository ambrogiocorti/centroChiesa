/* Pane e Parola – service worker: il sito funziona anche senza Internet.
   Tre "cassetti" (cache):
   - VERSION   pagine, stile, script e icone: si rinnova a ogni nuova versione del sito.
   - cc-data   testi (assets/data/…): resta tra una versione e l'altra, così la Bibbia
               scaricata per l'uso offline non va persa a ogni aggiornamento.
   - cc-img    foto di Wikimedia Commons già viste (santi, paramenti), al massimo IMG_MAX.
   Strategie:
   - pagine e risorse: subito dalla cache, aggiornate in background;
   - Bibbia (IT/EN): subito dalla cache, aggiornata in background;
   - altri dati: prima la rete (al massimo NET_WAIT ms), poi la copia salvata;
   - una pagina mai vista e senza rete: offline.html.
   La pagina chiede (messaggio "prefetch") di preparare i prossimi giorni di liturgia.
   Cambiare VERSION a ogni modifica importante di HTML/CSS/JS. */
var VERSION = 'cc-v15';
var DATA = 'cc-data';
var IMG = 'cc-img';
var IMG_MAX = 60;
var NET_WAIT = 3500;

var SHELL = [
    './', 'index.html', 'bibbia.html', 'capitolo.html', 'introduzione.html', 'giorno.html', 'calendario.html', 'ore.html', 'messa.html',
    'paramenti.html', 'preghiere.html', 'chiesa.html', 'dettaglio-chiesa.html', 'glossario.html', 'santi.html', 'catechismo.html',
    'lezione-catechismo.html', 'cerca.html', 'chi-siamo.html', 'fonti.html', 'privacy.html', 'uso-offline.html', 'offline.html',
    'manifest.webmanifest',
    'assets/css/style.css', 'assets/fonts/fonts.css',
    'assets/fonts/inter-latin-ext-wght-normal.woff2', 'assets/fonts/inter-latin-wght-normal.woff2', 'assets/fonts/lora-latin-ext-wght-italic.woff2', 'assets/fonts/lora-latin-ext-wght-normal.woff2', 'assets/fonts/lora-latin-wght-italic.woff2', 'assets/fonts/lora-latin-wght-normal.woff2',
    'assets/img/logo.svg', 'assets/img/favicon.svg', 'assets/img/icon-192.png', 'assets/img/icon-512.png',
    'assets/js/main.js', 'assets/js/bible-menu.js', 'assets/js/lang.js', 'assets/js/lang-pages-en.js', 'assets/js/theme.js',
    'assets/js/liturgy.js', 'assets/js/liturgy-en.js', 'assets/js/scripture.js', 'assets/js/home.js', 'assets/js/resume.js',
    'assets/js/bible-index.js', 'assets/js/chapter-loader.js', 'assets/js/introduzione.js', 'assets/js/giorno.js', 'assets/js/calendario.js',
    'assets/js/ore.js', 'assets/js/messa.js', 'assets/js/paramenti.js', 'assets/js/preghiere.js', 'assets/js/church-detail-loader.js', 'assets/js/glossario.js',
    'assets/js/santi.js', 'assets/js/catechismo-loader.js', 'assets/js/cerca.js', 'assets/js/uso-offline.js'
];
// Dati piccoli, sempre disponibili offline (circa 1 MB in tutto)
var DATA_SMALL = [
    'libri.json', 'preghiere.json', 'glossario.json', 'versetti.json', 'santi.json', 'paramenti.json', 'chiesa.json',
    'catechismo.json', 'introduzioni.json', 'introduzioni-en.json', 'offline.json', 'messale/ordinario.json', 'messale/guida.json', 'messale/proprio/indice.json',
    'messale-romano/ordinario.json', 'messale-romano/guida.json', 'messale-romano/proprio/indice.json',
    'bibbia/indice.json', 'bibbia/info.json', 'bible-en/indice.json', 'bible-en/info.json'
].map(function (f) { return 'assets/data/' + f; });
// Cartelle con un file per giorno (e il loro indice.json)
var DAY_DIRS = ['assets/data/liturgia/', 'assets/data/liturgia/ambrosiano/', 'assets/data/ore/romano/', 'assets/data/ore/ambrosiano/'];
var KEEP_PAST_DAYS = 14;

function abs(u) { return new URL(u, self.registration.scope).href; }
function keyOf(url) { return url.origin + url.pathname; }
function fresh(u) { return new Request(abs(u), { cache: 'no-cache' }); }
function isoDay(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

self.addEventListener('install', function (e) {
    e.waitUntil(Promise.all([
        caches.open(VERSION).then(function (c) {
            // Una pagina che manca (es. non ancora pubblicata) non deve bloccare l'installazione
            return Promise.all(SHELL.map(function (u) {
                var r = new Request(abs(u), { cache: 'reload' });
                return fetch(r).then(function (res) { if (res.ok) return c.put(abs(u).split('?')[0], res); }).catch(function () {});
            }));
        }),
        caches.open(DATA).then(function (c) {
            return Promise.all(DATA_SMALL.map(function (u) { return store(c, u).catch(function () {}); }));
        })
    ]).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
    e.waitUntil(caches.keys().then(function (keys) {
        var old = keys.filter(function (k) { return k.indexOf('cc-') === 0 && [VERSION, DATA, IMG].indexOf(k) === -1; });
        // Le versioni precedenti tenevano i testi insieme alle pagine: si spostano in cc-data
        return caches.open(DATA).then(function (data) {
            return Promise.all(old.map(function (k) {
                return caches.open(k).then(function (c) {
                    return c.keys().then(function (reqs) {
                        return Promise.all(reqs.filter(function (r) { return r.url.indexOf('/assets/data/') !== -1; }).map(function (r) {
                            return data.match(r).then(function (have) {
                                if (have) return;
                                return c.match(r).then(function (res) { if (res) return data.put(r, res); });
                            });
                        }));
                    });
                }).then(function () { return caches.delete(k); });
            }));
        });
    }).then(function () { return self.clients.claim(); }));
});

/* Scarica un file nel cassetto dei dati e restituisce la risposta */
function store(cache, u) {
    return fetch(fresh(u)).then(function (res) {
        if (!res.ok) throw new Error(res.status + ' ' + u);
        return cache.put(abs(u), res.clone()).then(function () { return res; });
    });
}

function fromNetwork(req, cacheName, key) {
    return fetch(req).then(function (res) {
        if (res.ok) { var copy = res.clone(); caches.open(cacheName).then(function (c) { c.put(key, copy); }); }
        return res;
    });
}

/* Prima dalla cache, intanto aggiorna (pagine, risorse, Bibbia) */
function cacheFirst(e, req, cacheName, key, fallback) {
    return caches.open(cacheName).then(function (c) {
        return c.match(key).then(function (hit) {
            var net = fromNetwork(req, cacheName, key);
            if (hit) { e.waitUntil(net.catch(function () {})); return hit; }
            return net.catch(function () { return fallback ? fallback() : Response.error(); });
        });
    });
}

/* Prima la rete (testi del giorno sempre aggiornati); se tarda o manca, la copia salvata */
function networkFirst(e, req, key) {
    return caches.open(DATA).then(function (c) {
        return c.match(key).then(function (hit) {
            var net = fromNetwork(req, DATA, key);
            if (!hit) return net.catch(function () { return Response.error(); });
            e.waitUntil(net.catch(function () {}));
            var wait = new Promise(function (resolve) { setTimeout(function () { resolve(hit); }, NET_WAIT); });
            return Promise.race([net.then(function (res) { return res.ok ? res : hit; }, function () { return hit; }), wait]);
        });
    });
}

/* Foto di Wikimedia Commons: una volta viste restano disponibili (fino a IMG_MAX) */
function commonsImage(e, req) {
    return caches.open(IMG).then(function (c) {
        return c.match(req).then(function (hit) {
            if (hit) return hit;
            return fetch(req).then(function (res) {
                if (res.ok || res.type === 'opaque') {
                    var copy = res.clone();
                    e.waitUntil(c.put(req, copy).then(function () {
                        return c.keys().then(function (k) { return Promise.all(k.slice(0, Math.max(0, k.length - IMG_MAX)).map(function (r) { return c.delete(r); })); });
                    }).catch(function () {}));
                }
                return res;
            });
        });
    });
}

self.addEventListener('fetch', function (e) {
    var req = e.request;
    if (req.method !== 'GET') return;
    var url = new URL(req.url);
    if (url.origin !== location.origin) {
        if (req.destination === 'image' && /(^|\.)wikimedia\.org$/.test(url.hostname)) e.respondWith(commonsImage(e, req));
        return;
    }
    if (url.pathname.indexOf('/admin') === 0 || url.pathname.indexOf('/.well-known/') === 0) return;
    // La pagina "Usa offline" scarica da sé e salva nel cassetto dei dati
    if (req.headers.get('x-cc-offline')) return;
    var key = keyOf(url);
    if (url.pathname.indexOf('/assets/data/') !== -1) {
        if (/\/assets\/data\/(bibbia|bible-en)\//.test(url.pathname)) e.respondWith(cacheFirst(e, req, DATA, key));
        else e.respondWith(networkFirst(e, req, key));
        return;
    }
    if (req.mode === 'navigate') {
        if (/\/$/.test(url.pathname)) key = url.origin + url.pathname;
        e.respondWith(caches.match(key).then(function (hit) {
            return hit ? cacheFirst(e, req, VERSION, key) : fromNetwork(req, VERSION, key).catch(function () {
                return caches.match(abs('offline.html')).then(function (off) { return off || Response.error(); });
            });
        }));
        return;
    }
    e.respondWith(cacheFirst(e, req, VERSION, key));
});

/* ---------- Preparazione dei prossimi giorni (chiesta dalle pagine) ---------- */
function readJSON(cache, u) {
    return store(cache, u).then(function (r) { return r.json(); }).catch(function () {
        return cache.match(abs(u)).then(function (r) { return r ? r.json() : null; });
    });
}

function missing(cache, list) {
    return Promise.all(list.map(function (u) { return cache.match(abs(u)).then(function (h) { return h ? null : u; }); }))
        .then(function (r) { return r.filter(Boolean); });
}

function getAll(cache, list) {
    // A gruppi di 4, per non intasare la connessione
    var i = 0;
    function next() {
        if (i >= list.length) return Promise.resolve();
        var part = list.slice(i, i += 4);
        return Promise.all(part.map(function (u) { return store(cache, u).catch(function () {}); })).then(next);
    }
    return next();
}

// Stesso calcolo di home.js: il versetto del giorno
function verseIndex(date, n) {
    var start = Date.UTC(date.getFullYear(), 0, 0);
    var day = Math.floor((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - start) / 86400000);
    return (day + date.getFullYear() * 7) % n;
}

function prefetch(opts) {
    var days = Math.min(Math.max(opts.days || 7, 1), 60);
    var bibleDir = opts.lang === 'en' ? 'assets/data/bible-en/' : 'assets/data/bibbia/';
    var now = new Date();
    var from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    var oldest = isoDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - KEEP_PAST_DAYS));
    var wanted = [], verseDays = [];
    for (var i = 0; i <= days + 1; i++) {
        var d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i);
        wanted.push(isoDay(d));
        if (i >= 1 && i <= 8) verseDays.push(d);
    }
    return caches.open(DATA).then(function (c) {
        // 1) dati piccoli (con no-cache il server risponde "non cambiato" se sono uguali)
        return getAll(c, DATA_SMALL).then(function () {
            // 2) giorni di liturgia e di Liturgia delle Ore, nei due riti
            return Promise.all(DAY_DIRS.map(function (dir) {
                return readJSON(c, dir + 'indice.json').then(function (idx) {
                    if (!Array.isArray(idx)) return;
                    var list = wanted.filter(function (d) { return idx.indexOf(d) !== -1; }).map(function (d) { return dir + d + '.json'; });
                    return missing(c, list).then(function (m) { return getAll(c, m); });
                });
            }));
        }).then(function () {
            // I commenti (circa 3,5 MB) servono in ogni capitolo: si scaricano una volta sola, poi si aggiornano visitando.
            // C'è un file per libro; in inglese, finché non ci sono tutti i 73 libri, serve anche l'italiano.
            function books(dir) {
                return readJSON(c, dir + 'indice.json').then(function (idx) {
                    return Array.isArray(idx) ? idx.map(function (b) { return dir + b + '.json'; }) : [];
                });
            }
            if (opts.lang !== 'en') return books('assets/data/commenti/');
            return books('assets/data/commenti-en/').then(function (en) {
                return en.length >= 73 ? en : books('assets/data/commenti/').then(function (it) { return en.concat(it); });
            });
        }).then(function (list) {
            return missing(c, list).then(function (m) { return getAll(c, m); });
        }).then(function () {
            // 3) i capitoli dei versetti del giorno della prossima settimana
            return c.match(abs('assets/data/versetti.json')).then(function (r) { return r ? r.json() : null; }).then(function (v) {
                if (!v || !v.versetti) return;
                var list = verseDays.map(function (d) { var x = v.versetti[verseIndex(d, v.versetti.length)]; return bibleDir + x.libro + '-' + x.cap + '.json'; });
                return missing(c, list).then(function (m) { return getAll(c, m); });
            });
        }).then(function () {
            // 4) i giorni passati da più di due settimane non servono più
            return c.keys().then(function (reqs) {
                return Promise.all(reqs.filter(function (r) {
                    if (/\/assets\/data\/commenti\.json$/.test(r.url)) return true;  // vecchio file unico dei commenti
                    var m = /\/assets\/data\/(?:liturgia|ore)\/.*?(\d{4}-\d{2}-\d{2})\.json$/.exec(r.url);
                    return m && m[1] < oldest;
                }).map(function (r) { return c.delete(r); }));
            });
        });
    });
}

self.addEventListener('message', function (e) {
    var m = e.data || {};
    if (m.type === 'prefetch') e.waitUntil(prefetch(m).catch(function () {}));
});
