/* Pane e Parola – La Messa ambrosiana (messa.html?data=AAAA-MM-GG&vista=fedele&pe=pe3)
   Testo: assets/data/messale/ordinario.json (tools/importa_messale.py, dal Messale Ambrosiano II ed. 2024).
   Spiegazioni e note per ruolo: assets/data/messale/guida.json (testi nostri, non del Messale).
   Parti proprie: formulari del Messale in assets/data/messale/proprio/ (tools/importa_proprio_messale.py),
   scelti per il giorno con formularioDelGiorno(); letture (e testi del giorno) da
   assets/data/liturgia/ambrosiano/AAAA-MM-GG.json (tools/importa_ambrosiano.py).
   Parametro ?f=<id> per scegliere un altro formulario (santo, comune, Messa votiva, rituale, defunti). */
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
    var sezioni = [], pre = [], indice = null, formFiles = {}, formulario = null, formId = CC.param('f') || null, candidati = [], autoId = null;
    var MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
    var GIORNI = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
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
        if (formId) u.searchParams.set('f', formId); else u.searchParams.delete('f');
        history.replaceState(null, '', u);
    }


    /* ---------- Formulari del Messale: quale Messa per quale giorno ---------- */
    function nt(s) {
        return (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .replace(/[’']/g, ' ').replace(/[«»“”"().,;:–\-]/g, ' ').replace(/\s+/g, ' ').trim();
    }
    var STOP = { di: 1, del: 1, della: 1, dell: 1, e: 1, ed: 1, il: 1, la: 1, l: 1, nella: 1, nel: 1, dei: 1, delle: 1, detta: 1, a: 1, in: 1 };
    function toks(s) { return nt(s).split(' ').filter(function (w) { return w && !STOP[w]; }); }
    function sim(a, b) {
        var A = toks(a), B = toks(b);
        if (!A.length || !B.length) return 0;
        var inter = A.filter(function (w) { return B.indexOf(w) !== -1; }).length;
        return (inter / A.length + inter / B.length) / 2;
    }
    function fullTitle(e) { return e.titolo + (e.sotto ? ' ' + e.sotto : ''); }
    function byId(id) { return indice && indice.formulari.filter(function (e) { return e.id === id; })[0]; }
    var ROMANI = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV'];

    // Titolo liturgico calcolato (quando chiesadimilano.it non ha ancora il giorno), con i nomi del Messale
    function computedTitle(day) {
        var clean = function (c) { return (c || '').split(' – ')[0].replace(/\s*\(.*\)$/, ''); };
        var c = L.forDate(day, 'ambrosian');
        var d = new Date(day + 'T12:00:00'), wd = d.getDay();
        var W = GIORNI[wd].charAt(0).toUpperCase() + GIORNI[wd].slice(1);
        var E = L.easter(d.getFullYear()), dE = Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - E.getTime()) / 86400000);
        var EASTER = { '-7': 'Domenica delle Palme', '-3': 'Giovedì della settimana Autentica', '-2': 'Venerdì Santo Celebrazione della Passione del Signore',
            '-1': 'Veglia Pasquale nella notte Santa', 0: 'Domenica di Pasqua nella Risurrezione del Signore Messa nel giorno', 6: 'Sabato in Albis Depositis Messa nel giorno',
            7: 'Domenica in Albis Depositis', 39: 'Ascensione del Signore Messa nel giorno', 42: 'Domenica dopo l’Ascensione VII di Pasqua', 49: 'Domenica di Pentecoste Messa nel giorno' };
        if (EASTER[dE]) return EASTER[dE];
        if (dE > -7 && dE < -3) return W + ' della settimana Autentica';
        if (dE > 0 && dE < 6) return W + ' in Albis Messa nel giorno';
        if (dE > 7 && dE < 14) return W + ' della II settimana di Pasqua';
        if (dE === 40 || dE === 41) return W + ' dopo l’Ascensione';
        if (dE > 42 && dE < 49) return W + ' della VII settimana di Pasqua';
        if (dE > 49 && dE < 56) return 'Settimana dopo Pentecoste';
        if (c.celebration && !/aliturgico/.test(c.celebration)) return c.celebration;
        if (c.celebration) return '';
        var sun = null, sunDate = null;
        for (var i = 1; i <= 6 && !sun; i++) {
            var x = new Date(d); x.setDate(d.getDate() - i);
            if (x.getDay() === 0) { sun = clean(L.forDate(iso(x), 'ambrosian').celebration); sunDate = x; }
        }
        var jan6 = new Date(d.getFullYear(), 0, 6), bapt = new Date(jan6); bapt.setDate(7 + (7 - new Date(d.getFullYear(), 0, 7).getDay()) % 7);
        if (d > new Date(d.getFullYear(), 0, 1) && d < bapt && wd !== 0) return W + ' del tempo di Natale';
        if (!sun) return W + ' ' + c.season;
        var m = sun.match(/^([IVX]+) Domenica di (Avvento|Quaresima|Pasqua)/i);
        if (m) return W + ' della ' + m[1] + ' settimana di ' + m[2];
        if (/Battesimo/.test(sun)) return 'Settimana della I domenica dopo l’Epifania';
        if (/Santa Famiglia/.test(sun)) return ROMANI[Math.round((sunDate - bapt) / 604800000) + 1] + ' domenica dopo l’Epifania';
        if (/Re dell/.test(sun)) return 'Ultima settimana dell’anno liturgico';
        if (/^Dedicazione del Duomo/.test(sun)) return 'Settimana dopo la Dedicazione del Duomo di Milano';
        if (/Trinità/.test(sun)) return 'Settimana della I domenica dopo Pentecoste';
        return W + ' della settimana della ' + sun;
    }

    function formularioDelGiorno(day, title) {
        var d = new Date(day + 'T12:00:00'), md = d.getDate() + ' ' + MESI[d.getMonth()];
        var T = title || computedTitle(day), Tn = nt(T), targets = [T], m;
        if (!T) return { main: null, alt: indice.formulari.filter(function (e) { return e.data === md; }), titolo: '' };
        var full = !title && L.forDate(day, 'ambrosian').celebration;
        if (full && full !== T) targets.push(full);
        var pool = indice.formulari.filter(function (e) { return e.sez === 'tempo' || e.sez === 'santi'; });
        if ((m = Tn.match(/^(lunedi|martedi|mercoledi|giovedi|venerdi|sabato) della settimana della (.+)$/))) {
            targets = ['settimana della ' + m[2], m[2]];
        } else if ((m = Tn.match(/^(lunedi|martedi|mercoledi|giovedi|venerdi|sabato) (dell ottava di pasqua|in albis)/))) {
            targets = [m[1] + ' in albis'];
        } else if (/tempo di natale$|feria dopo l epifania|^(lunedi|martedi|mercoledi|giovedi|venerdi|sabato) dopo l epifania/.test(Tn) && !/domenica/.test(Tn)) {
            var w = nt(GIORNI[d.getDay()]);
            pool = pool.filter(function (e) { return e.gruppo === 'Tempo di Natale' && nt(e.titolo) === w; });
            targets = [GIORNI[d.getDay()]];
        }
        var best = null, bestScore = 0;
        var SEASON = ['avvento', 'natale', 'epifania', 'quaresima', 'autentica', 'pasqua', 'albis', 'ascensione', 'pentecoste', 'martirio', 'dedicazione'];
        var lead = function (t) { var w = nt(t).split(' ')[0]; return /^[ivx]+$/.test(w) ? w : null; };
        pool.forEach(function (e) {
            var sc = 0;
            targets.forEach(function (t, k) {
                var v = Math.max(sim(t, e.titolo), sim(t, fullTitle(e))) - k * 0.05;
                var tn = nt(t), en_ = nt(fullTitle(e));
                var ts = SEASON.filter(function (x) { return tn.indexOf(x) !== -1; });
                if (ts.length && e.data !== md && !ts.some(function (x) { return en_.indexOf(x) !== -1; })) v -= 0.5;
                if (lead(t) && lead(e.titolo) && lead(t) !== lead(e.titolo)) v -= 0.5;
                sc = Math.max(sc, v);
            });
            if (e.data === md) sc += e.sez === 'tempo' ? 0.8 : 0.35;
            else if (e.data) sc -= 0.4;
            if (!e.sotto || /nel giorno/i.test(e.sotto)) sc += 0.02;
            if (/vigili|vigilia/i.test(e.sotto || '') && !/vigil/.test(Tn)) sc -= 0.1;
            if (/indicazioni/.test(e.sotto || '')) sc -= 0.5;
            if (sc > bestScore) { bestScore = sc; best = e; }
        });
        if (bestScore < 0.55) best = null;
        // Alternative: altre Messe della stessa celebrazione (notte, aurora, giorno...) e santi del giorno
        var alt = [];
        if (best) indice.formulari.forEach(function (e) { if (e !== best && e.titolo === best.titolo && e.sez === best.sez && !/indicazioni/.test(e.sotto || '')) alt.push(e); });
        indice.formulari.forEach(function (e) { if (e.data === md && e !== best && alt.indexOf(e) === -1) alt.push(e); });
        return { main: best, alt: alt, titolo: T };
    }

    function loadForm(id) {
        var e = byId(id);
        if (!e) return Promise.resolve(null);
        var file = formFiles[e.file] ? Promise.resolve(formFiles[e.file]) : getJSON('assets/data/messale/proprio/' + e.file + '.json').then(function (d) { formFiles[e.file] = d; return d; });
        return file.then(function (d) { var f = d[id]; if (f) { f.id = id; f.meta = e; } return f || null; });
    }

    function headTitle(t) {
        var s = t.toLowerCase();
        s = s.charAt(0).toUpperCase() + s.slice(1);
        return s.replace('liturgia della parola', 'Liturgia della Parola');
    }
    // Formulario -> sezioni come quelle del giorno: {titolo, rif, parti:[blocchi]}
    function formSections(f) {
        var out = [], cur = null, pre = [];
        f.blocchi.forEach(function (b) {
            if (b.k === 'h' && !b.sub) { cur = { titolo: headTitle(b.t), rif: b.rif, parti: [], messale: true }; out.push(cur); return; }
            if (!cur) { if (b.k !== 'sep') pre.push(b); return; }
            if (b.k !== 'sep') cur.parti.push(b);
        });
        return { sezioni: out, pre: pre };
    }
    var RANK = ['all ingresso', 'all inizio dell assemblea liturgica', '*', 'dopo il vangelo', 'a conclusione della liturgia della parola', 'sui doni', 'prefazio', 'allo spezzare del pane', 'alla comunione', 'dopo la comunione'];
    function rank(t) { var n = nt(t), i = RANK.indexOf(n); return i === -1 ? 2 : i; }
    // Unisce il formulario del Messale con le letture del giorno (chiesadimilano.it)
    function mergeSections(fs, daily) {
        var mine = fs.sezioni.slice(), used = [];
        if (!daily || !daily.sezioni) return mine;
        var res = daily.sezioni.map(function (d) {
            var k = nt(d.titolo);
            var hit = mine.filter(function (x) { return used.indexOf(x) === -1 && nt(x.titolo) === k; })[0];
            if (hit) { used.push(hit); if (!hit.rif && d.rif) hit.rif = d.rif; return hit; }
            return rank(d.titolo) === 2 ? d : null;   // dal giorno teniamo solo letture e canti non presenti nel Messale
        }).filter(Boolean);
        mine.forEach(function (x) {
            if (used.indexOf(x) !== -1) return;
            var r = rank(x.titolo), at = res.length;
            for (var i = 0; i < res.length; i++) if (rank(res[i].titolo) > r) { at = i; break; }
            res.splice(at, 0, x);
        });
        return res;
    }
    // «pp. 1032-1036» nelle rubriche: collegamento al formulario di quella pagina
    function pageLink(t) {
        return esc(t).replace(/\b(pp?\.\s*)(\d{1,4})/g, function (all, pre, n) {
            n = +n;
            var hit = null;
            indice.formulari.forEach(function (e) { if (e.p <= n && (!hit || e.p >= hit.p)) hit = e; });
            if (!hit || n - hit.p > 6) return all;
            return '<a href="#" data-form="' + hit.id + '">' + pre + n + '</a>';
        });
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
        if (sezioni.length) {
            var at = list[0];
            sezioni.forEach(function (sz) {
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
            var head = '<span class="mass-proper-tag">' + (s.messale ? 'Messale' : 'Oggi') + '</span> ' + esc(s.titolo) + (s.rif ? ' <span class="reading-ref">' + esc(s.rif) + '</span>' : '');
            var body = (s.sottotitolo ? '<p class="reading-sub">' + esc(s.sottotitolo) + '</p>' : '') +
                (s.parti ? s.parti.map(function (b) {
                    if (b.k === 'r') return '<p class="rubric-line mass-rub">' + pageLink(b.t) + '</p>';
                    if (b.k === 'h') return '<p class="reading-sub">' + esc(b.t) + '</p>';
                    return '<p>' + lines(b.t) + '</p>';
                }).join('') : properText(s.testo));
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
                body = noteHtml(m, 'lettore') + (lect ? properHtml(x.proprio.filter(function (s) { return s.rif && !s.messale; }), true) + roleHtml(x.blocchi, 'lettore') : '');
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

    function optLabel(e) {
        var t = e.titolo + (e.sotto ? ' – ' + e.sotto : '');
        return (e.data && e.sez === 'santi' ? e.data + ': ' : '') + t;
    }
    function formSelect() {
        if (!indice) return '';
        var cur = formulario && formulario.id;
        var o = function (e) { return '<option value="' + e.id + '"' + (e.id === cur ? ' selected' : '') + '>' + esc(optLabel(e)) + '</option>'; };
        var h = '<label class="mass-form-pick">Formulario del Messale <select id="form-select">';
        h += '<optgroup label="Per questo giorno">' + (autoId ? '' : '<option value=""' + (cur ? '' : ' selected') + '>Nessun formulario trovato</option>') +
            candidati.map(o).join('') + '</optgroup>';
        indice.sezioni.forEach(function (sz) {
            h += '<optgroup label="' + esc(sz.titolo) + '">' + indice.formulari.filter(function (e) { return e.sez === sz.id && !/indicazioni/.test(e.sotto || ''); }).map(o).join('') + '</optgroup>';
        });
        return h + '</select></label>';
    }

    function renderSummary(day) {
        var date = new Date(day + 'T12:00:00');
        var label = date.toLocaleDateString(en() ? 'en-GB' : 'it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
        label = label.charAt(0).toUpperCase() + label.slice(1);
        var calc = L.forDate(day, 'ambrosian'), c = calc.colorInfo;
        var fm = formulario && formulario.meta;
        var title = fm ? fm.titolo : proprio && proprio.titolo ? sentence(proprio.titolo) : (calc.celebration || calc.season);
        var sub = fm ? [fm.sotto, fm.grado].filter(Boolean).join(' · ') : '';
        var note;
        if (fm && proprio) note = 'Antifone, orazioni e prefazio sono presi dal Messale (segnati «Messale»); le letture del giorno sono segnate «Oggi».';
        else if (fm) note = 'Antifone, orazioni e prefazio sono presi dal Messale. Le letture di questo giorno non sono ancora disponibili: si trovano nel Lezionario.';
        else if (proprio) note = 'Le parti proprie di questo giorno (antifone, orazioni e letture) sono inserite al loro posto, segnate con «Oggi».';
        else note = 'Le parti proprie di questo giorno non sono ancora disponibili: qui trovi il Rito della Messa comune a tutti i giorni.';
        var preHtml = pre.length ? '<details class="mass-pre"><summary>Indicazioni del Messale per questa Messa</summary>' +
            pre.map(function (b) { return b.k === 'x' ? '<p>' + lines(b.t) + '</p>' : '<p class="rubric-line mass-rub">' + pageLink(b.t) + '</p>'; }).join('') + '</details>' : '';
        var changed = formulario && autoId && formulario.id !== autoId;
        document.getElementById('mass-summary').innerHTML =
            '<div class="today-card"><div class="today-swatch" style="background:' + c.hex + '"></div><div>' +
            '<p class="eyebrow" style="margin-bottom:0.2rem">' + esc(label) + ' · Rito ambrosiano</p>' +
            '<h2 class="day-title">' + esc(title) + '</h2>' + (sub ? '<p class="mass-form-sub">' + esc(sub) + '</p>' : '') +
            '<p>' + esc(note) + '</p>' + (changed ? '<p><button type="button" class="link-button" id="form-auto">Torna alla Messa del giorno</button></p>' : '') +
            formSelect() + preHtml + '</div>' +
            '<a class="btn btn-secondary" href="giorno.html?data=' + day + '">Letture del giorno</a></div>';
    }

    function applyForm(f) {
        formulario = f;
        if (f) { var fs = formSections(f); pre = fs.pre; sezioni = mergeSections(fs, proprio); }
        else { pre = []; sezioni = proprio && proprio.sezioni ? proprio.sezioni.slice() : []; }
    }

    function loadDay(keepForm) {
        var day = input.value;
        if (!keepForm) formId = null;
        updateUrl();
        proprio = null;
        var idx = indice ? Promise.resolve(indice) : getJSON('assets/data/messale/proprio/indice.json').then(function (d) { indice = d; return d; }).catch(function () { return null; });
        Promise.all([getJSON('assets/data/liturgia/ambrosiano/' + day + '.json').catch(function () { return null; }), idx]).then(function (r) {
            proprio = r[0] && !Array.isArray(r[0]) ? r[0] : null;
            candidati = []; autoId = null;
            if (!indice) return null;
            var g = formularioDelGiorno(day, proprio && proprio.titolo);
            if (g.main) { autoId = g.main.id; candidati.push(g.main); }
            candidati = candidati.concat(g.alt);
            return loadForm(formId || autoId).catch(function () { return null; });
        }).then(function (f) {
            if (formId && !f) formId = null;
            applyForm(f);
            renderSummary(day); render();
        });
    }
    function pickForm(id) {
        formId = id && id !== autoId ? id : null;
        updateUrl();
        loadForm(id || autoId).then(function (f) { applyForm(f); renderSummary(input.value); render(); window.scrollTo({ top: document.getElementById('mass-summary').offsetTop - 80 }); });
    }
    document.getElementById('mass-summary').addEventListener('change', function (e) {
        if (e.target.id === 'form-select') pickForm(e.target.value);
    });
    document.getElementById('mass-summary').addEventListener('click', function (e) {
        if (e.target.id === 'form-auto') pickForm(null);
    });
    box.addEventListener('click', function (e) {
        var a = e.target.closest('a[data-form]');
        if (a) { e.preventDefault(); pickForm(a.dataset.form); }
    });
    document.getElementById('mass-summary').addEventListener('click', function (e) {
        var a = e.target.closest('a[data-form]');
        if (a) { e.preventDefault(); pickForm(a.dataset.form); }
    });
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
    input.addEventListener('change', function () { loadDay(); });

    var p = CC.param('data');
    input.value = /^\d{4}-\d{2}-\d{2}$/.test(p || '') ? p : iso(new Date());

    Promise.all([getJSON('assets/data/messale/ordinario.json'), getJSON('assets/data/messale/guida.json')]).then(function (r) {
        ordinario = r[0]; guida = r[1];
        var keep = !!formId;
        ordinario.parti.forEach(function (x) { partsById[x.id] = x; });
        if (!partsById[pe]) pe = 'pe3';
        if (!guida.viste.some(function (x) { return x.id === view; })) view = 'fedele';
        document.getElementById('mass-source').textContent = 'Testo del Rito della Messa: ' + ordinario.fonte + '. Le spiegazioni e le indicazioni per i ruoli sono di Pane e Parola, ricavate dall’Ordinamento del Messale Ambrosiano. Le parti proprie vengono dal Messale (formulari del tempo, dei santi, comuni, rituali, votivi e dei defunti); le letture del giorno da chiesadimilano.it.';
        renderViews();
        loadDay(keep);
    }).catch(function () {
        box.innerHTML = '<p class="notice">Non è stato possibile caricare il Messale. Controlla la connessione e riprova.</p>';
    });
})();
