/* Centro Chiesa – box "Oggi nella liturgia" in home */
(function () {
    'use strict';
    if (!window.Liturgy) return;
    var L = window.Liturgy, CC = window.CC;
    var COLOR_KEYS = { bianco: 'white', rosso: 'red', verde: 'green', viola: 'violet', rosa: 'rose', nero: 'black', oro: 'gold', porpora: 'purple', azzurro: 'blue' };
    var DIR = { roman: '', ambrosian: 'ambrosiano/', byzantine: 'bizantino/' };
    var data = null;
    function title(s) {
        if (!s || s !== s.toUpperCase()) return s;
        var small = ['di', 'del', 'della', 'dei', 'delle', 'e', 'nella', 'nel', 'a', 'in', 'per'];
        return s.toLowerCase().split(' ').map(function (w, i) {
            if (/^[ivxl]+$/.test(w)) return w.toUpperCase();
            return i > 0 && small.indexOf(w) !== -1 ? w : w.charAt(0).toUpperCase() + w.slice(1);
        }).join(' ').replace(/ - | – /g, ' · ');
    }
    function render() {
        var en = CC.lang() === 'en';
        var rt = DIR[CC.rite()] !== undefined ? CC.rite() : 'roman';
        var x = L.forDate(L.todayIso(), rt);
        var c = (data && L.COLORS[COLOR_KEYS[data.colore]]) || x.colorInfo;
        var date = new Date().toLocaleDateString(en ? 'en-GB' : 'it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
        document.getElementById('today-swatch').style.background = c.hex;
        document.getElementById('today-title').textContent = data && data.titolo ? title(data.titolo) : (x.celebration || x.season);
        var parts = [date, (en ? CC.riteLabel(rt) + ' rite' : 'Rito ' + CC.riteLabel(rt).toLowerCase()), x.season, (en ? 'Colour: ' + c.en : 'Colore: ' + c.it)];
        if (data && data.santo) parts.push((en ? 'Saint: ' : 'Santo: ') + data.santo.nome);
        var g = data && data.sezioni && data.sezioni.filter(function (s) { return s.titolo === 'Vangelo'; })[0];
        if (g && g.rif) parts.push((en ? 'Gospel: ' : 'Vangelo: ') + g.rif);
        document.getElementById('today-sub').textContent = parts.join(' · ');
    }
    function load() {
        data = null;
        render();
        var rt = DIR[CC.rite()] !== undefined ? CC.rite() : 'roman';
        CC.fetchJSON('assets/data/liturgia/' + DIR[rt] + L.todayIso() + '.json').then(function (d) { if (CC.rite() === rt || DIR[CC.rite()] === undefined) { data = d; render(); } }).catch(function () {});
    }
    load();
    document.addEventListener('languagechange', render);
    document.addEventListener('ritechange', load);
})();
