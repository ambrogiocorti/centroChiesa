/* Centro Chiesa – schede di dettaglio (dettaglio-chiesa.html?id=pope) */
(function () {
    'use strict';
    var CC = window.CC;
    var id = CC.param('id');
    var db = null;

    function render() {
        if (!db) return;
        var en = CC.lang() === 'en';
        var item = db[id];
        var title = document.getElementById('detail-title');
        var desc = document.getElementById('detail-desc');
        var curBox = document.getElementById('detail-curiosity-box');
        var listBox = document.getElementById('detail-list-box');
        if (!item) {
            title.textContent = en ? 'Page not found' : 'Scheda non trovata';
            desc.innerHTML = '<p>' + (en ? 'Go back to the ' : 'Torna alla ') + '<a href="chiesa.html#mappa">' + (en ? 'map of the Church' : 'mappa della Chiesa') + '</a>.</p>';
            curBox.hidden = true; listBox.hidden = true;
            return;
        }
        document.title = item.titolo + ' – Centro Chiesa';
        title.textContent = item.titolo;
        var html = '<p class="breadcrumb"><a href="chiesa.html#mappa">' + (en ? 'Church' : 'Chiesa') + '</a> › ' + CC.escape(item.sezione) + '</p>';
        html += item.descrizione.map(function (p) { return '<p>' + CC.escape(p) + '</p>'; }).join('');
        desc.innerHTML = html;

        curBox.hidden = !item.curiosita;
        document.getElementById('detail-curiosity').textContent = item.curiosita || '';

        listBox.hidden = !(item.elenco && item.elenco.length);
        document.getElementById('detail-list').innerHTML = (item.elenco || []).map(function (x) {
            return '<li>' + CC.escape(x) + '</li>';
        }).join('');

        var art = document.getElementById('chapter-content');
        var extra = document.getElementById('detail-extra');
        if (!extra) { extra = document.createElement('div'); extra.id = 'detail-extra'; art.appendChild(extra); }
        var x = '';
        if (item.correlati && item.correlati.length) {
            x += '<h3 style="margin-top:2.5rem">' + (en ? 'See also' : 'Vedi anche') + '</h3><div class="directory-links">' +
                item.correlati.filter(function (r) { return db[r]; }).map(function (r) {
                    return '<a href="dettaglio-chiesa.html?id=' + r + '">' + CC.escape(db[r].titolo) + '</a>';
                }).join('') + '</div>';
        }
        if (item.fonti) x += '<div class="sources"><p><strong>' + (en ? 'Sources: ' : 'Fonti: ') + '</strong>' + CC.escape(item.fonti) + '</p></div>';
        extra.innerHTML = x;
    }

    document.addEventListener('languagechange', render);
    CC.fetchJSON('assets/data/chiesa.json').then(function (d) { db = d; render(); }).catch(function () {
        document.getElementById('detail-desc').innerHTML = '<p class="notice">Impossibile caricare la scheda. Riprova più tardi.</p>';
    });
})();
