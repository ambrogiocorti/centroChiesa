/* "Riprendi da dove eri": mostra l'ultimo capitolo letto (salvato da chapter-loader.js)
   nella scheda #resume-card di Home e Bibbia. */
(function () {
    'use strict';
    var CC = window.CC, card = document.getElementById('resume-card');
    if (!card || !CC) return;
    var last = null, libri = null;
    try { last = JSON.parse(localStorage.getItem('lastRead') || 'null'); } catch (e) { /* */ }
    if (!last || !last.libro) return;
    function render() {
        var b = null;
        libri.gruppi.forEach(function (g) { g.libri.forEach(function (x) { if (x.id === last.libro) b = x; }); });
        if (!b) return;
        var en = CC.lang() === 'en';
        document.getElementById('resume-title').textContent = CC.t(b, 'nome') + ' ' + last.cap;
        var next = last.cap < b.capitoli ? last.cap + 1 : null;
        var link = document.getElementById('resume-link');
        link.href = 'capitolo.html?libro=' + encodeURIComponent(b.id) + '&cap=' + last.cap;
        var nx = document.getElementById('resume-next');
        if (nx) { nx.hidden = !next; if (next) { nx.href = 'capitolo.html?libro=' + encodeURIComponent(b.id) + '&cap=' + next; nx.textContent = (en ? 'Chapter ' : 'Capitolo ') + next + ' →'; } }
        card.hidden = false;
    }
    CC.fetchJSON('assets/data/libri.json').then(function (d) { libri = d; render(); }).catch(function () {});
    document.addEventListener('languagechange', function () { if (libri) render(); });
})();
