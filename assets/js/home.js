/* Centro Chiesa – box "Oggi nella liturgia" in home */
(function () {
    'use strict';
    if (!window.Liturgy) return;
    var L = window.Liturgy, CC = window.CC;
    var COLOR_KEYS = { bianco: 'white', rosso: 'red', verde: 'green', viola: 'violet', rosa: 'rose', nero: 'black', oro: 'gold' };
    var DIR = { roman: '', ambrosian: 'ambrosiano/' };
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

/* Versetto del giorno: uno al giorno da assets/data/versetti.json, testo CEI dal file del capitolo */
(function () {
    'use strict';
    var CC = window.CC, box = document.getElementById('verse-box');
    if (!box || !CC) return;
    var ref = null, libro = null;
    function dayIndex(n) {
        var now = new Date(), start = Date.UTC(now.getFullYear(), 0, 0);
        var day = Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - start) / 86400000);
        return (day + now.getFullYear() * 7) % n;
    }
    function render(verses) {
        var a = parseInt(ref.v, 10), z = parseInt(ref.v.split('-')[1] || ref.v, 10);
        var text = verses.filter(function (x) { var n = parseInt(x.n, 10); return n >= a && n <= z; })
            .map(function (x) { return x.t; }).join(' ');
        if (ref.da && text.indexOf(ref.da) > 0) text = text.slice(text.indexOf(ref.da));
        var name = libro ? CC.t(libro, 'nome') : ref.libro;
        var cite = name + ' ' + ref.cap + (CC.lang() === 'en' ? ':' : ',') + ref.v;
        box.querySelector('.verse-text').textContent = '«' + text.replace(/^"|"$/g, '') + '»';
        var link = box.querySelector('.verse-reference');
        link.innerHTML = '<a href="capitolo.html?libro=' + encodeURIComponent(ref.libro) + '&cap=' + ref.cap + '#v' + a + '">' + CC.escape(cite) + '</a>';
    }
    var verses = null;
    Promise.all([CC.fetchJSON('assets/data/versetti.json'), CC.fetchJSON('assets/data/libri.json')]).then(function (r) {
        var list = r[0].versetti;
        ref = list[dayIndex(list.length)];
        r[1].gruppi.forEach(function (g) { g.libri.forEach(function (b) { if (b.id === ref.libro) libro = b; }); });
        return CC.fetchJSON('assets/data/bibbia/' + ref.libro + '-' + ref.cap + '.json');
    }).then(function (d) { verses = d.versetti; render(verses); }).catch(function () { /* resta il versetto scritto nella pagina */ });
    document.addEventListener('languagechange', function () { if (verses) render(verses); });
})();
