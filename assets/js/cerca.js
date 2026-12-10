/* Centro Chiesa – ricerca nel sito (indici creati da tools/crea_indice_ricerca.py) */
(function () {
    'use strict';
    var CC = window.CC;
    var index = null, bibles = {}, loading = {};
    var form = document.getElementById('search-form'), input = document.getElementById('search-q');
    var LABELS = {
        pagina: ['Pagine', 'Pages'], bibbia: ['Libri della Bibbia', 'Books of the Bible'], commento: ['Commenti ai capitoli', 'Chapter commentaries'],
        chiesa: ['Schede sulla Chiesa', 'Church cards'], glossario: ['Glossario', 'Glossary'], santo: ['Santi', 'Saints'], catechismo: ['Lezioni di catechismo', 'Catechism lessons'],
        preghiera: ['Preghiere', 'Prayers'], paramenti: ['Paramenti', 'Vestments']
    };
    var MAX_VERSES = 100;
    function en() { return CC.lang() === 'en'; }
    function esc(s) { return CC.escape(s); }
    function norm(s) { return (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’'`]/g, ' '); }
    function terms(q) { return norm(q).split(/[^a-z0-9]+/).filter(function (w) { return w.length > 1; }); }
    function matches(text, ws) { var n = norm(text); return ws.every(function (w) { return n.indexOf(w) !== -1; }); }
    function highlight(text, ws) {
        var out = esc(text);
        ws.forEach(function (w) {
            // evidenzia ignorando gli accenti: costruisce una regex che accetta lettere accentate
            var pat = w.split('').map(function (ch) {
                var map = { a: '[aàáâä]', e: '[eèéêë]', i: '[iìíîï]', o: '[oòóôö]', u: '[uùúûü]' };
                return map[ch] || ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            }).join('');
            out = out.replace(new RegExp('(' + pat + ')', 'gi'), '<mark>$1</mark>');
        });
        return out;
    }
    function snippet(text, ws) {
        var n = norm(text), i = n.indexOf(ws[0]);
        var start = Math.max(0, i - 60);
        return (start > 0 ? '…' : '') + text.slice(start, start + 180) + (text.length > start + 180 ? '…' : '');
    }

    function searchSite(ws) {
        var res = {};
        index.voci.forEach(function (v) {
            var inTitle = matches(v.n + ' ' + (v.n_en || ''), ws);
            if (!inTitle && !matches(v.t + ' ' + (v.t_en || ''), ws)) return;
            (res[v.k] = res[v.k] || []).push({ v: v, score: inTitle ? 2 : 1 });
        });
        var order = ['pagina', 'bibbia', 'preghiera', 'chiesa', 'santo', 'glossario', 'catechismo', 'commento', 'paramenti'];
        var total = 0, html = '';
        order.forEach(function (k) {
            var list = res[k];
            if (!list) return;
            list.sort(function (a, b) { return b.score - a.score; });
            total += list.length;
            html += '<section class="search-group"><h2>' + LABELS[k][en() ? 1 : 0] + ' <span class="count">' + list.length + '</span></h2><ul class="search-list">' +
                list.slice(0, 30).map(function (x) {
                    return '<li><a href="' + esc(x.v.u) + '">' + highlight(CC.t(x.v, 'n'), ws) + '</a><p>' + highlight(snippet(en() && x.v.t_en ? x.v.t_en : x.v.t, ws), ws) + '</p></li>';
                }).join('') + '</ul></section>';
        });
        document.getElementById('search-results').innerHTML = html;
        return total;
    }

    function searchBible(ws, q) {
        var box = document.getElementById('search-bible'), status = document.getElementById('search-bible-status'), list = document.getElementById('search-verses');
        box.hidden = false;
        list.innerHTML = '';
        // In inglese si cerca nella World English Bible, in italiano nella CEI
        var lang = en() ? 'en' : 'it', bible = bibles[lang];
        if (!bible) {
            status.textContent = en() ? 'Loading the Bible text…' : 'Carico il testo della Bibbia…';
            loading[lang] = loading[lang] || CC.fetchJSON(lang === 'en' ? 'assets/data/ricerca-bibbia-en.json' : 'assets/data/ricerca-bibbia.json').then(function (d) { bibles[lang] = d; });
            loading[lang].then(function () { if (input.value === q) searchBible(ws, q); })
                .catch(function () { status.textContent = en() ? 'The Bible text could not be loaded.' : 'Impossibile caricare il testo della Bibbia.'; });
            return;
        }
        var found = [], count = 0;
        bible.capitoli.forEach(function (c) {
            c[2].forEach(function (v) {
                if (matches(v[1], ws)) { count++; if (found.length < MAX_VERSES) found.push([c[0], c[1], v[0], v[1]]); }
            });
        });
        status.textContent = count === 0 ? (en() ? 'No verse found.' : 'Nessun versetto trovato.')
            : count + (en() ? ' verses' : ' versetti') + (count > MAX_VERSES ? (en() ? ' – showing the first ' : ' – mostro i primi ') + MAX_VERSES + (en() ? '. Add a word to narrow down.' : '. Aggiungi una parola per restringere.') : '');
        list.innerHTML = found.map(function (f) {
            var ref = bible.libri[f[0]] + ' ' + f[1] + (lang === 'en' ? ':' : ',') + f[2];
            return '<li><a href="capitolo.html?libro=' + encodeURIComponent(f[0]) + '&cap=' + f[1] + '#v' + encodeURIComponent(f[2]) + '">' + esc(ref) + '</a> ' + highlight(f[3], ws) + '</li>';
        }).join('');
    }

    function run() {
        var q = input.value.trim(), ws = terms(q), status = document.getElementById('search-status');
        if (!ws.length) {
            status.textContent = q ? (en() ? 'Type at least two letters.' : 'Scrivi almeno due lettere.') : '';
            document.getElementById('search-results').innerHTML = '';
            document.getElementById('search-bible').hidden = true;
            return;
        }
        if (!index) { status.textContent = en() ? 'Loading…' : 'Caricamento…'; return; }
        var n = searchSite(ws);
        status.textContent = n ? n + (en() ? (n === 1 ? ' result on the site' : ' results on the site') : (n === 1 ? ' risultato nel sito' : ' risultati nel sito')) : (en() ? 'Nothing found in the site pages.' : 'Nessun risultato nelle pagine del sito.');
        searchBible(ws, input.value);
    }

    form.addEventListener('submit', function (e) {
        e.preventDefault();
        var q = input.value.trim();
        history.replaceState(null, '', q ? 'cerca.html?q=' + encodeURIComponent(q) : 'cerca.html');
        run();
    });
    input.value = CC.param('q') || '';
    CC.fetchJSON('assets/data/ricerca.json').then(function (d) { index = d; run(); })
        .catch(function () { document.getElementById('search-status').textContent = CC.lang() === 'en' ? 'Could not load the search index.' : 'Impossibile caricare l’indice di ricerca.'; });
    document.addEventListener('languagechange', function () { if (index) run(); });
    if (!input.value) input.focus();
})();
