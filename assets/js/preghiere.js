/* Centro Chiesa – pagina Preghiere (dati: assets/data/preghiere.json) */
(function () {
    'use strict';
    var CC = window.CC, data = null, current = null;
    function en() { return CC.lang() === 'en'; }
    function esc(s) { return CC.escape(s); }
    var DAYS_IT = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
    var DAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

    function renderPrayers() {
        var nav = document.getElementById('prayer-nav');
        nav.innerHTML = data.categorie.map(function (c) {
            return '<a href="#cat-' + c.id + '">' + esc(CC.t(c, 'n')) + '</a>';
        }).join('') + '<a href="#rosario">' + (en() ? 'The Rosary' : 'Il Rosario') + '</a>';
        document.getElementById('prayer-list').innerHTML = data.categorie.map(function (c) {
            var items = data.preghiere.filter(function (p) { return p.cat === c.id; });
            return '<section class="prayer-group" id="cat-' + c.id + '"><h2>' + esc(CC.t(c, 'n')) + '</h2><div class="prayer-grid">' +
                items.map(function (p) {
                    var t = en() ? p.t_en : p.t;
                    var nota = en() ? p.nota_en : p.nota;
                    return '<article class="prayer-card tool-card" id="' + p.id + '"><h3>' + esc(CC.t(p, 'n')) + '</h3>' +
                        t.map(function (x) { return '<p>' + esc(x) + '</p>'; }).join('') +
                        (nota ? '<p class="prayer-note">' + esc(nota) + '</p>' : '') + '</article>';
                }).join('') + '</div></section>';
        }).join('');
    }

    function renderRosary() {
        var r = data.rosario;
        document.getElementById('rosary-steps').innerHTML = r.passi.map(function (p) { return '<li>' + esc(en() ? p[1] : p[0]) + '</li>'; }).join('');
        var today = new Date().getDay();
        if (!current) current = r.misteri.filter(function (m) { return m.giorni.indexOf(today) !== -1; })[0].id;
        var tabs = document.getElementById('rosary-tabs');
        tabs.innerHTML = r.misteri.map(function (m) {
            var isToday = m.giorni.indexOf(today) !== -1;
            return '<button type="button" role="tab" data-id="' + m.id + '" aria-selected="' + (m.id === current) + '" class="' + (m.id === current ? 'active' : '') + '">' +
                esc(CC.t(m, 'n')) + (isToday ? ' · ' + (en() ? 'today' : 'oggi') : '') + '</button>';
        }).join('');
        var m = r.misteri.filter(function (x) { return x.id === current; })[0];
        var days = m.giorni.map(function (g) { return en() ? DAYS_EN[g] : DAYS_IT[g]; }).join(en() ? ' and ' : ' e ');
        document.getElementById('rosary-note').textContent = (en() ? 'Prayed on ' : 'Si pregano il ') + days + '. ' + (en() ? r.nota_en : r.nota);
        document.getElementById('mystery-list').innerHTML = m.m.map(function (x) {
            return '<li><strong>' + esc(CC.t(x, 'n')) + '</strong> <a href="capitolo.html?libro=' + encodeURIComponent(x.libro) + '&cap=' + x.cap + '#v' + parseInt(x.v, 10) + '">' + esc(x.rif) + '</a></li>';
        }).join('');
    }
    function render() { renderPrayers(); renderRosary(); }

    document.getElementById('rosary-tabs').addEventListener('click', function (e) {
        var b = e.target.closest('button[data-id]');
        if (!b) return;
        current = b.getAttribute('data-id');
        renderRosary();
        var sel = document.querySelector('#rosary-tabs button[data-id="' + current + '"]');
        if (sel) sel.focus();
    });
    CC.fetchJSON('assets/data/preghiere.json').then(function (d) {
        data = d; render();
        if (location.hash) { var t = document.querySelector(location.hash); if (t) t.scrollIntoView(); }
    }).catch(function () {
        document.getElementById('prayer-list').innerHTML = '<p class="notice">' + (CC.lang() === 'en' ? 'Could not load the prayers.' : 'Impossibile caricare le preghiere.') + '</p>';
    });
    document.addEventListener('languagechange', function () { if (data) render(); });
})();
