/* Pagina Santi: una card per ogni santo del calendario romano e ambrosiano.
   Dati in assets/data/santi.json (modificabili dal pannello admin, sezione Santi).
   Campi di ogni santo: id, n (nome), tit (titolo), cat (categorie), rom/rom_g (data MM-GG e grado nel rito romano),
   amb/amb_g/amb_n (data, grado e, se diverso, nome nel rito ambrosiano), nasc, morte, vita, opere, miracoli,
   patrono, simboli, img/aut/lic/w (immagine di Wikimedia Commons). Ogni testo può avere la versione *_en.
   Indirizzi: santi.html#id apre la scheda; santi.html?oggi=1 mostra i santi del giorno. */
(function () {
    'use strict';
    var grid = document.getElementById('saints-grid');
    if (!grid || !window.CC) return;
    var esc = CC.escape;
    var db = null;
    var state = { q: '', month: '', cat: '', sort: 'cal', today: false };

    var MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
    var MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    var CATS = {
        apostoli: ['Apostoli ed evangelisti', 'Apostles and Evangelists'],
        martiri: ['Martiri', 'Martyrs'],
        papi: ['Papi', 'Popes'],
        vescovi: ['Vescovi', 'Bishops'],
        dottori: ['Dottori della Chiesa', 'Doctors of the Church'],
        sacerdoti: ['Sacerdoti e diaconi', 'Priests and deacons'],
        religiosi: ['Monaci, religiosi e religiose', 'Monks and religious'],
        vergini: ['Vergini', 'Virgins'],
        laici: ['Laici, sposi e genitori', 'Lay people, spouses and parents'],
        bibbia: ['Figure della Bibbia', 'Figures of the Bible'],
        milano: ['Santi della Chiesa di Milano', 'Saints of the Church of Milan']
    };
    var RANKS_EN = { 'Solennità': 'Solemnity', 'Festa': 'Feast', 'Memoria': 'Memorial', 'Memoria facoltativa': 'Optional memorial', 'Commemorazione': 'Commemoration' };

    function en() { return CC.lang() === 'en'; }
    function L(it, eng) { return en() ? eng : it; }
    function rite() { return CC.rite ? CC.rite() : 'roman'; }
    function fold(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
    function fmtDate(md) {
        if (!md) return '';
        var p = md.split('-'), m = +p[0] - 1, d = +p[1];
        return en() ? MONTHS_EN[m] + ' ' + d : d + ' ' + MONTHS[m];
    }
    function rank(g) { return g ? (en() ? (RANKS_EN[g] || g) : g) : ''; }
    function dateFor(s, r) { return r === 'ambrosian' ? s.amb : s.rom; }
    function rankFor(s, r) { return r === 'ambrosian' ? s.amb_g : s.rom_g; }
    function nameFor(s, r) { return r === 'ambrosian' && s.amb_n ? CC.t(s, 'amb_n') : CC.t(s, 'n'); }
    function todayMD() { var d = new Date(); return ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
    function imgUrl(s, w) { return 'https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(s.img.replace(/ /g, '_')) + '?width=' + (w || s.w || 400); }
    function fileUrl(s) { return 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(s.img.replace(/ /g, '_')); }
    function lic(s) { return en() && s.lic === 'Pubblico dominio' ? 'Public domain' : (s.lic || ''); }

    // Riga "quando si ricorda" per i due riti
    function feastLines(s, short) {
        var out = [];
        var r = rite(), other = r === 'roman' ? 'ambrosian' : 'roman';
        [r, other].forEach(function (k) {
            var d = dateFor(s, k);
            var label = k === 'roman' ? L('Rito romano', 'Roman rite') : L('Rito ambrosiano', 'Ambrosian rite');
            if (!d) {
                if (!short) out.push('<li><strong>' + label + ':</strong> ' + (k === 'roman'
                    ? L('non è nel calendario romano generale', 'not in the General Roman Calendar')
                    : L('nessuna data propria nel calendario ambrosiano', 'no date of its own in the Ambrosian calendar')) + '</li>');
                return;
            }
            if (short && k === other && d === dateFor(s, r) && rankFor(s, k) === rankFor(s, r)) return;
            var nm = k === 'ambrosian' && s.amb_n ? ' (' + esc(CC.t(s, 'amb_n')) + ')' : '';
            out.push('<li><strong>' + label + ':</strong> ' + fmtDate(d) + (rankFor(s, k) ? ' · ' + esc(rank(rankFor(s, k))) : '') + (short ? '' : nm) + '</li>');
        });
        if (short && out.length === 1 && dateFor(s, other) === dateFor(s, r)) {
            out[0] = '<li><strong>' + L('Romano e ambrosiano', 'Roman and Ambrosian') + ':</strong> ' + fmtDate(dateFor(s, r)) + (rankFor(s, r) ? ' · ' + esc(rank(rankFor(s, r))) : '') + '</li>';
        }
        return '<ul class="saint-feasts">' + out.join('') + '</ul>';
    }

    function card(s) {
        var r = rite();
        var img = s.img
            ? '<img src="' + esc(imgUrl(s, 400)) + '" alt="' + esc(nameFor(s, r)) + '" loading="lazy" decoding="async" onerror="this.parentNode.classList.add(\'noimg\');this.remove()">'
            : '';
        var cats = (s.cat || []).filter(function (c) { return CATS[c]; }).map(function (c) { return '<span>' + esc(L(CATS[c][0], CATS[c][1])) + '</span>'; }).join('');
        return '<article class="saint-card" id="' + esc(s.id) + '">' +
            '<button type="button" class="saint-card-btn" data-saint="' + esc(s.id) + '" aria-label="' + esc(L('Apri la scheda di ', 'Open the page of ') + nameFor(s, r)) + '">' +
            '<div class="saint-img' + (s.img ? '' : ' noimg') + '">' + img + '<span class="saint-initial" aria-hidden="true">✝</span></div>' +
            '<div class="saint-card-body">' +
            '<h3>' + esc(nameFor(s, r)) + '</h3>' +
            (CC.t(s, 'tit') ? '<p class="saint-title">' + esc(CC.t(s, 'tit')) + '</p>' : '') +
            feastLines(s, true) +
            '<p class="saint-excerpt">' + esc(excerpt(CC.t(s, 'vita'))) + '</p>' +
            (cats ? '<p class="saint-cats">' + cats + '</p>' : '') +
            '<span class="card-link">' + L('Leggi la scheda', 'Read more') + ' →</span>' +
            '</div></button></article>';
    }
    function excerpt(t) {
        t = String(t || '');
        if (t.length <= 150) return t;
        var cut = t.lastIndexOf(' ', 150);
        return t.slice(0, cut > 80 ? cut : 150) + '…';
    }

    function matches(s) {
        var r = rite();
        if (state.today) return dateFor(s, r) === todayMD();
        if (state.month) { var d = dateFor(s, r); if (!d || d.slice(0, 2) !== state.month) return false; }
        if (state.cat && (s.cat || []).indexOf(state.cat) === -1) return false;
        if (state.q) {
            var hay = fold([s.n, s.n_en, s.amb_n, s.tit, s.tit_en, s.vita, s.vita_en, s.opere, s.opere_en, s.miracoli, s.miracoli_en, s.patrono, s.patrono_en, s.simboli, s.simboli_en, s.nasc, s.morte].join(' '));
            var words = fold(state.q).split(/\s+/).filter(Boolean);
            for (var i = 0; i < words.length; i++) if (hay.indexOf(words[i]) === -1) return false;
        }
        return true;
    }
    function sortKey(s) {
        var d = dateFor(s, rite()) || dateFor(s, rite() === 'roman' ? 'ambrosian' : 'roman') || '99-99';
        return d;
    }
    function sortName(s) { return fold(nameFor(s, rite()).replace(/^(san(t[aio]|t')?|santi|sante|beat[aoi]|saints?|blessed|st\.?)\s+/i, '')); }

    function render() {
        if (!db) return;
        var list = (db.santi || []).filter(matches);
        // Nel rito scelto mostra prima i santi che vi sono celebrati
        list.sort(function (a, b) {
            if (state.sort === 'az') return sortName(a).localeCompare(sortName(b), en() ? 'en' : 'it');
            var ka = sortKey(a), kb = sortKey(b);
            return ka < kb ? -1 : ka > kb ? 1 : sortName(a).localeCompare(sortName(b));
        });
        var count = document.getElementById('saints-count');
        if (state.today) {
            count.innerHTML = esc(L('Santi ricordati oggi, ', 'Saints remembered today, ') + fmtDate(todayMD()) + ' (' + CC.riteLabel() + ')') +
                ' · <button type="button" class="linklike" id="saints-all">' + L('mostra tutti', 'show all') + '</button>';
        } else {
            count.textContent = list.length === 1 ? L('1 santo', '1 saint') : list.length + ' ' + L('santi', 'saints');
        }
        if (!list.length) {
            grid.innerHTML = '<p class="notice">' + (state.today
                ? L('Oggi il calendario non ricorda santi con una celebrazione propria. Puoi leggere il Martirologio nella pagina ', 'Today the calendar has no saint with a celebration of their own. You can read the Martyrology on the ') + '<a href="giorno.html">' + L('Oggi nella liturgia', 'Today in the liturgy') + '</a>.'
                : L('Nessun santo trovato con questi filtri.', 'No saint found with these filters.')) + '</p>';
            return;
        }
        var html = '', lastM = '';
        list.forEach(function (s) {
            if (state.sort === 'cal' && !state.today) {
                var d = dateFor(s, rite());
                var m = d ? d.slice(0, 2) : 'xx';
                if (m !== lastM) {
                    html += '<h2 class="saints-month" id="mese-' + m + '">' + (d ? esc(en() ? MONTHS_EN[+m - 1] : MONTHS[+m - 1].charAt(0).toUpperCase() + MONTHS[+m - 1].slice(1)) : L('Non celebrati in questo rito', 'Not celebrated in this rite')) + '</h2>';
                    lastM = m;
                }
            }
            html += card(s);
        });
        grid.innerHTML = html;
    }

    function controls() {
        var r = rite();
        document.getElementById('saints-rite').innerHTML = ['roman', 'ambrosian'].map(function (k) {
            return '<button type="button" data-rite="' + k + '" aria-pressed="' + (k === r) + '">' + esc(CC.riteLabel(k)) + '</button>';
        }).join('');
        document.getElementById('saints-month').innerHTML = '<option value="">' + L('Tutti i mesi', 'All months') + '</option>' +
            MONTHS.map(function (m, i) { var v = ('0' + (i + 1)).slice(-2); return '<option value="' + v + '"' + (state.month === v ? ' selected' : '') + '>' + esc(en() ? MONTHS_EN[i] : m.charAt(0).toUpperCase() + m.slice(1)) + '</option>'; }).join('');
        document.getElementById('saints-cat').innerHTML = '<option value="">' + L('Tutte le categorie', 'All categories') + '</option>' +
            Object.keys(CATS).map(function (k) { return '<option value="' + k + '"' + (state.cat === k ? ' selected' : '') + '>' + esc(L(CATS[k][0], CATS[k][1])) + '</option>'; }).join('');
        document.getElementById('saints-sort').innerHTML =
            '<option value="cal"' + (state.sort === 'cal' ? ' selected' : '') + '>' + L('Ordine del calendario', 'Calendar order') + '</option>' +
            '<option value="az"' + (state.sort === 'az' ? ' selected' : '') + '>' + L('Ordine alfabetico', 'Alphabetical order') + '</option>';
    }

    // "di Milano; degli apicoltori" -> "Patrono di Milano; degli apicoltori"
    function patron(s) {
        var txt = CC.t(s, 'patrono');
        if (!txt) return '';
        if (en()) return /^of /.test(txt) ? 'Patron ' + txt : txt;
        if (!/^(di|d'|del|dell|della|dello|dei|degli|delle)\b/.test(txt)) return txt;
        var n = s.n || '';
        var w = /^(Sante|Beate) /.test(n) ? 'Patrone' : /^(Santi|Beati) /.test(n) ? 'Patroni' : /^(Santa|Beata) /.test(n) ? 'Patrona' : 'Patrono';
        return w + ' ' + txt;
    }
    function section(title, text) {
        return text ? '<h4>' + title + '</h4><p>' + esc(text) + '</p>' : '';
    }
    function open(id, push) {
        var s = (db.santi || []).filter(function (x) { return x.id === id; })[0];
        if (!s) return;
        var r = rite();
        document.getElementById('saint-cat').textContent = (s.cat || []).filter(function (c) { return CATS[c]; }).map(function (c) { return L(CATS[c][0], CATS[c][1]); }).join(' · ');
        document.getElementById('saint-title').textContent = nameFor(s, r);
        var life = [CC.t(s, 'nasc') && L('Nascita: ', 'Born: ') + CC.t(s, 'nasc'), CC.t(s, 'morte') && L('Morte: ', 'Died: ') + CC.t(s, 'morte')].filter(Boolean).join(' · ');
        document.getElementById('saint-sub').textContent = [CC.t(s, 'tit'), life].filter(Boolean).join(' — ');
        var media = s.img
            ? '<figure class="saint-dialog-media"><img src="' + esc(imgUrl(s, 600)) + '" alt="' + esc(nameFor(s, r)) + '">' +
              '<figcaption class="sources">' + (s.didascalia ? esc(CC.t(s, 'didascalia')) + '. ' : '') + L('Immagine: ', 'Image: ') + (s.aut ? esc(s.aut) + ', ' : '') +
              '<a href="' + esc(fileUrl(s)) + '" target="_blank" rel="noopener">Wikimedia Commons</a>' + (lic(s) ? ' · ' + esc(lic(s)) : '') + '</figcaption></figure>'
            : '';
        document.getElementById('saint-body').innerHTML = media +
            '<div class="saint-dialog-text">' +
            '<h4>' + L('Quando si ricorda', 'Feast day') + '</h4>' + feastLines(s, false) +
            section(L('Vita', 'Life'), CC.t(s, 'vita')) +
            section(L('Opere', 'Works'), CC.t(s, 'opere')) +
            section(L('Miracoli e tradizioni', 'Miracles and traditions'), CC.t(s, 'miracoli')) +
            section(L('Patronati', 'Patronage'), patron(s)) +
            section(L('Altre celebrazioni', 'Other celebrations'), CC.t(s, 'altre')) +
            section(L('Come si riconosce nell\'arte', 'How to recognise them in art'), CC.t(s, 'simboli')) +
            '<p class="saint-share"><a href="#' + esc(s.id) + '">' + L('Link a questa scheda', 'Link to this page') + '</a></p>' +
            '</div>';
        var pop = document.getElementById('saint-popup');
        pop.hidden = false;
        document.body.style.overflow = 'hidden';
        document.getElementById('saint-close').focus();
        if (push !== false && location.hash !== '#' + id) history.replaceState(null, '', '#' + id);
    }
    function close() {
        var pop = document.getElementById('saint-popup');
        if (pop.hidden) return;
        pop.hidden = true;
        document.body.style.overflow = '';
        var id = location.hash.slice(1);
        if (location.hash) history.replaceState(null, '', location.pathname + location.search);
        var btn = document.querySelector('[data-saint="' + id + '"]');
        if (btn) btn.focus();
    }

    var qTimer;
    document.getElementById('saints-q').addEventListener('input', function (e) {
        clearTimeout(qTimer);
        qTimer = setTimeout(function () { state.q = e.target.value.trim(); state.today = false; render(); }, 120);
    });
    document.getElementById('saints-month').addEventListener('change', function (e) { state.month = e.target.value; state.today = false; render(); });
    document.getElementById('saints-cat').addEventListener('change', function (e) { state.cat = e.target.value; state.today = false; render(); });
    document.getElementById('saints-sort').addEventListener('change', function (e) { state.sort = e.target.value; render(); });
    document.getElementById('saints-today').addEventListener('click', function () { state.today = true; render(); });
    document.addEventListener('click', function (e) {
        var t = e.target, b;
        if ((b = t.closest('#saints-rite [data-rite]'))) { CC.setRite(b.dataset.rite); return; }
        if (t.id === 'saints-all') { state.today = false; render(); return; }
        if ((b = t.closest('[data-saint]'))) { open(b.dataset.saint); return; }
        if (t.id === 'saint-popup' || t.closest('#saint-close')) close();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    window.addEventListener('hashchange', function () { var id = location.hash.slice(1); if (id && db) open(id, false); });
    document.addEventListener('ritechange', function () { controls(); render(); });
    document.addEventListener('languagechange', function () { controls(); render(); });

    if (CC.param('oggi')) state.today = true;
    controls();
    CC.fetchJSON('assets/data/santi.json').then(function (d) {
        db = d;
        render();
        var id = location.hash.slice(1);
        if (id) open(id, false);
    }).catch(function () {
        grid.innerHTML = '<p class="notice">' + L('Non è stato possibile caricare i santi. Riprova più tardi.', 'The saints could not be loaded. Please try again later.') + '</p>';
    });
})();
