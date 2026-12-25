/* Pane e Parola – pagina "Oggi" (giorno.html?data=AAAA-MM-GG) */
(function () {
    'use strict';
    var CC = window.CC, L = window.Liturgy, esc = CC.escape;
    var input = document.getElementById('date-input');
    var COLOR_KEYS = { bianco: 'white', rosso: 'red', verde: 'green', viola: 'violet', rosa: 'rose', nero: 'black', oro: 'gold' };
    var READING_TITLES = ['Prima Lettura', 'Salmo Responsoriale', 'Seconda Lettura', 'Acclamazione al Vangelo', 'Vangelo', 'Lettura', 'Sequenza',
        'Salmo', 'Epistola', 'Lettura vigiliare', 'Vangelo della risurrezione'];
    // Dove si trovano le letture di ogni rito
    var DATA_DIR = { roman: 'assets/data/liturgia/', ambrosian: 'assets/data/liturgia/ambrosiano/' };
    var MASS_NAME = {
        roman: ['Letture della Messa', 'Readings of the Mass', 'Preghiere della Messa', 'Prayers of the Mass'],
        ambrosian: ['Letture della Messa ambrosiana', 'Readings of the Ambrosian Mass', 'Preghiere della Messa', 'Prayers of the Mass']
    };
    var indici = {};
    function rite() { return DATA_DIR[CC.rite()] ? CC.rite() : 'roman'; }

    function en() { return CC.lang() === 'en'; }
    function tr(s) { return (en() && window.LiturgyEN && LiturgyEN.title(s)) || s; }
    function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
    function shift(n) {
        var d = new Date(input.value + 'T12:00:00');
        d.setDate(d.getDate() + n);
        setDate(iso(d));
    }
    function setDate(v) {
        input.value = v;
        history.replaceState(null, '', '?data=' + v + (CC.param('rito') ? '&rito=' + CC.param('rito') : ''));
        load();
    }
    function sentence(s) { // "III DOMENICA DI AVVENTO" -> "III Domenica di Avvento"
        if (!s || s !== s.toUpperCase()) return s;
        var small = ['di', 'del', 'della', 'dei', 'delle', 'e', 'nella', 'nel', 'a', 'in', 'per'];
        return s.toLowerCase().split(' ').map(function (w, i) {
            if (/^[ivxl]+$/.test(w)) return w.toUpperCase();
            if (i > 0 && small.indexOf(w) !== -1) return w;
            return w.charAt(0).toUpperCase() + w.slice(1);
        }).join(' ').replace(/ - | – /g, ' · ');
    }
    function para(text) {
        return text.split(/\n{2,}/).map(function (p) {
            var h = esc(p).replace(/\n/g, '<br>');
            h = h.replace(/^(R\.|Oppure:)/, '<span class="rubric">$1</span>').replace(/<br>R\./g, '<br><span class="rubric">R.</span>');
            return '<p>' + h + '</p>';
        }).join('');
    }

    // Collega ogni lettura al capitolo della Bibbia, con i versetti evidenziati
    function linkRefs(root) {
        if (!window.Scripture || !Scripture.link) return;
        root.querySelectorAll('.reading-bible[data-rif]').forEach(function (p) {
            Scripture.link(p.getAttribute('data-rif')).then(function (url) {
                if (!url) return;
                p.querySelector('a').href = url;
                p.hidden = false;
            });
        });
    }

    function itTitle(s) { return s.titolo_it || s.titolo; }
    var IT_NOTE = 'Shown in Italian: the official English liturgical translation is under copyright.';

    function sectionHtml(s, open) {
        if (s.rubrica) return '<p class="rubric-line"' + (en() ? ' lang="it"' : '') + '>' + esc(s.testo) + '</p>';
        var isGospel = itTitle(s) === 'Vangelo';
        var head = '<span class="reading-title">' + esc(s.titolo) + '</span>' + (s.rif ? ' <span class="reading-ref">' + esc(s.rif) + '</span>' : '');
        var it = en() && s.italiano;
        var body = (it ? '<p class="reading-note">' + IT_NOTE + '</p>' : '') +
            (s.sottotitolo ? '<p class="reading-sub">' + esc(s.sottotitolo) + '</p>' : '') +
            (s.intro ? '<p class="reading-intro">' + esc(s.intro) + '</p>' : '') +
            '<div class="reading-text"' + (it ? ' lang="it"' : '') + '>' + para(s.testo) + '</div>' +
            (s.rif ? '<p class="reading-bible" data-rif="' + esc(s.rif) + '" hidden><a href="bibbia.html">' + (en() ? 'Read the whole chapter in the Bible →' : 'Leggi il capitolo nella Bibbia →') + '</a></p>' : '');
        return '<details class="reading' + (isGospel ? ' reading-gospel' : '') + '"' + (open ? ' open' : '') + '><summary>' + head + '</summary>' + body + '</details>';
    }

    function messaHtml(sezioni) {
        var readings = [], prayers = [], names = MASS_NAME[rite()];
        sezioni.forEach(function (s) {
            (READING_TITLES.indexOf(itTitle(s)) !== -1 || (s.rubrica && readings.length && !prayers.length) ? readings : prayers).push(s);
        });
        var first = readings.filter(function (s) { return !s.rubrica; })[0];
        return '<h2>' + names[en() ? 1 : 0] + '</h2>' +
            readings.map(function (s) { return sectionHtml(s, itTitle(s) === 'Vangelo' || s === first); }).join('') +
            (prayers.length ? '<h3 class="prayers-title">' + names[en() ? 3 : 2] + '</h3>' + prayers.map(function (s) { return sectionHtml(s, false); }).join('') : '');
    }

    function render(day, data) {
        var date = new Date(day + 'T12:00:00');
        var dateLabel = date.toLocaleDateString(en() ? 'en-GB' : 'it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
        dateLabel = dateLabel.charAt(0).toUpperCase() + dateLabel.slice(1);
        var rt = rite();
        var calc = L.forDate(day, rt);
        var colorKey = data && COLOR_KEYS[data.colore] || calc.color;
        var c = L.COLORS[colorKey] || calc.colorInfo;
        var title = data && data.titolo ? ((en() && window.LiturgyEN && LiturgyEN.title(data.titolo)) || sentence(data.titolo)) : (calc.celebration || (en() ? 'Weekday' : 'Feria'));

        document.getElementById('day-summary').innerHTML =
            '<div class="today-card"><div class="today-swatch" style="background:' + c.hex + '"></div><div>' +
            '<p class="eyebrow" style="margin-bottom:0.2rem">' + esc(dateLabel) + '</p>' +
            '<h2 class="day-title">' + esc(title) + '</h2>' +
            '<p>' + esc(CC.riteLabel(rt) ? (en() ? CC.riteLabel(rt) + ' rite' : 'Rito ' + CC.riteLabel(rt).toLowerCase()) : '') + ' · ' + esc(calc.season) + ' · ' + (en() ? 'Colour: ' + c.en : 'Colore: ' + c.it) + '</p></div>' +
            '<a class="btn btn-secondary" href="paramenti.html?colore=' + colorKey + '&rito=' + rt + '">' + (en() ? 'About this colour' : 'Il colore') + '</a></div>';

        var r = document.getElementById('day-readings');
        if (data && data.sezioni) {
            var html = messaHtml(data.sezioni);
            (data.altre_messe || []).forEach(function (m) {
                html += '<details class="other-mass"><summary>' + esc((en() && LiturgyEN.title(m.titolo)) || sentence(m.titolo)) + '</summary>' + messaHtml(m.sezioni) + '</details>';
            });
            if (en()) html += '<p class="sources">Readings: World English Bible, Catholic Edition (public domain); verse numbering may differ slightly from the Italian lectionary. Other texts in Italian from ' + esc(data.fonte || '') + '. ' + esc(data.copyright || 'Testi liturgici © CEI.') + '</p>';
            else html += '<p class="sources">' + (en() ? 'Source: ' : 'Fonte: ') + esc(data.fonte || '') + '. ' + esc(data.copyright || 'Testi liturgici © CEI.') + '</p>';
            r.innerHTML = html;
            linkRefs(r);
        } else {
            var other = rt !== 'roman' ? ' <a href="#" id="show-roman">' + (en() ? 'Show the Roman rite readings' : 'Mostra le letture del rito romano') + '</a>' : '';
            if (rt === 'ambrosian') other += ' · <a href="https://www.chiesadimilano.it/letture-rito-ambrosiano" target="_blank" rel="noopener">' + (en() ? 'Ambrosian readings on chiesadimilano.it' : 'Letture ambrosiane su chiesadimilano.it') + '</a>';
            r.innerHTML = '<p class="notice">' + (en()
                ? 'The readings of the ' + CC.riteLabel(rt) + ' rite for this day are not available yet. Season and colour are calculated automatically.'
                : 'Le letture del rito ' + CC.riteLabel(rt).toLowerCase() + ' per questo giorno non sono ancora disponibili. Tempo e colore sono calcolati automaticamente.') + other + '</p>';
            var sr = document.getElementById('show-roman');
            if (sr) sr.addEventListener('click', function (e) { e.preventDefault(); CC.setRite('roman'); });
        }

        var s = document.getElementById('day-saint');
        if (data && data.santo) {
            var st = data.santo;
            s.innerHTML = '<div class="tool-card saint-card"><p class="eyebrow">' + (en() ? 'Saint of the day' : 'Santo del giorno') + '</p>' +
                '<h3>' + esc(tr(st.nome)) + '</h3>' + (st.grado && rt === 'roman' ? '<p class="tag">' + esc(tr(st.grado)) + '</p>' : '') +
                (st.martirologio ? '<p class="martyrology"' + (en() ? ' lang="it"' : '') + '>' + esc(st.martirologio) + '</p><p class="sources">' + (en() ? 'From the Roman Martyrology (Italian text)' : 'Dal Martirologio Romano') + '</p>' : '') +
                (st.altri && st.altri.length ? '<details><summary>' + (en() ? 'Other saints' : 'Altri santi') + ' (' + st.altri.length + ')</summary><ul>' +
                    st.altri.map(function (a) { return '<li>' + esc(tr(a)) + '</li>'; }).join('') + '</ul></details>' : '') + '</div>';
        } else {
            s.innerHTML = '';
        }
        renderRites(day);
        var dm = document.getElementById('day-mass');
        if (dm) {
            dm.hidden = false;
            document.getElementById('day-mass-link').href = 'messa.html?data=' + day + '&rito=' + rt;
        }
        var hl = document.getElementById('day-hours-link');
        if (hl) hl.href = 'ore.html?data=' + day;
    }

    function renderRites(day) {
        // Mostra in breve lo stesso giorno nell'altro rito
        var other = rite() === 'roman' ? 'ambrosian' : 'roman';
        var x = L.forDate(day, other);
        document.getElementById('rite-checkboxes').innerHTML = '';
        document.getElementById('day-results').innerHTML = '<div class="rite-row"><span class="rite-swatch" style="background:' + x.colorInfo.hex + '"></span><div><strong>' +
            esc(en() ? L.RITES[other].label_en : L.RITES[other].label) + '</strong><br>' + esc(x.season) + ' · ' + esc(en() ? x.colorInfo.en : x.colorInfo.it) +
            (x.celebration ? '<br><small>' + esc(x.celebration) + '</small>' : '') + '</div></div>' +
            '<button type="button" class="btn btn-secondary" data-switch-rite="' + other + '" style="margin-top:0.6rem;width:100%">' + (en() ? 'Switch to this rite' : 'Passa a questo rito') + '</button>';
    }

    function index(rt) {
        if (!indici[rt]) indici[rt] = CC.fetchJSON(DATA_DIR[rt] + 'indice.json').catch(function () { return []; });
        return indici[rt];
    }
    function load() {
        var day = input.value, rt = rite();
        if (!day) return;
        var own = index(rt).then(function (i) {
            return i.indexOf(day) !== -1 ? CC.fetchJSON(DATA_DIR[rt] + day + '.json').catch(function () { return null; }) : null;
        });
        // Il santo del giorno del Martirologio Romano vale anche per il rito ambrosiano
        var roman = rt === 'ambrosian' ? index('roman').then(function (i) {
            return i.indexOf(day) !== -1 ? CC.fetchJSON(DATA_DIR.roman + day + '.json').catch(function () { return null; }) : null;
        }) : Promise.resolve(null);
        Promise.all([own, roman]).then(function (res) {
            var data = res[0];
            if (rt === 'ambrosian' && res[1] && res[1].santo) { data = data || {}; if (!data.santo) data.santo = res[1].santo; }
            if (data && !data.sezioni && !data.santo) data = null;
            if (!en() || !data || !data.sezioni || !window.LiturgyEN) return render(day, data);
            // Inglese: letture dalla World English Bible, il resto resta in italiano con una nota
            var copy = Object.assign({}, data);
            return Promise.all([LiturgyEN.sections(data.sezioni)].concat((data.altre_messe || []).map(function (m) { return LiturgyEN.sections(m.sezioni); })))
                .then(function (r) {
                    copy.sezioni = r[0];
                    copy.altre_messe = (data.altre_messe || []).map(function (m, i) { return Object.assign({}, m, { sezioni: r[i + 1] }); });
                    if (input.value === day) render(day, copy);
                }).catch(function () { render(day, data); });
        });
    }

    document.getElementById('day-prev').addEventListener('click', function () { shift(-1); });
    document.getElementById('day-next').addEventListener('click', function () { shift(1); });
    document.getElementById('day-today').addEventListener('click', function () { setDate(L.todayIso()); });
    input.addEventListener('change', function () { setDate(input.value); });
    document.getElementById('day-results').addEventListener('click', function (e) {
        var b = e.target.closest('[data-switch-rite]'); if (b) CC.setRite(b.dataset.switchRite);
    });
    document.addEventListener('languagechange', load);
    document.addEventListener('ritechange', function () { markRite(); load(); });
    function markRite() {
        Array.prototype.forEach.call(document.querySelectorAll('#day-rite button'), function (b) { b.setAttribute('aria-pressed', String(b.dataset.rite === rite())); });
    }
    document.getElementById('day-rite').addEventListener('click', function (e) {
        var b = e.target.closest('button[data-rite]'); if (b) CC.setRite(b.dataset.rite);
    });
    markRite();

    input.value = CC.param('data') || L.todayIso();
    load();
})();
