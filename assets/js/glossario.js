/* Glossario: le voci si gestiscono dal pannello admin (assets/data/glossario.json).
   Se il file non si carica restano le voci scritte nell'HTML. */
(function () {
    'use strict';
    var grid = document.getElementById('glossary-grid');
    if (!grid || !window.CC) return;
    CC.fetchJSON('assets/data/glossario.json').then(function (d) {
        var voci = (d && d.voci) || [];
        if (!voci.length) return;
        voci = voci.slice().sort(function (a, b) { return a.termine.localeCompare(b.termine, 'it'); });
        grid.innerHTML = voci.map(function (v) {
            return '<article><h3>' + CC.escape(v.termine) + '</h3><p>' + CC.escape(v.definizione) + '</p></article>';
        }).join('');
    }).catch(function () { /* restano le voci statiche */ });
})();
