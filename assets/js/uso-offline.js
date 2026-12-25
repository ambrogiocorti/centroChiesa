/* Pane e Parola – pagina "Usa senza Internet": scarica sul dispositivo i pacchetti
   elencati in assets/data/offline.json (tools/crea_pacchetti_offline.py).
   I file vanno nella cache "cc-data", la stessa che usa il service worker (sw.js). */
(function () {
    'use strict';
    var CC = window.CC, box = document.getElementById('offline-packs');
    if (!box || !CC) return;
    var DATA = 'cc-data', PARALLEL = 6;
    var TEXT = {
        bibbia: { it: ['La Bibbia completa (CEI)', 'Tutti i 73 libri, capitolo per capitolo, nella traduzione CEI 2008.'],
                  en: ['The complete Bible in Italian (CEI)', 'All 73 books, chapter by chapter, in the Italian CEI 2008 translation.'] },
        'bible-en': { it: ['La Bibbia in inglese', 'La World English Bible (Catholic Edition), usata nella versione inglese del sito.'],
                      en: ['The Bible in English', 'The World English Bible (Catholic Edition), used in the English version of the site.'] },
        commenti: { it: ['Commenti e introduzioni', 'Le spiegazioni dei capitoli per bambini, ragazzi e adulti e le introduzioni ai libri.'],
                    en: ['Commentaries and introductions', 'Chapter commentaries for children, young people and adults, and the introductions to the books.'] },
        liturgia: { it: ['Liturgia dei prossimi 40 giorni', 'Letture, santo del giorno e Liturgia delle Ore, rito romano e ambrosiano. Quando sei online si aggiorna da sola.'],
                    en: ['Liturgy for the next 40 days', 'Readings, saint of the day and Liturgy of the Hours, Roman and Ambrosian rites. It updates itself when you are online.'] },
        messale: { it: ['Il Messale ambrosiano completo', 'Tutti i formulari di Messa dell’anno: tempo, santi, comuni, Messe rituali, votive e dei defunti.'],
                   en: ['The complete Ambrosian Missal', 'All the Mass formularies of the year, in Italian: seasons, saints, commons, ritual, votive and funeral Masses.'] },
        'messale-romano': { it: ['Il Messale romano completo', 'Tutti i formulari di Messa dell’anno (CEI 2020): tempo, santi, comuni, Messe rituali, per varie necessità, votive e dei defunti.'],
                            en: ['The complete Roman Missal', 'All the Mass formularies of the year, in Italian (CEI 2020): seasons, saints, commons, ritual, votive and funeral Masses.'] },
        ricerca: { it: ['Ricerca senza Internet', 'Per cercare parole nella Bibbia e nel sito anche quando sei offline.'],
                   en: ['Search without Internet', 'To search words in the Bible and on the site even when you are offline.'] }
    };
    var en = function () { return CC.lang() === 'en'; };
    var tr = function (it, e) { return en() ? e : it; };
    var packs = [], have = new Set(), busy = {};

    function mb(b) { var m = b / 1e6; return (m < 1 ? m.toFixed(1) : Math.round(m)).toString().replace('.', en() ? '.' : ',') + ' MB'; }
    function path(f) { return new URL(f, location.href).pathname; }
    function getSaved() { try { return JSON.parse(localStorage.getItem('cc-offline-packs') || '[]'); } catch (e) { return []; } }
    function setSaved(id, on) {
        var s = getSaved().filter(function (x) { return x !== id; });
        if (on) s.push(id);
        try { localStorage.setItem('cc-offline-packs', JSON.stringify(s)); } catch (e) { /* */ }
    }
    function count(p) { return p.file.filter(function (f) { return have.has(path(f)); }).length; }

    function unsupported(msg) {
        box.innerHTML = '<p class="offline-note">' + msg + '</p>';
        var all = document.getElementById('offline-all'); if (all) all.hidden = true;
    }

    function refreshHave() {
        return caches.open(DATA).then(function (c) { return c.keys(); }).then(function (reqs) {
            have = new Set(reqs.map(function (r) { return new URL(r.url).pathname; }));
        });
    }

    function render() {
        box.innerHTML = packs.map(function (p) {
            var t = (TEXT[p.id] || {})[en() ? 'en' : 'it'] || [p.id, ''];
            var n = count(p), tot = p.file.length, pct = tot ? Math.round(n / tot * 100) : 0;
            var full = n >= tot, b = busy[p.id];
            if (pct < 3) n = 0; // pochi file già visti (indici, un capitolo): conta come non scaricato
            var state = b ? tr('Scaricamento… ', 'Downloading… ') + Math.round(b.done / b.total * 100) + '%'
                : full ? '✓ ' + tr('Salvato sul dispositivo', 'Saved on this device')
                : n ? tr('Salvato in parte', 'Partly saved') + ' (' + pct + '%)'
                : tr('Non scaricato', 'Not downloaded');
            var bar = b ? Math.round(b.done / b.total * 100) : pct;
            return '<article class="offline-pack' + (full && !b ? ' is-saved' : '') + '" data-id="' + p.id + '">' +
                '<div class="offline-pack-head"><h3>' + CC.escape(t[0]) + '</h3><span class="offline-size">' + mb(p.byte) + '</span></div>' +
                '<p>' + CC.escape(t[1]) + '</p>' +
                '<div class="offline-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + bar + '"><span style="width:' + bar + '%"></span></div>' +
                '<div class="offline-pack-foot"><span class="offline-state" role="status">' + CC.escape(state) + '</span>' +
                '<span class="offline-actions">' + (b ? '<button type="button" class="btn btn-secondary" data-act="stop">' + tr('Ferma', 'Stop') + '</button>'
                    : (full ? '' : '<button type="button" class="btn btn-primary" data-act="get">' + (n ? tr('Completa', 'Finish') : tr('Scarica', 'Download')) + '</button>') +
                      (n ? ' <button type="button" class="btn btn-secondary" data-act="del">' + tr('Rimuovi', 'Remove') + '</button>' : '')) +
                '</span></div>' + (b && b.err ? '<p class="offline-error">' + CC.escape(b.err) + '</p>' : '') +
                '</article>';
        }).join('');
        var used = packs.reduce(function (s, p) { return s + (p.file.length ? p.byte * count(p) / p.file.length : 0); }, 0);
        var st = document.getElementById('offline-storage');
        if (st) st.textContent = tr('Testi scaricati su questo dispositivo: circa ', 'Texts downloaded on this device: about ') + mb(used) + '.';
        var all = document.getElementById('offline-all');
        if (all) {
            var left = packs.filter(function (p) { return count(p) < p.file.length; });
            var size = left.reduce(function (s, p) { return s + p.byte * (1 - count(p) / p.file.length); }, 0);
            all.hidden = !left.length || Object.keys(busy).length > 0;
            all.textContent = tr('Scarica tutto', 'Download everything') + ' (' + mb(size) + ')';
        }
    }

    function download(p) {
        if (busy[p.id]) return Promise.resolve();
        if (!navigator.onLine) { busy[p.id] = { done: 0, total: 1, err: tr('Serve la connessione a Internet per scaricare.', 'You need an Internet connection to download.') }; render(); delete busy[p.id]; return Promise.resolve(); }
        if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
        var todo = p.file.filter(function (f) { return !have.has(path(f)); });
        var b = busy[p.id] = { done: 0, total: todo.length || 1, stop: false, failed: 0 };
        render();
        return caches.open(DATA).then(function (c) {
            var i = 0;
            function worker() {
                if (b.stop || i >= todo.length) return Promise.resolve();
                var f = todo[i++];
                return fetch(f, { cache: 'no-cache', headers: { 'x-cc-offline': '1' } }).then(function (res) {
                    if (!res.ok) throw new Error(res.status);
                    return c.put(new URL(f, location.href).href, res);
                }).then(function () { have.add(path(f)); }, function () { b.failed++; if (!navigator.onLine) b.stop = true; })
                    .then(function () { b.done++; if (b.done % 10 === 0 || b.done === b.total) updateOne(p); return worker(); });
            }
            var ws = [];
            for (var k = 0; k < PARALLEL; k++) ws.push(worker());
            return Promise.all(ws);
        }).then(function () {
            var ok = count(p) >= p.file.length;
            delete busy[p.id];
            if (ok) setSaved(p.id, true);
            if (p.id === 'liturgia' && ok && CC.prefetch) CC.prefetch(true);
            render();
            if (!ok && !b.stop) flash(p, tr('Alcuni file non sono stati scaricati: premi «Completa» per riprovare.', 'Some files were not downloaded: press “Finish” to try again.'));
            else if (!ok && !navigator.onLine) flash(p, tr('Connessione persa: premi «Completa» quando torni online.', 'Connection lost: press “Finish” when you are back online.'));
        }).catch(function (e) {
            delete busy[p.id];
            render();
            flash(p, tr('Il dispositivo non ha abbastanza spazio libero o non permette di salvare.', 'This device has not enough free space or does not allow saving.'));
        });
    }

    function updateOne(p) {
        var el = box.querySelector('[data-id="' + p.id + '"]'), b = busy[p.id];
        if (!el || !b) return;
        var pct = Math.round(b.done / b.total * 100);
        el.querySelector('.offline-bar span').style.width = pct + '%';
        el.querySelector('.offline-bar').setAttribute('aria-valuenow', pct);
        el.querySelector('.offline-state').textContent = tr('Scaricamento… ', 'Downloading… ') + pct + '%';
    }

    function flash(p, msg) {
        var el = box.querySelector('[data-id="' + p.id + '"]');
        if (!el) return;
        var e = document.createElement('p'); e.className = 'offline-error'; e.textContent = msg; el.appendChild(e);
    }

    function remove(p) {
        return caches.open(DATA).then(function (c) {
            return Promise.all(p.file.map(function (f) { return c.delete(new URL(f, location.href).href); }));
        }).then(function () {
            p.file.forEach(function (f) { have.delete(path(f)); });
            setSaved(p.id, false);
            // I giorni più vicini e i dati di base tornano subito disponibili
            if (CC.prefetch) CC.prefetch(true);
            render();
        });
    }

    box.addEventListener('click', function (e) {
        var btn = e.target.closest('button[data-act]');
        if (!btn) return;
        var p = packs.filter(function (x) { return x.id === btn.closest('[data-id]').dataset.id; })[0];
        if (!p) return;
        if (btn.dataset.act === 'get') download(p);
        else if (btn.dataset.act === 'stop' && busy[p.id]) busy[p.id].stop = true;
        else if (btn.dataset.act === 'del') remove(p);
    });
    var allBtn = document.getElementById('offline-all');
    if (allBtn) allBtn.addEventListener('click', function () {
        // Uno alla volta, nell'ordine della pagina
        packs.reduce(function (pr, p) { return pr.then(function () { return count(p) < p.file.length ? download(p) : null; }); }, Promise.resolve());
    });

    if (!('caches' in window) || !('serviceWorker' in navigator)) {
        unsupported(tr('Questo browser non permette di salvare il sito per l’uso offline. Prova con Chrome, Edge, Firefox o Safari aggiornati.',
            'This browser cannot save the site for offline use. Try an up-to-date Chrome, Edge, Firefox or Safari.'));
        return;
    }
    Promise.all([CC.fetchJSON('assets/data/offline.json'), refreshHave()]).then(function (r) {
        var today = new Date(), iso = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
        packs = r[0].pacchetti.map(function (p) {
            if (p.id !== 'liturgia') return p;
            // I giorni già passati non servono: si tolgono dall'elenco (e dal peso)
            var keep = p.file.filter(function (f) { var m = /(\d{4}-\d{2}-\d{2})\.json$/.exec(f); return !m || m[1] >= iso; });
            return { id: p.id, file: keep, byte: Math.round(p.byte * keep.length / Math.max(1, p.file.length)) };
        });
        // Se la lingua è l'inglese, la Bibbia inglese va per prima
        if (en()) packs.sort(function (a, b) { return (b.id === 'bible-en') - (a.id === 'bible-en'); });
        render();
    }).catch(function () {
        unsupported(tr('Non è stato possibile leggere l’elenco dei contenuti. Apri questa pagina quando sei online.',
            'Could not read the list of contents. Open this page when you are online.'));
    });
    document.addEventListener('languagechange', render);
    window.addEventListener('online', render);
    window.addEventListener('offline', render);
})();
