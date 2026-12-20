/* Pane e Parola – La Messa ambrosiana (messa.html?data=AAAA-MM-GG&vista=fedele&pe=pe3)
   Testo: assets/data/messale/ordinario.json (tools/importa_messale.py, dal Messale Ambrosiano II ed. 2024).
   Spiegazioni e note per ruolo: assets/data/messale/guida.json (testi nostri, non del Messale).
   Parti proprie del giorno: assets/data/liturgia/ambrosiano/AAAA-MM-GG.json (tools/importa_ambrosiano.py). */
(function () {
    'use strict';
    var CC = window.CC, L = window.Liturgy, esc = CC.escape;
    var input = document.getElementById('date-input');
    var box = document.getElementById('mass-text');
    var ORDER = ['introduzione', 'parola', 'eucaristica', 'prefazio', 'PE', 'comunione', 'conclusione'];
    var PARTI_MESSA = { introduzione: 'Riti di introduzione', parola: 'Liturgia della Parola', eucaristica: 'Liturgia eucaristica', prefazio: 'Liturgia eucaristica', comunione: 'Riti di comunione', conclusione: 'Riti di conclusione' };
    var CHI = { popolo: 'Popolo', tutti: 'Tutti', diacono: 'Diacono', lettore: 'Lettore', salmista: 'Salmista', ministro: 'Ministro', concelebranti: 'Concelebranti', sacerdote: 'Sacerdote' };
    var CEL = { CP: 'Celebrante principale', CC: 'Tutti i concelebranti', '1C': 'Un concelebrante', '2C': 'Un concelebrante', '3C': 'Un concelebrante', '4C': 'Un concelebrante' };
    var ROLE_RX = {
        diacono: /diacon/i,
        lettore: /lettor|salmist|ambone/i,
        ministranti: /ministr|accolit|turibol|incens|candel|ceri\b|croce|corporale|calice|campanell|ampoll/i
    };
    var ordinario = null, guida = null, proprio = null, partsById = {};
    var view = CC.param('vista') || localStorage.getItem('cc-mass-view') || 'fedele';
    var pe = CC.param('pe') || localStorage.getItem('cc-mass-pe') || 'pe3';
    function onlyMineFor(v) { var x = localStorage.getItem('cc-mass-only-' + v); return x === null ? v === 'ministranti' : x === '1'; }
    var onlyMine = onlyMineFor(view);
    var scale = parseFloat(localStorage.getItem('cc-hours-scale') || '1') || 1;

    function en() { return CC.lang() === 'en'; }
    function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
    function getJSON(u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
    function lines(t) { return esc(t).replace(/\n/g, '<br>'); }
    function norm(s) { return (s || '').toLowerCase().replace(/[’']/g, '’').replace(/\s+/g, ' ').trim(); }
    function sentence(s) {
        if (!s || s !== s.toUpperCase()) return s;
        var small = ['di', 'del', 'della', 'dei', 'delle', 'e', 'nella', 'nel', 'a', 'in', 'per', 'dopo'];
        return s.toLowerCase().split(' ').map(function (w, i) {
            if (/^[ivxl]+$/.test(w)) return w.toUpperCase();
            if (i > 0 && small.indexOf(w) !== -1) return w;
            return w.charAt(0).toUpperCase() + w.slice(1);
        }).join(' ');
    }

    function updateUrl() {
        var u = new URL(location.href);
        u.searchParams.set('data', input.value);
        u.searchParams.set('vista', view);
        if (pe !== 'pe3') u.searchParams.set('pe', pe); else u.searchParams.delete('pe');
        history.replaceState(null, '', u);
    }

    /* ---------- Struttura: parti del Messale divise nei momenti della Messa ---------- */
    function sequence() {
        var seq = [];
        ORDER.forEach(function (pid) {
            var p = pid === 'PE' ? partsById[pe] : partsById[pid];
            if (!p) return;
            seq.push({ part: p, pe: pid === 'PE' });
        });
        return seq;
    }

    // Restituisce un elenco di momenti; ogni momento ha i suoi blocchi del Messale
    function moments() {
        var list = [], cur = null, pending = guida.momenti.slice();
        sequence().forEach(function (s) {
            var partLabel = s.pe ? s.part.titolo : PARTI_MESSA[s.part.id];
            s.part.blocchi.forEach(function (b, i) {
                var hit = null;
                for (var k = 0; k < pending.length; k++) {
                    var m = pending[k], mt = m.match;
                    var partOk = m.parte === s.part.id || (m.parte === 'pe' && s.pe);
                    if (!partOk) continue;
                    if ((mt.pe && i === 0) || (mt.r && b.k === 'r' && b.t.indexOf(mt.r) !== -1)) { hit = m; pending.splice(k, 1); break; }
                }
                if (hit || !cur) {
                    cur = { m: hit || { id: 'inizio-' + s.part.id, titolo: s.part.titolo }, parte: partLabel, blocchi: [], proprio: [] };
                    list.push(cur);
                }
                cur.blocchi.push(b);
            });
        });
        // Parti proprie del giorno: ognuna al suo momento, quelle non riconosciute dopo l'ultima riconosciuta
        if (proprio && proprio.sezioni) {
            var at = list[0];
            proprio.sezioni.forEach(function (sz) {
                var t = norm(sz.titolo);
                var found = list.filter(function (x) {
                    return (x.m.proprio || []).some(function (p) { return t.indexOf(norm(p)) === 0; });
                })[0];
                if (found) at = found;
                at.proprio.push(sz);
            });
        }
        return list;
    }

    /* ---------- Rendering dei blocchi ---------- */

    function blockHtml(b, cls) {
        cls = cls || '';
        if (b.k === 'r') return '<p class="rubric-line mass-rub ' + cls + '">' + esc(b.t) + '</p>';
        if (b.k === 'h') return '<h4 class="mass-h ' + cls + '">' + esc(sentence(b.t)) + '</h4>';
        if (b.k === 'sep') return '<hr class="mass-sep">';
        var who = b.chi || 'sacerdote';
        var label = '';
        if (who !== 'sacerdote') label = '<span class="mass-who mass-who-' + who + '">' + (who === 'popolo' ? '℟' : CHI[who] || who) + '</span> ';
        if (b.cel) label = '<abbr class="mass-cel" title="' + esc(CEL[b.cel] || b.cel) + '">' + esc(b.cel) + '</abbr> ' + label;
        if (b.lab) label += '<span class="mass-lab">' + esc(b.lab) + '</span> ';
        var c = 'mass-x mass-x-' + who + (b.st === 'resp' ? ' mass-resp' : '') + (b.sv ? ' mass-quiet' : '') + ' ' + cls;
        return '<p class="' + c + '">' + label + (b.sv ? '<span class="mass-sv">sottovoce</span> ' : '') + lines(b.t) + '</p>';
    }

    // Vista "Fedele" e "Voce guida": solo le parti del popolo, con la battuta che le precede
    function peopleHtml(blocchi, seen) {
        var out = [], prevRub = null, lastX = null;
        blocchi.forEach(function (b) {
            if (b.k === 'r') { prevRub = b; return; }
            if (b.k !== 'x') return;
            var mine = b.chi === 'popolo' || b.chi === 'tutti';
            if (mine && !b.lat) {
                var key = norm(b.t);
                if (!seen[key]) {
                    seen[key] = true;
                    if (lastX && !lastX.sv && lastX.t.length < 260 && !seen['cue:' + norm(lastX.t)]) {
                        seen['cue:' + norm(lastX.t)] = true;
                        out.push('<p class="mass-cue">' + (lastX.chi && lastX.chi !== 'sacerdote' ? esc(CHI[lastX.chi] || '') + ': ' : '') + lines(lastX.t) + '</p>');
                    }
                    out.push(blockHtml(b));
                }
            }
            lastX = mine ? null : b;
            prevRub = null;
        });
        return out.join('');
    }

    // Diacono, lettore, ministranti: tutto il testo, con evidenziate le proprie parti
    function roleHtml(blocchi, role) {
        var rx = ROLE_RX[role];
        return blocchi.map(function (b) {
            var mine = (b.k === 'x' && (b.chi === role || (role === 'lettore' && b.chi === 'salmista'))) || (b.k === 'r' && rx && rx.test(b.t));
            if (onlyMine && !mine) return '';
            return blockHtml(b, mine ? 'mass-mine' : (role === 'ministranti' || role === 'lettore' ? 'mass-dim' : ''));
        }).join('');
    }

    // Nei testi del giorno i versi sono separati da righe vuote: se sono brevi li tengo in una strofa
    function properText(t) {
        var parts = t.split(/\n{2,}/);
        var short = parts.filter(function (p) { return p.length < 90; }).length;
        if (parts.length > 2 && short / parts.length > 0.6) return '<p>' + parts.map(function (p) { return lines(p); }).join('<br>') + '</p>';
        return parts.map(function (p) { return '<p>' + lines(p) + '</p>'; }).join('');
    }

    function properHtml(list, open) {
        if (!list.length) return '';
        return list.map(function (s) {
            var head = '<span class="mass-proper-tag">Oggi</span> ' + esc(s.titolo) + (s.rif ? ' <span class="reading-ref">' + esc(s.rif) + '</span>' : '');
            var body = (s.sottotitolo ? '<p class="reading-sub">' + esc(s.sottotitolo) + '</p>' : '') +
                properText(s.testo);
            return '<details class="mass-proper"' + (open ? ' open' : '') + '><summary>' + head + '</summary><div class="mass-proper-body">' + body + '</div></details>';
        }).join('');
    }

    // Dove inserire le parti del giorno: dopo la rubrica indicata in guida.json ("dopo"), altrimenti dopo la prima
    function cutIndex(x) {
        if (!x.proprio.length) return 0;
        var d = x.m.dopo;
        if (d) for (var i = 0; i < x.blocchi.length; i++) if (x.blocchi[i].k === 'r' && x.blocchi[i].t.indexOf(d) !== -1) return i + 1;
        return x.blocchi.length && x.blocchi[0].k === 'r' ? 1 : 0;
    }

    var NOTE_TITLE = { capire: 'Che cosa succede', guida: 'Voce guida', ministranti: 'Ministranti', lettore: 'Lettore' };
    function noteHtml(m, key) {
        if (!m[key]) return '';
        return '<div class="mass-note mass-note-' + key + '"><p class="mass-note-title">' + NOTE_TITLE[key] + '</p><p>' + esc(m[key]) + '</p></div>';
    }

    var LETTORE_MOMENTI = ['lettura', 'salmo', 'epistola', 'alleluia', 'vangelo', 'preghiera-fedeli', 'conclusione-parola'];

    function render() {
        if (!ordinario || !guida) return;
        var list = moments(), html = [], toc = [], lastParte = null;
        list.forEach(function (x, n) {
            var m = x.m, id = 'm-' + m.id;
            if (x.parte !== lastParte) { html.push('<h2 class="mass-part">' + esc(x.parte) + '</h2>'); lastParte = x.parte; }
            var body = '';
            var cut = cutIndex(x);
            if (view === 'celebrante') {
                body = x.blocchi.slice(0, cut).map(function (b) { return blockHtml(b); }).join('') + properHtml(x.proprio, true) +
                    x.blocchi.slice(cut).map(function (b) { return blockHtml(b); }).join('');
            } else if (view === 'diacono') {
                body = roleHtml(x.blocchi.slice(0, cut), 'diacono') + properHtml(x.proprio, false) + roleHtml(x.blocchi.slice(cut), 'diacono');
            } else if (view === 'lettore') {
                var lect = LETTORE_MOMENTI.indexOf(m.id) !== -1;
                body = noteHtml(m, 'lettore') + (lect ? properHtml(x.proprio.filter(function (s) { return s.rif; }), true) + roleHtml(x.blocchi, 'lettore') : '');
            } else if (view === 'ministranti') {
                body = noteHtml(m, 'ministranti') + roleHtml(x.blocchi, 'ministranti');
            } else if (view === 'capire') {
                body = noteHtml(m, 'capire');
            } else { // fedele, guida
                body = (view === 'guida' ? noteHtml(m, 'guida') : '') + properHtml(x.proprio, false) + peopleHtml(x.blocchi, {});
            }
            if (!m.postura && !body.replace(/<[^>]+>/g, '').trim()) return;
            toc.push('<a href="#' + id + '">' + esc(m.titolo) + '</a>');
            html.push('<section class="mass-moment" id="' + id + '"><h3 class="mass-moment-title">' + esc(m.titolo) +
                (m.postura ? ' <span class="mass-posture">' + esc(m.postura) + '</span>' : '') + '</h3>' + body + '</section>');
        });
        box.style.setProperty('--hours-scale', scale);
        box.innerHTML = html.join('');
        var wide = window.matchMedia('(min-width: 861px)').matches;
        document.getElementById('mass-toc').innerHTML = '<details' + (wide ? ' open' : '') + '><summary class="mass-toc-title">Momenti della Messa</summary><div class="mass-toc-list">' + toc.join('') + '</div></details>';
        renderOptions();
    }

    /* ---------- Controlli ---------- */
    function renderViews() {
        var v = document.getElementById('mass-views');
        v.innerHTML = guida.viste.map(function (x) {
            var sel = x.id === view;
            return '<button type="button" role="tab" data-vista="' + x.id + '" aria-selected="' + sel + '"' + (sel ? '' : ' tabindex="-1"') + '>' + esc(x.nome) + '</button>';
        }).join('');
        var cur = guida.viste.filter(function (x) { return x.id === view; })[0] || guida.viste[0];
        document.getElementById('mass-view-desc').textContent = cur.desc;
    }
    function renderOptions() {
        var o = document.getElementById('mass-options'), h = '';
        if (view === 'celebrante' || view === 'diacono') {
            h += '<label class="mass-opt">Preghiera eucaristica <select id="pe-select">' + ordinario.parti.filter(function (p) { return p.gruppo === 'pe'; }).map(function (p) {
                return '<option value="' + p.id + '"' + (p.id === pe ? ' selected' : '') + '>' + esc(p.titolo.replace('Preghiera eucaristica ', '')) + '</option>';
            }).join('') + '</select></label>';
        }
        if (view === 'diacono' || view === 'lettore' || view === 'ministranti') {
            h += '<label class="mass-opt"><input type="checkbox" id="only-mine"' + (onlyMine ? ' checked' : '') + '> Solo le mie parti</label>';
        }
        if (view === 'celebrante') {
            h += '<a class="btn btn-secondary mass-appx-link" href="#appendice">Appendice: aspersione e benedizioni solenni</a>';
        }
        o.innerHTML = h;
        if (view === 'celebrante') appendix();
    }
    function appendix() {
        var h = '<h2 class="mass-part" id="appendice">Appendice</h2>';
        ['aspersione', 'benedizioni'].forEach(function (id) {
            var p = partsById[id];
            if (p) h += '<details class="mass-appx"><summary>' + esc(p.titolo) + '</summary>' + p.blocchi.map(function (b) { return blockHtml(b); }).join('') + '</details>';
        });
        box.insertAdjacentHTML('beforeend', h);
    }

    function renderSummary(day) {
        var date = new Date(day + 'T12:00:00');
        var label = date.toLocaleDateString(en() ? 'en-GB' : 'it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
        label = label.charAt(0).toUpperCase() + label.slice(1);
        var calc = L.forDate(day, 'ambrosian'), c = calc.colorInfo;
        var title = proprio && proprio.titolo ? sentence(proprio.titolo) : (calc.celebration || calc.season);
        var note = proprio ? 'Le parti proprie di questo giorno (antifone, orazioni e letture) sono inserite al loro posto, segnate con «Oggi».'
            : 'Le parti proprie di questo giorno non sono ancora disponibili: qui trovi il Rito della Messa comune a tutti i giorni.';
        document.getElementById('mass-summary').innerHTML =
            '<div class="today-card"><div class="today-swatch" style="background:' + c.hex + '"></div><div>' +
            '<p class="eyebrow" style="margin-bottom:0.2rem">' + esc(label) + ' · Rito ambrosiano</p>' +
            '<h2 class="day-title">' + esc(title) + '</h2><p>' + esc(note) + '</p></div>' +
            '<a class="btn btn-secondary" href="giorno.html?data=' + day + '">Letture del giorno</a></div>';
    }

    function loadDay() {
        var day = input.value;
        updateUrl();
        proprio = null;
        getJSON('assets/data/liturgia/ambrosiano/' + day + '.json').then(function (d) { proprio = d; }).catch(function () {})
            .then(function () { renderSummary(day); render(); });
    }
    function shift(n) {
        var d = new Date(input.value + 'T12:00:00');
        d.setDate(d.getDate() + n);
        input.value = iso(d);
        loadDay();
    }

    document.getElementById('mass-views').addEventListener('click', function (e) {
        var b = e.target.closest('button[data-vista]');
        if (!b) return;
        view = b.dataset.vista;
        onlyMine = onlyMineFor(view);
        localStorage.setItem('cc-mass-view', view);
        renderViews(); updateUrl(); render();
    });
    document.getElementById('mass-views').addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        var ids = guida.viste.map(function (x) { return x.id; });
        var i = ids.indexOf(view) + (e.key === 'ArrowRight' ? 1 : -1);
        view = ids[(i + ids.length) % ids.length];
        onlyMine = onlyMineFor(view);
        localStorage.setItem('cc-mass-view', view);
        renderViews(); updateUrl(); render();
        var b = this.querySelector('[data-vista="' + view + '"]'); if (b) b.focus();
    });
    document.getElementById('mass-options').addEventListener('change', function (e) {
        if (e.target.id === 'pe-select') { pe = e.target.value; localStorage.setItem('cc-mass-pe', pe); updateUrl(); render(); }
        if (e.target.id === 'only-mine') { onlyMine = e.target.checked; localStorage.setItem('cc-mass-only-' + view, onlyMine ? '1' : '0'); render(); }
    });
    function setScale(d) {
        scale = Math.min(1.6, Math.max(0.8, Math.round((scale + d) * 10) / 10));
        localStorage.setItem('cc-hours-scale', String(scale));
        box.style.setProperty('--hours-scale', scale);
    }
    document.getElementById('size-up').addEventListener('click', function () { setScale(0.1); });
    document.getElementById('size-down').addEventListener('click', function () { setScale(-0.1); });
    document.getElementById('day-prev').addEventListener('click', function () { shift(-1); });
    document.getElementById('day-next').addEventListener('click', function () { shift(1); });
    document.getElementById('day-today').addEventListener('click', function () { input.value = iso(new Date()); loadDay(); });
    input.addEventListener('change', loadDay);

    var p = CC.param('data');
    input.value = /^\d{4}-\d{2}-\d{2}$/.test(p || '') ? p : iso(new Date());

    Promise.all([getJSON('assets/data/messale/ordinario.json'), getJSON('assets/data/messale/guida.json')]).then(function (r) {
        ordinario = r[0]; guida = r[1];
        ordinario.parti.forEach(function (x) { partsById[x.id] = x; });
        if (!partsById[pe]) pe = 'pe3';
        if (!guida.viste.some(function (x) { return x.id === view; })) view = 'fedele';
        document.getElementById('mass-source').textContent = 'Testo del Rito della Messa: ' + ordinario.fonte + '. Le spiegazioni e le indicazioni per i ruoli sono di Pane e Parola, ricavate dall’Ordinamento del Messale Ambrosiano. Le parti proprie del giorno vengono da chiesadimilano.it.';
        renderViews();
        loadDay();
    }).catch(function () {
        box.innerHTML = '<p class="notice">Non è stato possibile caricare il Messale. Controlla la connessione e riprova.</p>';
    });
})();
