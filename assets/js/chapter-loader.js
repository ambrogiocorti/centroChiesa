/* Pane e Parola – pagina capitolo (capitolo.html?libro=lc&cap=15) */
(function () {
    'use strict';
    var CC = window.CC;
    var titleEl = document.getElementById('chapter-title');
    var textEl = document.getElementById('chapter-text');
    var commEl = document.getElementById('commentary-text');
    var bookId = CC.param('libro');
    var cap = parseInt(CC.param('cap'), 10) || 1;
    var data = null;

    function findBook(libri, id) {
        var found = null;
        libri.gruppi.forEach(function (g) {
            g.libri.forEach(function (b, i) {
                if (b.id === id) found = { book: b, group: g };
            });
        });
        return found;
    }

    function allBooks(libri) {
        var list = [];
        libri.gruppi.forEach(function (g) { list = list.concat(g.libri); });
        return list;
    }

    // Versetti evidenziati: capitolo.html?libro=gen&cap=3&hl=9-15,20 (link dalle letture del giorno)
    function highlight() {
        var hl = CC.param('hl'), first = null;
        if (hl) hl.split(',').forEach(function (part) {
            var r = part.split('-'), a = parseInt(r[0], 10), z = parseInt(r[1] || r[0], 10);
            for (var n = a; n <= z; n++) {
                var el = document.getElementById('v' + n);
                if (el) { el.classList.add('verse-hl'); if (!first) first = el; }
            }
        });
        var target = location.hash ? document.getElementById(location.hash.slice(1)) : first;
        if (target) setTimeout(function () { target.scrollIntoView({ block: 'center' }); }, 50);
    }

    function chapterUrl(id, c) { return 'capitolo.html?libro=' + encodeURIComponent(id) + '&cap=' + c; }

    function render() {
        var en = CC.lang() === 'en';
        if (!data || !data.found) {
            titleEl.textContent = en ? 'Chapter not found' : 'Capitolo non trovato';
            textEl.innerHTML = '<p>' + (en ? 'Choose a book from the ' : 'Scegli un libro dall\'') +
                '<a href="bibbia.html">' + (en ? 'index of the Bible' : 'indice della Bibbia') + '</a>.</p>';
            document.getElementById('commentary-section').hidden = true;
            return;
        }
        var b = data.found.book;
        var name = CC.t(b, 'nome');
        var label = name + ' ' + cap;
        titleEl.textContent = label;
        document.title = label + ' – Pane e Parola';

        var bc = document.getElementById('chapter-breadcrumb');
        var bcHtml = '<a href="bibbia.html">' + (en ? 'Bible' : 'Bibbia') + '</a> › ' +
            '<a href="introduzione.html?id=' + encodeURIComponent(data.found.group.id) + '">' + CC.escape(CC.t(data.found.group, 'nome')) + '</a> › ' +
            '<a href="introduzione.html?id=' + encodeURIComponent(b.id) + '">' + CC.escape(name) + '</a>';
        var html = '';
        if (bc) bc.innerHTML = bcHtml; else html = '<p class="breadcrumb">' + bcHtml + '</p>';
        // Ultimo capitolo letto, per "Riprendi da dove eri" in Home e nella pagina Bibbia
        try { localStorage.setItem('lastRead', JSON.stringify({ libro: b.id, cap: cap, t: Date.now() })); } catch (e) { /* */ }

        // Navigazione tra capitoli
        var books = allBooks(data.libri);
        var idx = books.indexOf(b);
        var prev = cap > 1 ? chapterUrl(b.id, cap - 1) : (idx > 0 ? chapterUrl(books[idx - 1].id, books[idx - 1].capitoli) : null);
        var next = cap < b.capitoli ? chapterUrl(b.id, cap + 1) : (idx < books.length - 1 ? chapterUrl(books[idx + 1].id, 1) : null);
        var navHtml = '<nav class="chapter-nav" aria-label="' + (en ? 'Chapters' : 'Capitoli') + '">' +
            (prev ? '<a class="btn btn-secondary" href="' + prev + '">← ' + (en ? 'Previous' : 'Precedente') + '</a>' : '<span></span>') +
            '<a class="btn btn-secondary" href="bibbia.html#libro-' + b.id + '">' + (en ? 'All chapters' : 'Tutti i capitoli') + '</a>' +
            (next ? '<a class="btn btn-secondary" href="' + next + '">' + (en ? 'Next' : 'Successivo') + ' →</a>' : '<span></span>') +
            '</nav>';
        html += navHtml.replace('class="chapter-nav"', 'class="chapter-nav chapter-nav-top"');

        var c = data.commento;
        if (c) {
            html += '<p><span class="tag">' + CC.escape(CC.t(c, 'tema')) + '</span></p>';
            html += '<h2>' + (en ? 'What this chapter is about' : 'Di cosa parla') + '</h2><p>' + CC.escape(CC.t(c, 'sintesi')) + '</p>';
        }
        if (data.testo && data.testo.versetti) {
            // versetti: [{ "n": "1", "t": "testo", "titolo": "eventuale titoletto" }] oppure semplici stringhe
            html += '<div class="bible-text">' + data.testo.versetti.map(function (v, i) {
                if (typeof v === 'string') v = { n: String(i + 1), t: v };
                if (v.omesso) return '<span class="verse verse-omitted" id="v' + CC.escape(v.n) + '" title="' + (en ? 'Verse absent from the oldest manuscripts' : 'Versetto assente nei manoscritti più antichi') + '">[' + CC.escape(v.n) + ']</span> ';
                return (v.titolo ? '<h3 class="pericope">' + CC.escape(v.titolo) + '</h3>' : '') +
                    '<span class="verse" id="v' + CC.escape(v.n) + '"><sup class="verse-num">' + CC.escape(v.n) + '</sup>' + CC.escape(v.t) + '</span> ';
            }).join('') + '</div>';
            var fonte = data.testo.fonte || (data.info && data.info.copyright);
            if (fonte) html += '<p class="sources bible-copyright">' + CC.escape(fonte) + '</p>';
        }
        // Testo ufficiale CEI 2008 sul sito della CEI (diritti riservati: si rimanda alla fonte)
        var ceiUrl = 'https://www.bibbiaedu.it/CEI2008/' + data.found.group.testamento + '/' + b.cei + '/' + cap + '/';
        if (data.testo) html += '<p class="sources"><a href="' + ceiUrl + '" target="_blank" rel="noopener">' + (en ? 'Compare on BibbiaEDU ↗' : 'Confronta su BibbiaEDU ↗') + '</a></p>';
        else html += '<div class="read-cei"><a class="btn btn-primary" href="' + ceiUrl + '" target="_blank" rel="noopener">' +
            (en ? 'Read ' : 'Leggi ') + CC.escape(label) + (en ? ' on BibbiaEDU' : ' su BibbiaEDU') + ' ↗</a>' +
            '<p>' + (en ? 'Official text of the Italian Bishops\' Conference (CEI 2008), on bibbiaedu.it.' : 'Testo ufficiale della Conferenza Episcopale Italiana (CEI 2008), su bibbiaedu.it.') + '</p></div>';

        html += navHtml;
        textEl.innerHTML = html;
        highlight();

        renderCommentary(c);
    }

    // Commento in tre versioni: bambini (commento_bambini), giovani (commento) e adulti (commento_adulti),
    // ciascuna con le sue domande. Si mostrano solo le versioni presenti; la scelta resta in localStorage.
    var AGES = [
        { id: 'bambini', suf: '_bambini', it: 'Bambini', en: 'Children', h: ['Il commento per i bambini', 'Commentary for children'] },
        { id: 'giovani', suf: '', it: 'Giovani', en: 'Young people', h: ['Il commento per i giovani', 'Commentary for young people'] },
        { id: 'adulti', suf: '_adulti', it: 'Adulti', en: 'Adults', h: ['Il commento per gli adulti', 'Commentary for adults'] }
    ];
    function renderCommentary(c) {
        var en = CC.lang() === 'en';
        var titleEl = document.querySelector('#commentary-section h2');
        var avail = c ? AGES.filter(function (a) { var v = c['commento' + a.suf]; return v && v.length; }) : [];
        if (!avail.length) {
            if (titleEl) titleEl.textContent = en ? 'Commentary' : 'Il commento';
            commEl.innerHTML = '<p>' + (en ? 'Commentary not yet available for this chapter.' : 'Il commento per questo capitolo non è ancora disponibile.') + '</p>';
            return;
        }
        var saved = null;
        try { saved = localStorage.getItem('commentAge'); } catch (e) { /* niente */ }
        var cur = avail.filter(function (a) { return a.id === saved; })[0] || avail.filter(function (a) { return a.id === 'giovani'; })[0] || avail[0];
        function body(a) {
            var paras = c['commento' + a.suf + '_en'], dom = c['domande' + a.suf + '_en'], note = '';
            if (!en || !paras || !paras.length) {
                if (en) note = '<p class="sources">This commentary is available in Italian only for now.</p>';
                paras = c['commento' + a.suf]; dom = c['domande' + a.suf];
            }
            var out = note + paras.map(function (p) { return '<p>' + CC.escape(p) + '</p>'; }).join('');
            if (dom && dom.length) {
                out += '<div class="questions-box"><h3>' + (en ? 'Questions for reflection' : 'Domande per riflettere') + '</h3><ol>' +
                    dom.map(function (q) { return '<li>' + CC.escape(q) + '</li>'; }).join('') + '</ol></div>';
            }
            return out;
        }
        function show(a) {
            cur = a;
            if (titleEl) titleEl.textContent = a.h[en ? 1 : 0];
            commEl.innerHTML = (avail.length > 1 ? '<div class="hours-tabs age-tabs" role="tablist" aria-label="' + (en ? 'Choose the age group' : 'Scegli la fascia d\'età') + '">' +
                avail.map(function (x) {
                    return '<button type="button" role="tab" data-age="' + x.id + '" aria-selected="' + (x === a) + '">' + (en ? x.en : x.it) + '</button>';
                }).join('') + '</div>' : '') + '<div role="tabpanel">' + body(a) + '</div>';
            Array.prototype.forEach.call(commEl.querySelectorAll('.age-tabs button'), function (btn) {
                btn.addEventListener('click', function () {
                    var next = avail.filter(function (x) { return x.id === btn.getAttribute('data-age'); })[0];
                    try { localStorage.setItem('commentAge', next.id); } catch (e) { /* niente */ }
                    show(next);
                    var b = commEl.querySelector('.age-tabs button[data-age="' + next.id + '"]'); if (b) b.focus();
                });
            });
        }
        show(cur);
    }

    // In inglese il testo viene dalla World English Bible, Catholic Edition (dominio pubblico)
    // in assets/data/bible-en/; in italiano dalla CEI 2008 in assets/data/bibbia/.
    function loadText() {
        var dir = CC.lang() === 'en' ? 'assets/data/bible-en/' : 'assets/data/bibbia/';
        var out = { testo: null, info: null };
        return Promise.all([
            CC.fetchJSON(dir + 'indice.json'),
            CC.fetchJSON(dir + 'info.json').catch(function () { return {}; })
        ])
            .then(function (r) {
                var idx = r[0]; out.info = r[1];
                if (idx.indexOf(bookId + '-' + cap) === -1) return;
                return CC.fetchJSON(dir + bookId + '-' + cap + '.json').then(function (t) { out.testo = t; });
            })
            .catch(function () { /* testo non ancora presente */ })
            .then(function () { return out; });
    }

    // Commenti: in italiano da commenti.json; in inglese da commenti-en/<libro>.json (un file per libro).
    // Se in inglese manca qualcosa si aggiunge l'italiano, che renderCommentary mostra con una nota.
    var AGE_KEYS = ['commento_bambini', 'commento', 'commento_adulti'];
    function loadCommento() {
        var key = bookId + '-' + cap;
        function italian() {
            return CC.fetchJSON('assets/data/commenti.json').then(function (d) { return d[key] || null; }).catch(function () { return null; });
        }
        if (CC.lang() !== 'en') return italian();
        return CC.fetchJSON('assets/data/commenti-en/' + bookId + '.json').then(function (d) { return d[cap]; }).catch(function () { return null; }).then(function (e) {
            if (!e) return italian();
            var full = AGE_KEYS.every(function (k) { return e[k] && e[k].length; });
            return (full ? Promise.resolve(e) : italian()).then(function (base) {
                var c = Object.assign({}, base || e);
                Object.keys(e).forEach(function (k) { c[k + '_en'] = e[k]; });
                return c;
            });
        });
    }

    // Testo e commento insieme; se nel frattempo la lingua cambia, vale l'ultima richiesta
    var loadId = 0;
    function load() {
        var id = ++loadId;
        return Promise.all([loadText(), loadCommento()]).then(function (r) {
            if (id !== loadId) return;
            data.testo = r[0].testo; data.info = r[0].info; data.commento = r[1];
            render();
        });
    }

    CC.fetchJSON('assets/data/libri.json').then(function (libri) {
        var found = bookId ? findBook(libri, bookId) : null;
        if (found && (cap < 1 || cap > found.book.capitoli)) found = null;
        data = { libri: libri, found: found, commento: null };
        if (!found) return render();
        // Testo opzionale: assets/data/bibbia/<libro>-<cap>.json  { "versetti": [...], "fonte": "..." }
        // l'indice elenca i capitoli il cui testo è già presente (es. "lc-15")
        return load();
    }).catch(function () {
        titleEl.textContent = CC.lang() === 'en' ? 'Error' : 'Errore';
        textEl.innerHTML = '<p class="notice">' + (CC.lang() === 'en' ? 'Could not load the data. Please try again later.' : 'Impossibile caricare i dati. Riprova più tardi.') + '</p>';
    });

    document.addEventListener('languagechange', function () { if (data && data.found) load(); else render(); });
})();
