/* Glossario: le voci si gestiscono dal pannello admin (assets/data/glossario.json).
   Se il file non si carica restano le voci scritte nell'HTML. */
(function () {
    'use strict';
    var grid = document.getElementById('glossary-grid');
    if (!grid || !window.CC) return;
    var data = null;
    function render(d) {
        var voci = (d && d.voci) || [];
        if (!voci.length) return;
        var en = CC.lang() === 'en';
        voci = voci.slice().sort(function (a, b) { return CC.t(a, 'termine').localeCompare(CC.t(b, 'termine'), en ? 'en' : 'it'); });
        grid.innerHTML = voci.map(function (v) {
            return '<article><h3>' + CC.escape(CC.t(v, 'termine')) + '</h3><p>' + CC.escape(CC.t(v, 'definizione')) + '</p></article>';
        }).join('');
    }
    CC.fetchJSON('assets/data/glossario.json').then(function (d) { data = d; render(d); }).catch(function () { /* restano le voci statiche */ });
    document.addEventListener('languagechange', function () { if (data) render(data); });
})();
