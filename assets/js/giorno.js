/* Centro Chiesa – pagina "Oggi" (giorno.html?data=AAAA-MM-GG) */
(function () {
    'use strict';
    var CC = window.CC, L = window.Liturgy, esc = CC.escape;
    var input = document.getElementById('date-input');
    var indice = null;
    var COLOR_KEYS = { bianco: 'white', rosso: 'red', verde: 'green', viola: 'violet', rosa: 'rose', nero: 'black', oro: 'gold' };
    var READING_TITLES = ['Prima Lettura', 'Salmo Responsoriale', 'Seconda Lettura', 'Acclamazione al Vangelo', 'Vangelo', 'Lettura', 'Sequenza'];

    function en() { return CC.lang() === 'en'; }
    function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
    function shift(n) {
        var d = new Date(input.value + 'T12:00:00');
        d.setDate(d.getDate() + n);
        setDate(iso(d));
    }
    function setDate(v) {
        input.value = v;
        history.replaceState(null, '', '?data=' + v);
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

    function sectionHtml(s, open) {
        if (s.rubrica) return '<p class="rubric-line">' + esc(s.testo) + '</p>';
        var isGospel = s.titolo === 'Vangelo';
        var head = '<span class="reading-title">' + esc(s.titolo) + '</span>' + (s.rif ? ' <span class="reading-ref">' + esc(s.rif) + '</span>' : '');
        var body = (s.sottotitolo ? '<p class="reading-sub">' + esc(s.sottotitolo) + '</p>' : '') +
            (s.intro ? '<p class="reading-intro">' + esc(s.intro) + '</p>' : '') +
            '<div class="reading-text">' + para(s.testo) + '</div>';
        return '<details class="reading' + (isGospel ? ' reading-gospel' : '') + '"' + (open ? ' open' : '') + '><summary>' + head + '</summary>' + body + '</details>';
    }

    function messaHtml(sezioni) {
        var readings = [], prayers = [];
        sezioni.forEach(function (s) {
            (READING_TITLES.indexOf(s.titolo) !== -1 || (s.rubrica && readings.length && !prayers.length) ? readings : prayers).push(s);
        });
        return '<h2>' + (en() ? 'Readings of the Mass' : 'Letture della Messa') + '</h2>' +
            readings.map(function (s) { return sectionHtml(s, s.titolo === 'Vangelo' || s.titolo === 'Prima Lettura'); }).join('') +
            (prayers.length ? '<h3 class="prayers-title">' + (en() ? 'Prayers of the Mass' : 'Preghiere della Messa') + '</h3>' + prayers.map(function (s) { return sectionHtml(s, false); }).join('') : '');
    }

    function render(day, data) {
        var date = new Date(day + 'T12:00:00');
        var dateLabel = date.toLocaleDateString(en() ? 'en-GB' : 'it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
        dateLabel = dateLabel.charAt(0).toUpperCase() + dateLabel.slice(1);
        var calc = L.forDate(day, 'roman');
        var colorKey = data && COLOR_KEYS[data.colore] || calc.color;
        var c = L.COLORS[colorKey] || calc.colorInfo;
        var title = data && data.titolo ? sentence(data.titolo) : (calc.celebration || (en() ? 'Weekday' : 'Feria'));

        document.getElementById('day-summary').innerHTML =
            '<div class="today-card"><div class="today-swatch" style="background:' + c.hex + '"></div><div>' +
            '<p class="eyebrow" style="margin-bottom:0.2rem">' + esc(dateLabel) + '</p>' +
            '<h2 class="day-title">' + esc(title) + '</h2>' +
            '<p>' + esc(calc.season) + ' · ' + (en() ? 'Colour: ' + c.en : 'Colore: ' + c.it) + '</p></div>' +
            '<a class="btn btn-secondary" href="paramenti.html?colore=' + colorKey + '">' + (en() ? 'About this colour' : 'Il colore') + '</a></div>';

        var r = document.getElementById('day-readings');
        if (data && data.sezioni) {
            var html = messaHtml(data.sezioni);
            (data.altre_messe || []).forEach(function (m) {
                html += '<details class="other-mass"><summary>' + esc(sentence(m.titolo)) + '</summary>' + messaHtml(m.sezioni) + '</details>';
            });
            html += '<p class="sources">' + (en() ? 'Source: ' : 'Fonte: ') + esc(data.fonte || '') + '. Testi liturgici © CEI.</p>';
            r.innerHTML = html;
        } else {
            r.innerHTML = '<p class="notice">' + (en()
                ? 'The readings for this day are not available yet. Season and colour are calculated automatically.'
                : 'Le letture di questo giorno non sono ancora disponibili. Tempo e colore sono calcolati automaticamente.') + '</p>';
        }

        var s = document.getElementById('day-saint');
        if (data && data.santo) {
            var st = data.santo;
            s.innerHTML = '<div class="tool-card saint-card"><p class="eyebrow">' + (en() ? 'Saint of the day' : 'Santo del giorno') + '</p>' +
                '<h3>' + esc(st.nome) + '</h3>' + (st.grado ? '<p class="tag">' + esc(st.grado) + '</p>' : '') +
                (st.martirologio ? '<p class="martyrology">' + esc(st.martirologio) + '</p><p class="sources">' + (en() ? 'From the Roman Martyrology' : 'Dal Martirologio Romano') + '</p>' : '') +
                (st.altri && st.altri.length ? '<details><summary>' + (en() ? 'Other saints' : 'Altri santi') + ' (' + st.altri.length + ')</summary><ul>' +
                    st.altri.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul></details>' : '') + '</div>';
        } else {
            s.innerHTML = '';
        }
        renderRites(day);
    }

    function renderRites(day) {
        var box = document.getElementById('rite-checkboxes');
        var checked = Array.prototype.map.call(box.querySelectorAll('input:checked'), function (i) { return i.value; });
        if (!box.children.length) checked = ['ambrosian'];
        box.innerHTML = Object.keys(L.RITES).filter(function (k) { return k !== 'roman'; }).map(function (k) {
            return '<label><input type="checkbox" value="' + k + '"' + (checked.indexOf(k) !== -1 ? ' checked' : '') + '> ' + esc(en() ? L.RITES[k].label_en : L.RITES[k].label) + '</label>';
        }).join('');
        document.getElementById('day-results').innerHTML = checked.filter(function (k) { return L.RITES[k]; }).map(function (k) {
            var x = L.forDate(day, k);
            return '<div class="rite-row"><span class="rite-swatch" style="background:' + x.colorInfo.hex + '"></span><div><strong>' +
                esc(en() ? L.RITES[k].label_en : L.RITES[k].label) + '</strong><br>' + esc(x.season) + ' · ' + esc(en() ? x.colorInfo.en : x.colorInfo.it) +
                (x.celebration ? '<br><small>' + esc(x.celebration) + '</small>' : '') + '</div></div>';
        }).join('');
    }

    function load() {
        var day = input.value;
        if (!day) return;
        var p = indice && indice.indexOf(day) !== -1
            ? CC.fetchJSON('assets/data/liturgia/' + day + '.json').catch(function () { return null; })
            : Promise.resolve(null);
        p.then(function (data) { render(day, data); });
    }

    document.getElementById('day-prev').addEventListener('click', function () { shift(-1); });
    document.getElementById('day-next').addEventListener('click', function () { shift(1); });
    document.getElementById('day-today').addEventListener('click', function () { setDate(L.todayIso()); });
    input.addEventListener('change', function () { setDate(input.value); });
    document.getElementById('rite-checkboxes').addEventListener('change', function () { renderRites(input.value); });
    document.addEventListener('languagechange', load);

    input.value = CC.param('data') || L.todayIso();
    CC.fetchJSON('assets/data/liturgia/indice.json').catch(function () { return []; }).then(function (i) { indice = i; load(); });
})();
