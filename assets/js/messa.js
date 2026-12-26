/* Pane e Parola – La Messa, rito romano e ambrosiano (messa.html?data=AAAA-MM-GG&vista=fedele&pe=pe3&rito=roman)
   Il rito è quello scelto nel sito (CC.rite(), localStorage 'rite'); si cambia con i pulsanti in cima alla pagina.
   Rito ambrosiano: assets/data/messale/ (tools/importa_messale.py e importa_proprio_messale.py, Messale Ambrosiano
   II ed. 2024); testi del giorno da assets/data/liturgia/ambrosiano/AAAA-MM-GG.json (tools/importa_ambrosiano.py).
   Rito romano: assets/data/messale-romano/ (tools/importa_messale_romano.py e importa_proprio_messale_romano.py,
   Messale Romano III ed. italiana 2020); testi del giorno da assets/data/liturgia/AAAA-MM-GG.json (importa_liturgia.py).
   In ogni cartella: ordinario.json (Rito della Messa), guida.json (spiegazioni e note per ruolo: testi nostri),
   proprio/ (formulari, scelti per il giorno con formularioDelGiorno()).
   Parametri: ?f=<id> altro formulario (santo, comune, Messa votiva, rituale, defunti); ?pf=<id> prefazio (rito romano). */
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
    var RITE = CC.rite() === 'ambrosian' ? 'ambrosian' : 'roman';
    var CFG = {
        ambrosian: {
            dir: 'assets/data/messale/', daily: 'assets/data/liturgia/ambrosiano/', nome: 'Rito ambrosiano', libro: 'Messale Ambrosiano',
            titolo: 'La Messa ambrosiana', titoloEn: 'The Ambrosian Mass',
            lettore: ['lettura', 'salmo', 'epistola', 'alleluia', 'vangelo', 'preghiera-fedeli', 'conclusione-parola'],
            appx: ['aspersione', 'benedizioni'], appxLabel: 'Appendice: aspersione e benedizioni solenni',
            rank: ['all ingresso', 'all inizio dell assemblea liturgica', '*', 'dopo il vangelo', 'a conclusione della liturgia della parola', 'sui doni', 'prefazio', 'allo spezzare del pane', 'alla comunione', 'dopo la comunione'],
            fonte: 'Le spiegazioni e le indicazioni per i ruoli sono di Pane e Parola, ricavate dall’Ordinamento del Messale Ambrosiano. Le parti proprie vengono dal Messale (formulari del tempo, dei santi, comuni, rituali, votivi e dei defunti); le letture del giorno da chiesadimilano.it.'
        },
        roman: {
            dir: 'assets/data/messale-romano/', daily: 'assets/data/liturgia/', nome: 'Rito romano', libro: 'Messale Romano',
            titolo: 'La Messa', titoloEn: 'The Mass',
            lettore: ['prima-lettura', 'salmo', 'seconda-lettura', 'alleluia', 'vangelo', 'preghiera-fedeli'],
            appx: ['aspersione', 'invocazioni', 'benedizioni'], appxLabel: 'Appendice: aspersione, invocazioni e benedizioni solenni',
            rank: ['antifona d ingresso', 'colletta', '*', 'sulle offerte', 'prefazio', 'antifona alla comunione', 'dopo la comunione'],
            fonte: 'Le spiegazioni e le indicazioni per i ruoli sono di Pane e Parola, ricavate dall’Ordinamento Generale del Messale Romano e dalle Precisazioni della CEI. Le parti proprie vengono dal Messale (Proprio del Tempo, Proprio dei Santi, Comuni, Messe rituali, per varie necessità, votive e dei defunti); le letture del giorno da chiesacattolica.it.'
        }
    };
    function C() { return CFG[RITE]; }
    var ordinario = null, guida = null, proprio = null, partsById = {};
    var pfId = CC.param('pf') || null, prefazio = null, autoPf = null;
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
        if (pfId && RITE === 'roman') u.searchParams.set('pf', pfId); else u.searchParams.delete('pf');
        u.searchParams.delete('rito');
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
        if (dE > 7 && dE < 14 && !c.celebration) return W + ' della II settimana di Pasqua';
        if (dE === 40 || dE === 41) return W + ' dopo l’Ascensione';
        if (dE > 42 && dE < 49 && !c.celebration) return W + ' della VII settimana di Pasqua';
        if (dE > 49 && dE < 56) return 'Settimana dopo Pentecoste';
        if (d.getMonth() === 11 && d.getDate() >= 29) return wd === 0 ? 'Domenica nell’Ottava del Natale del Signore' : ['V', 'VI', 'VII'][d.getDate() - 29] + ' giorno dell’Ottava del Natale del Signore';
        if (c.celebration && !/aliturgico/.test(c.celebration)) return c.celebration.replace(/B\. V\. Maria/g, 'beata Vergine Maria');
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

    /* ---------- Rito romano: titolo del giorno con i nomi del Messale Romano ---------- */
    var WD_RX = '(lunedi|martedi|mercoledi|giovedi|venerdi|sabato)';
    function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
    // Titolo di chiesacattolica.it -> titolo del Messale («FERIA PROPRIA DEL 17 DICEMBRE» -> «17 dicembre»)
    function romanClean(t) {
        var n = nt(t), m;
        n = n.replace(/\s+anno [abc]\b.*$/, '').replace(/\banno (pari|dispari)\b/, '').replace(/\s+(memoria facoltativa|memoria|festa|solennita)$/, '').trim();
        if ((m = n.match(/^feria propria del?l? ?(\d+) (\w+)/))) return dopoEpifania(+m[1], m[2]) || m[1] + ' ' + m[2];
        if ((m = n.match(/^(\d+ \w+) .*fra l ottava di natale/))) return m[1];
        if ((m = n.match(new RegExp('^' + WD_RX + ' della ([ivxl]+) settimana del tempo ordinario')))) return otWeek(m[2]);
        return n;
    }
    // Dal 7 al 12 gennaio (in Italia l'Epifania è sempre il 6): formulari «7 gennaio (o lunedì)»…
    function dopoEpifania(g, mese) {
        var W = { 7: 'lunedì', 8: 'martedì', 9: 'mercoledì', 10: 'giovedì', 11: 'venerdì', 12: 'sabato' };
        return mese === 'gennaio' && W[g] ? g + ' gennaio (o ' + W[g] + ')' : '';
    }
    function otWeek(w) {
        w = w.toUpperCase();
        if (w === 'I' || w === 'XXXIV') return w + ' settimana del Tempo Ordinario';
        return w + ' domenica del Tempo Ordinario';
    }
    function romanSunday(day) {   // celebrazione della domenica precedente (o del giorno stesso)
        var d = new Date(day + 'T12:00:00');
        for (var i = 0; i <= 6; i++) {
            var x = new Date(d); x.setDate(d.getDate() - i);
            if (x.getDay() === 0) return { c: L.forDate(iso(x), 'roman').celebration || '', date: x };
        }
        return { c: '', date: d };
    }
    function otNumber(day) {   // numero della settimana del Tempo Ordinario contando le domeniche vicine
        var d = new Date(day + 'T12:00:00'), m;
        for (var k = 0; k < 6; k++) {
            var x = new Date(d); x.setDate(d.getDate() - d.getDay() - 7 * k);
            if ((m = (L.forDate(iso(x), 'roman').celebration || '').match(/^([IVXL]+) Domenica del Tempo ordinario/i))) return ROMAN_N(m[1]) + k;
            var y = new Date(d); y.setDate(d.getDate() - d.getDay() + 7 * (k + 1));
            if ((m = (L.forDate(iso(y), 'roman').celebration || '').match(/^([IVXL]+) Domenica del Tempo ordinario/i))) return ROMAN_N(m[1]) - k - 1;
        }
        return 0;
    }
    function ROMAN_N(r) { var v = { I: 1, V: 5, X: 10, L: 50 }, n = 0; r = r.toUpperCase(); for (var i = 0; i < r.length; i++) { var a = v[r[i]], b = v[r[i + 1]] || 0; n += a < b ? -a : a; } return n; }
    function toRoman(n) { var out = '', t = [[50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]; t.forEach(function (p) { while (n >= p[0]) { out += p[1]; n -= p[0]; } }); return out; }
    function computedTitleRoman(day) {
        var c = L.forDate(day, 'roman');
        var d = new Date(day + 'T12:00:00'), wd = d.getDay(), W = cap(GIORNI[wd]), g = d.getDate(), mo = d.getMonth();
        var E = L.easter(d.getFullYear()), dE = Math.round((Date.UTC(d.getFullYear(), mo, g) - E.getTime()) / 86400000);
        var EASTER = { '-46': 'Mercoledì delle Ceneri', '-45': 'Giovedì dopo le Ceneri', '-44': 'Venerdì dopo le Ceneri', '-43': 'Sabato dopo le Ceneri',
            '-7': 'Domenica delle Palme Passione del Signore Messa', '-3': 'Giovedì Santo Cena del Signore Messa vespertina', '-2': 'Venerdì Santo Passione del Signore Celebrazione della Passione del Signore',
            '-1': 'Domenica di Pasqua Veglia Pasquale nella notte santa', 0: 'Domenica di Pasqua Risurrezione del Signore Messa del giorno', 7: 'II domenica di Pasqua o della Divina Misericordia',
            49: 'Domenica di Pentecoste Messa del giorno' };
        if (EASTER[dE]) return EASTER[dE];
        if (dE > -7 && dE < -3) return W + ' della Settimana Santa';
        if (dE > 0 && dE < 7) return W + ' fra l’Ottava di Pasqua';
        if (c.celebration && !/^(Ottava di Pasqua|Settimana Santa)$/.test(c.celebration)) return c.celebration;
        if (mo === 11 && g >= 17 && g <= 24) return g + ' dicembre' + (g === 24 ? ' Messa del mattino' : '');
        if (mo === 11 && g >= 29) return g + ' dicembre';
        if (mo === 0 && g >= 2 && g <= 5) return g + ' gennaio';
        var sun = romanSunday(day), m;
        if (mo === 0 && g >= 7 && g <= 12 && !/Battesimo/.test(sun.c)) return dopoEpifania(g, 'gennaio');
        if ((m = sun.c.match(/^([IVX]+) Domenica di (Avvento|Quaresima|Pasqua)/i))) return W + ' della ' + m[1] + ' settimana di ' + cap(m[2].toLowerCase());
        if (/Battesimo/.test(sun.c)) return 'I settimana del Tempo Ordinario';
        if (/Re dell/.test(sun.c)) return 'XXXIV settimana del Tempo Ordinario';
        if (/Ascensione/.test(sun.c) || (dE > 42 && dE < 49)) return W + ' della VII settimana di Pasqua';
        var n = otNumber(day);
        if (n > 0) return otWeek(toRoman(n));
        return W + ' ' + c.season;
    }
    function romanNums(t) { return (nt(t).match(/\b[ivxl]+ (settimana|domenica)/g) || []).join('|'); }

    function formularioDelGiorno(day, title) {
        return RITE === 'roman' ? formularioRomano(day, title) : formularioAmbrosiano(day, title);
    }
    function formularioRomano(day, title) {
        var d = new Date(day + 'T12:00:00'), md = d.getDate() + ' ' + MESI[d.getMonth()];
        var T = title ? romanClean(title) : computedTitleRoman(day), Tn = nt(T);
        var targets = [T];
        if (title && /[–-]/.test(title)) title.split(/\s+[–-]\s+/).forEach(function (p) { var c = romanClean(p); if (c && c.length > 6 && !/^messa\b/i.test(c) && targets.indexOf(c) === -1) targets.push(c); });
        if (!title) { var cel = L.forDate(day, 'roman').celebration; if (cel && nt(cel) !== Tn) targets.push(cel); }
        var pool = indice.formulari.filter(function (e) { return e.sez === 'tempo' || e.sez === 'santi'; });
        var SEASON = ['avvento', 'natale', 'epifania', 'quaresima', 'ceneri', 'pasqua', 'ascensione', 'pentecoste', 'ordinario'];
        var best = null, bestScore = 0;
        pool.forEach(function (e) {
            var sc = 0, en_ = nt(fullTitle(e));
            targets.forEach(function (t, k) {
                var v = Math.max(sim(t, e.titolo), sim(t, fullTitle(e))) - k * 0.05;
                var tn = nt(t), ts = SEASON.filter(function (x) { return tn.indexOf(x) !== -1; });
                var es = SEASON.filter(function (x) { return en_.indexOf(x) !== -1; });
                if (ts.length && es.length && e.data !== md && !ts.some(function (x) { return es.indexOf(x) !== -1; })) v -= 0.5;
                var rt = romanNums(t), re_ = romanNums(e.titolo);
                if (rt && re_ && rt !== re_) v -= 0.5;
                sc = Math.max(sc, v);
            });
            if (e.data === md) sc += e.sez === 'tempo' ? 0.8 : 0.35;
            else if (e.data) sc -= 0.4;
            if (!e.sotto || /del giorno/i.test(e.sotto)) sc += 0.02;
            if (/vigilia/i.test(e.sotto || '') && !/vigilia/.test(Tn)) sc -= 0.1;
            if (/mattino/i.test(e.sotto || '') && !/mattino/.test(Tn)) sc -= 0.1;
            if (e.sotto === 'Messa') sc += 0.03;   // Presentazione del Signore, Palme: la Messa dopo la processione
            if (sc > bestScore) { bestScore = sc; best = e; }
        });
        if (bestScore < 0.55) best = null;
        var alt = [];
        if (best) indice.formulari.forEach(function (e) { if (e !== best && e.titolo === best.titolo && e.sez === best.sez) alt.push(e); });
        indice.formulari.forEach(function (e) { if (e.data === md && e.sez === 'santi' && e !== best && alt.indexOf(e) === -1) alt.push(e); });
        return { main: best, alt: alt, titolo: T };
    }

    function formularioAmbrosiano(day, title) {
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
        // Una solennità spostata a un altro giorno (es. San Giuseppe) conserva il suo formulario
        var cal = L.forDate(day, 'ambrosian');
        var moved = !title && cal.rank === 'Solennità' && cal.celebration ? nt(T.split(',')[0]) : '';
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
            else if (e.data && !(moved && nt(e.titolo).indexOf(moved) === 0)) sc -= 0.4;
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
        var file = formFiles[e.file] ? Promise.resolve(formFiles[e.file]) : getJSON(C().dir + 'proprio/' + e.file + '.json').then(function (d) { formFiles[e.file] = d; return d; });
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
            if (b.k === 'h' && !b.sub && !b.lv) { cur = { titolo: headTitle(b.t), rif: b.rif, parti: [], messale: true }; out.push(cur); return; }
            if (RITE === 'roman' && b.k === 'x' && /^(V|R)\/\./.test(b.t)) return;   // dialogo del prefazio: è già nel Rito della Messa
            if (!cur) { if (b.k !== 'sep') pre.push(b); return; }
            if (b.k !== 'sep') cur.parti.push(b);
        });
        return { sezioni: out, pre: pre };
    }
    function key(t) { var n = nt(t); return n === 'antifona' ? 'antifona d ingresso' : /^prefazio\b/.test(n) && RITE === 'roman' ? 'prefazio' : n; }
    function rank(t) { var R = C().rank, i = R.indexOf(key(t)); return i === -1 ? R.indexOf('*') : i; }
    function partsText(parti) { return parti.filter(function (b) { return b.k === 'x'; }).map(function (b) { return b.t; }).join(' '); }
    // Somiglianza fra due testi: coppie di parole consecutive in comune (le sole parole comuni sono troppo generiche)
    function bigrams(t) { var w = nt((t || '').slice(0, 400)).split(' ').filter(Boolean), o = []; for (var i = 1; i < w.length; i++) o.push(w[i - 1] + ' ' + w[i]); return o; }
    function textSim(a, b) {
        var A = bigrams(a), B = bigrams(b);
        if (!A.length || !B.length) return 0;
        var inter = A.filter(function (x) { return B.indexOf(x) !== -1; }).length;
        return (inter / A.length + inter / B.length) / 2;
    }
    // Più testi alternativi introdotti da una rubrica («prima dell’Epifania», «dopo l’Epifania»):
    // si tiene quello letto oggi a Milano, oppure quello giusto per la data
    function pickVariant(sec, dailyText, day) {
        var groups = [], cur = null;
        sec.parti.forEach(function (b) {
            if (b.k === 'r' || !cur) { cur = { parti: [] }; groups.push(cur); }
            cur.parti.push(b);
        });
        var withText = groups.filter(function (g) { return g.parti.some(function (b) { return b.k === 'x'; }) && g.parti[0].k === 'r'; });
        if (withText.length < 2 || withText.length !== groups.filter(function (g) { return g.parti.some(function (b) { return b.k === 'x'; }); }).length) return;
        var best = null, bs = 0;
        if (dailyText) withText.forEach(function (g) { var v = textSim(dailyText, partsText(g.parti)); if (v > bs) { bs = v; best = g; } });
        if (!best || bs < 0.5) {
            var d = new Date(day + 'T12:00:00'), before = d.getMonth() === 0 && d.getDate() < 6;
            best = withText.filter(function (g) { var r = nt(g.parti[0].t); return before ? /^prima dell epifania/.test(r) : /^dopo l epifania/.test(r); })[0];
        }
        if (best) sec.parti = groups.filter(function (g) { return withText.indexOf(g) === -1; }).reduce(function (a, g) { return a.concat(g.parti); }, []).concat(best.parti.slice(1));
    }
    // Unisce il formulario del Messale con le letture del giorno (chiesadimilano.it)
    function mergeSections(fs, daily) {
        var mine = fs.sezioni.slice(), used = [];
        if (!daily || !daily.sezioni) {
            if (RITE === 'ambrosian') mine.forEach(function (x) { if (rank(x.titolo) !== C().rank.indexOf('*')) pickVariant(x, null, input.value); });
            return mine;
        }
        var res = daily.sezioni.map(function (d) {
            var k = key(d.titolo);
            var hit = mine.filter(function (x) { return used.indexOf(x) === -1 && key(x.titolo) === k; })[0];
            if (hit) {
                used.push(hit);
                if (!hit.rif && d.rif) hit.rif = d.rif;
                if (RITE === 'ambrosian' && d.testo && rank(d.titolo) !== C().rank.indexOf('*')) {
                    pickVariant(hit, d.testo, input.value);
                    // il Messale dice altro da ciò che si legge oggi (memoria, testo proprio): vale il testo del giorno
                    if (textSim(d.testo, partsText(hit.parti)) < 0.35) return d;
                }
                return hit;
            }
            // dal giorno teniamo letture e canti non presenti nel Messale; nel rito romano anche le orazioni che il formulario
            // non ha (chiesacattolica.it le prende dal Comune indicato)
            // (una memoria ha spesso solo l’orazione propria: il resto lo dà il giorno)
            return d;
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
                    return (x.m.proprio || []).some(function (p) { return t === norm(p); });
                })[0] || list.filter(function (x) {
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
                    return '<p>' + lines(b.t) + (b.rif ? ' <span class="reading-ref">' + esc(b.rif) + '</span>' : '') + '</p>';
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
                var lect = C().lettore.indexOf(m.id) !== -1;
                body = noteHtml(m, 'lettore') + (lect ? properHtml(x.proprio.filter(function (s) { return !s.messale && (s.rif || /salmo|acclamazione|canto al vangelo/i.test(s.titolo)); }), true) + roleHtml(x.blocchi, 'lettore') : '');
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
        if (RITE === 'roman' && (view === 'celebrante' || view === 'diacono') && ordinario.prefazi) {
            var curPf = prefazio && prefazio.id;
            h += '<label class="mass-opt">Prefazio <select id="pf-select"><option value=""' + (pfId ? '' : ' selected') + '>Secondo il giorno' + (autoPf ? ' (' + esc(pfLabel(autoPf)) + ')' : '') + '</option>' +
                ordinario.prefazi.map(function (x) { return '<option value="' + x.id + '"' + (pfId && x.id === curPf ? ' selected' : '') + '>' + esc(pfLabel(x)) + '</option>'; }).join('') + '</select></label>';
        }
        if (view === 'diacono' || view === 'lettore' || view === 'ministranti') {
            h += '<label class="mass-opt"><input type="checkbox" id="only-mine"' + (onlyMine ? ' checked' : '') + '> Solo le mie parti</label>';
        }
        if (view === 'celebrante') {
            h += '<a class="btn btn-secondary mass-appx-link" href="#appendice">' + esc(C().appxLabel) + '</a>';
        }
        o.innerHTML = h;
        if (view === 'celebrante') appendix();
    }
    function appendix() {
        var h = '<h2 class="mass-part" id="appendice">Appendice</h2>';
        C().appx.forEach(function (id) {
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
        var calc = L.forDate(day, RITE), c = calc.colorInfo;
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
            '<p class="eyebrow" style="margin-bottom:0.2rem">' + esc(label) + ' · ' + esc(C().nome) + '</p>' +
            '<h2 class="day-title">' + esc(title) + '</h2>' + (sub ? '<p class="mass-form-sub">' + esc(sub) + '</p>' : '') +
            '<p>' + esc(note) + '</p>' + (changed ? '<p><button type="button" class="link-button" id="form-auto">Torna alla Messa del giorno</button></p>' : '') +
            formSelect() + preHtml + '</div>' +
            '<a class="btn btn-secondary" href="giorno.html?data=' + day + '&rito=' + RITE + '">Letture del giorno</a></div>';
    }

    function applyForm(f) {
        formulario = f;
        if (f) { var fs = formSections(f); pre = fs.pre; sezioni = mergeSections(fs, proprio); }
        else { pre = []; sezioni = proprio && proprio.sezioni ? proprio.sezioni.slice() : []; }
        if (RITE === 'roman') addPrefazio();
    }

    /* ---------- Rito romano: il prefazio del giorno ---------- */
    function pfLabel(x) { return x.titolo.replace(/^Prefazio /, '') + (x.sotto ? ' – ' + x.sotto : ''); }
    function pfByName(name) {
        var n = nt(name), list = ordinario.prefazi;
        return list.filter(function (x) { return nt(x.titolo) === n; })[0] || list.filter(function (x) { return nt(x.titolo).indexOf(n + ' ') === 0; })[0] || null;
    }
    // Prefazio indicato dalla rubrica del formulario («Prefazio dell’Avvento I oppure IA, pp. 328-330»)
    function pfFromRubric(f) {
        var hit = null;
        (f ? f.blocchi : []).forEach(function (b) {
            if (hit || b.k !== 'r' || !/^Prefazio\b/.test(b.t)) return;
            var t = b.t.replace(/\bSs\.ma\b/g, 'Santissima').replace(/\b([IVX]+)\s*[-–]\s*[IVX]+\b/g, '$1');
            var name = t.split(/,| oppure | o | pp?\.|;|\.\s|\.$/)[0];
            hit = pfByName(name);
        });
        return hit;
    }
    function pfBySeason(day) {
        var d = new Date(day + 'T12:00:00'), g = d.getDate(), mo = d.getMonth(), wd = d.getDay();
        var E = L.easter(d.getFullYear()), dE = Math.round((Date.UTC(d.getFullYear(), mo, g) - E.getTime()) / 86400000);
        var c = L.forDate(day, 'roman'), s = c.season || '', name;
        if (/Avvento/.test(s)) name = mo === 11 && g >= 17 ? 'Prefazio dell’Avvento II' : 'Prefazio dell’Avvento I';
        else if (/Natale/.test(s)) name = mo === 0 && g === 6 ? 'Prefazio dell’Epifania' : 'Prefazio di Natale I';
        else if (dE >= -6 && dE <= -4) name = 'Prefazio della Passione del Signore II';
        else if (/Quaresima/.test(s)) name = 'Prefazio di Quaresima ' + toRoman(wd === 0 ? 1 : ((wd - 1) % 4) + 1);
        else if (/Pasqua/.test(s)) {
            if (dE <= 7) name = 'Prefazio Pasquale I';
            else if (dE >= 39 && dE < 49) name = dE === 39 || dE === 42 ? 'Prefazio dell’Ascensione del Signore I' : 'Prefazio dopo l’Ascensione';
            else name = 'Prefazio Pasquale ' + toRoman((Math.floor(dE / 7) % 5) + 1);
        } else if (wd === 0) {
            var n = otNumber(day) || 1;
            name = 'Prefazio delle domeniche del Tempo Ordinario ' + toRoman(((n - 1) % 10) + 1);
        } else name = 'Prefazio comune ' + toRoman(((wd - 1) % 9) + 1);
        return pfByName(name);
    }
    function pfForSaint(f) {
        if (!f || f.meta.sez !== 'santi') return null;
        var t = nt(f.titolo);
        if (/maria|vergine maria/.test(t)) return pfByName('Prefazio della beata Vergine Maria I');
        if (/apostol/.test(t)) return pfByName('Prefazio degli apostoli I');
        if (/martir/.test(t)) return pfByName('Prefazio dei santi martiri I');
        if (/vescov|papa|presbiter|pastor/.test(t)) return pfByName('Prefazio dei santi pastori I');
        if (/vergin|religios|monac|abate/.test(t)) return pfByName('Prefazio delle sante vergini e dei santi religiosi');
        return pfByName('Prefazio dei santi I');
    }
    function addPrefazio() {
        prefazio = null; autoPf = null; var pfNamed = null;
        if (!ordinario || !ordinario.prefazi) return;
        // «Prefazio pasquale I» come titolo senza testo (Veglia): è un rimando ai prefazi del Rito della Messa
        sezioni = sezioni.filter(function (s) {
            if (!/^prefazio ./.test(nt(s.titolo)) || s.parti.some(function (b) { return b.k === 'x'; })) return true;
            pfNamed = pfByName(s.titolo) || pfNamed;
            return !pfByName(s.titolo);
        });
        var own = sezioni.some(function (s) { return /^prefazio\b/.test(nt(s.titolo)); });
        autoPf = own ? null : pfNamed || (pfFromRubric(formulario) || pfForSaint(formulario) || pfBySeason(input.value));
        var chosen = pfId && ordinario.prefazi.filter(function (x) { return x.id === pfId; })[0];
        if (pfId && !chosen) pfId = null;
        prefazio = chosen || autoPf;
        if (!prefazio) return;
        if (chosen && own) sezioni = sezioni.filter(function (s) { return !/^prefazio\b/.test(nt(s.titolo)); });
        if (own && !chosen) return;
        var sec = { titolo: 'Prefazio', sottotitolo: pfLabel(prefazio), messale: true,
            parti: prefazio.blocchi.filter(function (b) { return !(b.k === 'x' && b.chi === 'tutti'); }) };
        var at = sezioni.length;
        for (var i = 0; i < sezioni.length; i++) if (rank(sezioni[i].titolo) > rank('Prefazio')) { at = i; break; }
        sezioni.splice(at, 0, sec);
    }

    function loadDay(keepForm) {
        var day = input.value;
        if (!keepForm) formId = null;
        updateUrl();
        proprio = null;
        var idx = indice ? Promise.resolve(indice) : getJSON(C().dir + 'proprio/indice.json').then(function (d) { indice = d; return d; }).catch(function () { return null; });
        Promise.all([getJSON(C().daily + day + '.json').catch(function () { return null; }), idx]).then(function (r) {
            proprio = r[0] && !Array.isArray(r[0]) ? r[0] : null;
            candidati = []; autoId = null;
            if (!indice) return null;
            var g = formularioDelGiorno(day, proprio && proprio.titolo);
            if (g.main) { autoId = g.main.id; candidati.push(g.main); }
            candidati = candidati.concat(g.alt);
            return loadForm(formId || autoId).catch(function () { return null; }).then(function (f) {
                return formId ? f : checkByText(f, day);
            });
        }).then(function (f) {
            if (formId && !f) formId = null;
            applyForm(f);
            renderSummary(day); render();
        });
    }
    // Controllo sul testo: chiesadimilano.it a volte titola il giorno con la feria ma legge le orazioni di una memoria
    // (o della Messa e non della processione). Se l’orazione d’inizio non coincide, si cerca il formulario che la contiene.
    var OPEN = 'all inizio dell assemblea liturgica';
    function formPrayer(f) {
        var on = false, out = [];
        (f ? f.blocchi : []).forEach(function (b) {
            if (b.k === 'h' && !b.lv) on = nt(b.t) === OPEN;
            else if (on && b.k === 'x') out.push(b.t);
        });
        return out;
    }
    function prayerSim(t, f) { return formPrayer(f).reduce(function (m, p) { return Math.max(m, textSim(t, p)); }, 0); }
    function checkByText(f, day) {
        if (RITE !== 'ambrosian' || !proprio || !proprio.sezioni) return Promise.resolve(f);
        var ds = proprio.sezioni.filter(function (s) { return nt(s.titolo) === OPEN && s.testo; })[0];
        if (!ds) return Promise.resolve(f);
        if (f && prayerSim(ds.testo, f) >= 0.5) return Promise.resolve(f);
        var d = new Date(day + 'T12:00:00');
        var want = ['santi-' + MESI[d.getMonth()], 'comune'];
        if (f && want.indexOf(f.meta.file) === -1) want.push(f.meta.file);
        var ids = indice.formulari.filter(function (e) { return want.indexOf(e.file) !== -1; });
        return Promise.all(ids.map(function (e) { return loadForm(e.id).catch(function () { return null; }); })).then(function (list) {
            var best = null, bs = 0;
            list.forEach(function (x) {
                if (!x) return;
                var v = prayerSim(ds.testo, x);
                if (x.meta.data === d.getDate() + ' ' + MESI[d.getMonth()]) v += 0.05;
                if (v > bs) { bs = v; best = x; }
            });
            if (!best || bs < 0.6) return f;
            if (f && candidati.indexOf(f.meta) === -1) candidati.push(f.meta);
            if (candidati.indexOf(best.meta) === -1) candidati.unshift(best.meta);
            autoId = best.id;
            return best;
        });
    }
    function pickForm(id) {
        formId = id && id !== autoId ? id : null;
        pfId = null;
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
        pfId = null;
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
        if (e.target.id === 'pf-select') { pfId = e.target.value || null; applyForm(formulario); updateUrl(); render(); return; }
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

    function header() {
        var t = en() ? C().titoloEn : C().titolo;
        var h = document.getElementById('mass-title'); if (h) h.textContent = t;
        var e = document.getElementById('mass-eyebrow'); if (e) e.textContent = C().libro;
        document.title = t + ' – Pane e Parola';
        Array.prototype.forEach.call(document.querySelectorAll('#mass-rite button'), function (b) { b.setAttribute('aria-pressed', String(b.dataset.rite === RITE)); });
    }
    function boot(keep) {
        header();
        ordinario = null; guida = null; indice = null; formFiles = {}; partsById = {}; formulario = null; prefazio = null; autoPf = null;
        box.innerHTML = '<p class="notice">Caricamento del Messale…</p>';
        Promise.all([getJSON(C().dir + 'ordinario.json'), getJSON(C().dir + 'guida.json')]).then(function (r) {
            ordinario = r[0]; guida = r[1];
            ordinario.parti.forEach(function (x) { partsById[x.id] = x; });
            if (!partsById[pe]) pe = 'pe3';
            if (!guida.viste.some(function (x) { return x.id === view; })) view = 'fedele';
            document.getElementById('mass-source').textContent = 'Testo del Rito della Messa: ' + ordinario.fonte + '. ' + C().fonte;
            renderViews();
            loadDay(keep);
        }).catch(function () {
            box.innerHTML = '<p class="notice">Non è stato possibile caricare il Messale. Controlla la connessione e riprova.</p>';
        });
    }
    var riteBox = document.getElementById('mass-rite');
    if (riteBox) riteBox.addEventListener('click', function (e) {
        var b = e.target.closest('button[data-rite]'); if (b && b.dataset.rite !== RITE) CC.setRite(b.dataset.rite);
    });
    document.addEventListener('ritechange', function (e) {
        var r = e.detail && e.detail.rite === 'ambrosian' ? 'ambrosian' : 'roman';
        if (r === RITE) return;
        RITE = r; formId = null; pfId = null;
        boot(false);
    });
    boot(!!formId);
})();
