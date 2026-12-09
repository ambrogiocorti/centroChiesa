/* Glossario: le voci si gestiscono dal pannello admin (assets/data/glossario.json).
   - Nella pagina Chiesa (#glossary-grid con data-limit) mostra solo alcune voci.
   - In glossario.html (data-full) mostra tutte le voci, divise per lettera, con un filtro.
   Se il file non si carica restano le voci scritte nell'HTML. */
(function () {
    'use strict';
    var grid = document.getElementById('glossary-grid');
    if (!grid || !window.CC) return;
    var full = grid.hasAttribute('data-full');
    var limit = +grid.getAttribute('data-limit') || 0;
    var filter = document.getElementById('glossary-filter');
    var lettersNav = document.getElementById('glossary-letters');
    var data = null;

    function fold(s) { return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
    function card(v) {
        return '<article id="voce-' + fold(CC.t(v, 'termine')).replace(/[^a-z0-9]+/g, '-') + '"><h3>' + CC.escape(CC.t(v, 'termine')) + '</h3><p>' + CC.escape(CC.t(v, 'definizione')) + '</p></article>';
    }
    function render() {
        var voci = (data && data.voci) || [];
        if (!voci.length) return;
        var en = CC.lang() === 'en';
        voci = voci.slice().sort(function (a, b) { return CC.t(a, 'termine').localeCompare(CC.t(b, 'termine'), en ? 'en' : 'it'); });
        if (!full) {
            if (limit) voci = voci.filter(function (v, i) { return i % Math.ceil(voci.length / limit) === 0; }).slice(0, limit);
            grid.innerHTML = voci.map(card).join('');
            return;
        }
        var q = filter ? fold(filter.value.trim()) : '';
        if (q) voci = voci.filter(function (v) { return fold(CC.t(v, 'termine') + ' ' + CC.t(v, 'definizione')).indexOf(q) !== -1; });
        var groups = {}, order = [];
        voci.forEach(function (v) {
            var l = fold(CC.t(v, 'termine')).charAt(0).toUpperCase();
            if (!groups[l]) { groups[l] = []; order.push(l); }
            groups[l].push(v);
        });
        if (!voci.length) { grid.innerHTML = '<p class="notice">' + (en ? 'No word found.' : 'Nessuna parola trovata.') + '</p>'; }
        else grid.innerHTML = order.map(function (l) {
            return '<h2 class="glossary-letter" id="lettera-' + l + '">' + l + '</h2>' + groups[l].map(card).join('');
        }).join('');
        if (lettersNav) lettersNav.innerHTML = order.map(function (l) { return '<a href="#lettera-' + l + '">' + l + '</a>'; }).join('');
    }
    if (filter) filter.addEventListener('input', render);
    CC.fetchJSON('assets/data/glossario.json').then(function (d) {
        data = d; render();
        if (location.hash) { var el = document.getElementById(location.hash.slice(1)); if (el) el.scrollIntoView(); }
    }).catch(function () { /* restano le voci statiche */ });
    document.addEventListener('languagechange', function () { if (data) render(); });
})();
