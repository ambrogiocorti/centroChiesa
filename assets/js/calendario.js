/* Centro Chiesa – calendario liturgico del mese (calendario.html?mese=AAAA-MM)
   Tempo, celebrazione e colore vengono da liturgy.js; titolo e santo dai file del giorno, se presenti. */
(function () {
    'use strict';
    var CC = window.CC, L = window.Liturgy, esc = CC.escape;
    if (!L) return;
    var DATA_DIR = { roman: 'assets/data/liturgia/', ambrosian: 'assets/data/liturgia/ambrosiano/' };
    var COLOR_KEYS = { bianco: 'white', rosso: 'red', verde: 'green', viola: 'violet', rosa: 'rose', nero: 'black', oro: 'gold', morello: 'violet' };
    var grid = document.getElementById('cal-grid');
    var indici = {}, days = {}, month = null, token = 0;

    function en() { return CC.lang() === 'en'; }
    function rite() { return DATA_DIR[CC.rite()] ? CC.rite() : 'roman'; }
    function pad(n) { return String(n).padStart(2, '0'); }
    function iso(y, m, d) { return y + '-' + pad(m) + '-' + pad(d); }
    function tr(s) { return (en() && window.LiturgyEN && LiturgyEN.title(s)) || s; }
    function sentence(s) {
        if (!s) return s;
        if (s.indexOf(' - ') !== -1) return s.split(' - ').map(sentence).join(' · ').replace(/ · Anno [ABC]$/i, '');
        if (s !== s.toUpperCase()) return s;
        var small = ['di', 'del', 'della', 'dei', 'delle', 'e', 'nella', 'nel', 'a', 'in', 'per'];
        return s.toLowerCase().split(' ').map(function (w, i) {
            if (/^[ivxl]+$/.test(w)) return w.toUpperCase();
            return i > 0 && small.indexOf(w) !== -1 ? w : w.charAt(0).toUpperCase() + w.slice(1);
        }).join(' ').replace(/ - | – /g, ' · ').replace(/ · Anno [ABC]$/i, '');
    }
    function index(rt) {
        if (!indici[rt]) indici[rt] = CC.fetchJSON(DATA_DIR[rt] + 'indice.json').catch(function () { return []; });
        return indici[rt];
    }

    function render() {
        var y = month[0], m = month[1], rt = rite();
        var first = new Date(Date.UTC(y, m - 1, 1)), n = new Date(Date.UTC(y, m, 0)).getUTCDate();
        var lead = (first.getUTCDay() + 6) % 7; // settimana da lunedì
        var loc = en() ? 'en-GB' : 'it-IT';
        document.getElementById('cal-title').textContent = first.toLocaleDateString(loc, { month: 'long', year: 'numeric', timeZone: 'UTC' });
        var today = L.todayIso(), used = {};
        var head = [];
        for (var i = 0; i < 7; i++) head.push('<div class="cal-dow">' + new Date(Date.UTC(2024, 0, 1 + i)).toLocaleDateString(loc, { weekday: 'short', timeZone: 'UTC' }) + '</div>');
        var cells = [];
        for (var k = 0; k < lead; k++) cells.push('<div class="cal-cell cal-empty" aria-hidden="true"></div>');
        for (var d = 1; d <= n; d++) {
            var key = iso(y, m, d), x = L.forDate(key, rt), data = days[rt + key];
            var c = (data && data.colore && L.COLORS[COLOR_KEYS[data.colore]]) || x.colorInfo;
            used[c.it] = c;
            var title = data && data.titolo ? tr(sentence(data.titolo)) : (x.celebration || '');
            var saint = data && data.santo ? tr(data.santo.nome) : '';
            var dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
            var label = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(loc, { weekday: 'long', day: 'numeric', timeZone: 'UTC' });
            cells.push('<a class="cal-cell' + (key === today ? ' cal-today' : '') + (dow === 0 ? ' cal-sunday' : '') + (x.rank === 'Solennità' ? ' cal-solemn' : '') + '" href="giorno.html?data=' + key + '">' +
                '<span class="cal-color" style="background:' + c.hex + '" title="' + esc(en() ? c.en : c.it) + '"></span>' +
                '<span class="cal-day"><span class="cal-num">' + d + '</span><span class="cal-wd">' + esc(label) + '</span></span>' +
                (title ? '<span class="cal-cel">' + esc(title) + '</span>' : '<span class="cal-cel cal-season">' + esc(x.season) + '</span>') +
                (saint && title.toLowerCase().indexOf(saint.toLowerCase().slice(0, 14)) === -1 ? '<span class="cal-saint">' + esc(saint) + '</span>' : '') +
                '</a>');
        }
        grid.innerHTML = head.join('') + cells.join('');
        document.getElementById('cal-legend').innerHTML = Object.keys(used).map(function (k) {
            var c = used[k]; return '<span><i style="background:' + c.hex + '"></i>' + esc(en() ? c.en : c.it) + '</span>';
        }).join('');
    }

    function load() {
        var y = month[0], m = month[1], rt = rite(), my = ++token;
        history.replaceState(null, '', '?mese=' + y + '-' + pad(m));
        render();
        index(rt).then(function (list) {
            var want = list.filter(function (k) { return k.indexOf(y + '-' + pad(m)) === 0 && !days[rt + k]; });
            return Promise.all(want.map(function (k) {
                return CC.fetchJSON(DATA_DIR[rt] + k + '.json').then(function (d) { days[rt + k] = d; }).catch(function () {});
            }));
        }).then(function () { if (my === token) render(); });
    }
    function shift(n) {
        var d = new Date(Date.UTC(month[0], month[1] - 1 + n, 1));
        month = [d.getUTCFullYear(), d.getUTCMonth() + 1];
        load();
    }
    function markRite() {
        Array.prototype.forEach.call(document.querySelectorAll('#cal-rite button'), function (b) { b.setAttribute('aria-pressed', String(b.dataset.rite === rite())); });
    }

    document.getElementById('cal-prev').addEventListener('click', function () { shift(-1); });
    document.getElementById('cal-next').addEventListener('click', function () { shift(1); });
    document.getElementById('cal-today').addEventListener('click', function () { var t = L.todayIso().split('-'); month = [+t[0], +t[1]]; load(); });
    document.getElementById('cal-rite').addEventListener('click', function (e) {
        var b = e.target.closest('button[data-rite]'); if (b) CC.setRite(b.dataset.rite);
    });
    document.addEventListener('ritechange', function () { markRite(); load(); });
    document.addEventListener('languagechange', render);

    var q = (CC.param('mese') || '').match(/^(\d{4})-(\d{2})$/);
    var t = L.todayIso().split('-');
    month = q ? [+q[1], +q[2]] : [+t[0], +t[1]];
    markRite();
    load();
})();
