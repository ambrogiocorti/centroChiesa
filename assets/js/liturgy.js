/* =========================================================
   Centro Chiesa – calcolo del tempo liturgico e del colore
   Calcolo algoritmico (data della Pasqua + regole del calendario).
   Copre tempi, domeniche e principali solennità e feste.
   Non include ancora santi del giorno e letture (dataset in arrivo).
   ========================================================= */
(function () {
    'use strict';

    var DAY = 86400000;

    function d(y, m, day) { return new Date(Date.UTC(y, m - 1, day)); }
    function add(date, n) { return new Date(date.getTime() + n * DAY); }
    function same(a, b) { return a.getTime() === b.getTime(); }
    function diffDays(a, b) { return Math.round((a.getTime() - b.getTime()) / DAY); }
    function sundayOnOrAfter(date) { return add(date, (7 - date.getUTCDay()) % 7); }
    function sundayBefore(date) { return add(date, -(date.getUTCDay() || 7)); }

    // Algoritmo gregoriano anonimo (Meeus/Jones/Butcher)
    function easter(y) {
        var a = y % 19, b = Math.floor(y / 100), c = y % 100, dd = Math.floor(b / 4), e = b % 4,
            f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3),
            h = (19 * a + b - dd - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
            l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
            month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
        return d(y, month, day);
    }

    var COLORS = {
        white: { it: 'Bianco', en: 'White', hex: '#f4f1e8' },
        red: { it: 'Rosso', en: 'Red', hex: '#c4161c' },
        green: { it: 'Verde', en: 'Green', hex: '#1f8a3b' },
        violet: { it: 'Viola', en: 'Violet', hex: '#6a3dc8' },
        rose: { it: 'Rosa', en: 'Rose', hex: '#f08db1' },
        black: { it: 'Nero', en: 'Black', hex: '#1b1b1b' }
    };

    var ORD = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII',
        'XVIII', 'XIX', 'XX', 'XXI', 'XXII', 'XXIII', 'XXIV', 'XXV', 'XXVI', 'XXVII', 'XXVIII', 'XXIX', 'XXX', 'XXXI', 'XXXII', 'XXXIII', 'XXXIV'];

    function r(season, color, celebration, rank) {
        return { season: season, color: color, celebration: celebration || null, rank: rank || null };
    }

    // ---------- Rito romano (Messale di Paolo VI, calendario italiano) ----------
    function roman(date) {
        var y = date.getUTCFullYear();
        var E = easter(y);
        var ash = add(E, -46), palm = add(E, -7), holyThu = add(E, -3), goodFri = add(E, -2), holySat = add(E, -1);
        var pentecost = add(E, 49);
        var christmas = d(y, 12, 25);
        var advent1 = add(sundayBefore(christmas), -21);
        var epiphany = d(y, 1, 6);
        var baptism = sundayOnOrAfter(add(epiphany, 1));
        var md = (date.getUTCMonth() + 1) * 100 + date.getUTCDate();
        var isSunday = date.getUTCDay() === 0;

        // Solennità e feste a data fissa (precedenza sulla feria)
        var fixed = {
            101: ['Maria Santissima Madre di Dio', 'white', 'Solennità'],
            106: ['Epifania del Signore', 'white', 'Solennità'],
            202: ['Presentazione del Signore', 'white', 'Festa'],
            319: ['San Giuseppe, sposo della B. V. Maria', 'white', 'Solennità'],
            325: ['Annunciazione del Signore', 'white', 'Solennità'],
            624: ['Natività di San Giovanni Battista', 'white', 'Solennità'],
            629: ['Santi Pietro e Paolo, apostoli', 'red', 'Solennità'],
            806: ['Trasfigurazione del Signore', 'white', 'Festa'],
            815: ['Assunzione della B. V. Maria', 'white', 'Solennità'],
            914: ['Esaltazione della Santa Croce', 'red', 'Festa'],
            1004: ['San Francesco d\'Assisi, patrono d\'Italia', 'white', 'Festa'],
            1101: ['Tutti i Santi', 'white', 'Solennità'],
            1102: ['Commemorazione di tutti i fedeli defunti', 'violet', 'Commemorazione'],
            1208: ['Immacolata Concezione della B. V. Maria', 'white', 'Solennità'],
            1225: ['Natale del Signore', 'white', 'Solennità'],
            1226: ['Santo Stefano, primo martire', 'red', 'Festa'],
            1227: ['San Giovanni, apostolo ed evangelista', 'white', 'Festa'],
            1228: ['Santi Innocenti, martiri', 'red', 'Festa']
        };

        // Triduo e Settimana Santa
        if (same(date, holyThu)) return r('Triduo pasquale', 'white', 'Giovedì Santo – Messa nella Cena del Signore');
        if (same(date, goodFri)) return r('Triduo pasquale', 'red', 'Venerdì Santo – Passione del Signore');
        if (same(date, holySat)) return r('Triduo pasquale', 'white', 'Sabato Santo – Veglia pasquale (la sera)');
        if (same(date, E)) return r('Tempo di Pasqua', 'white', 'Domenica di Pasqua – Risurrezione del Signore', 'Solennità');
        if (same(date, palm)) return r('Quaresima', 'red', 'Domenica delle Palme e della Passione del Signore');
        if (same(date, ash)) return r('Quaresima', 'violet', 'Mercoledì delle Ceneri');

        // Feste mobili legate alla Pasqua
        if (same(date, add(E, 7))) return r('Tempo di Pasqua', 'white', 'II Domenica di Pasqua – della Divina Misericordia', 'Solennità');
        if (same(date, add(E, 42))) return r('Tempo di Pasqua', 'white', 'Ascensione del Signore', 'Solennità');
        if (same(date, pentecost)) return r('Tempo di Pasqua', 'red', 'Domenica di Pentecoste', 'Solennità');
        if (same(date, add(E, 56))) return r('Tempo ordinario', 'white', 'Santissima Trinità', 'Solennità');
        if (same(date, add(E, 63))) return r('Tempo ordinario', 'white', 'Santissimo Corpo e Sangue di Cristo', 'Solennità');
        if (same(date, add(E, 68))) return r('Tempo ordinario', 'white', 'Sacratissimo Cuore di Gesù', 'Solennità');
        if (same(date, add(advent1, -7))) return r('Tempo ordinario', 'white', 'Nostro Signore Gesù Cristo Re dell\'universo', 'Solennità');

        // Tempi
        var season, color, celebration = null;
        if (date >= advent1 && date < christmas) {
            season = 'Avvento'; color = 'violet';
            var w = Math.floor(diffDays(date, advent1) / 7) + 1;
            if (isSunday) { celebration = ORD[w] + ' Domenica di Avvento'; if (w === 3) { color = 'rose'; celebration += ' (Gaudete)'; } }
        } else if (date >= christmas || date <= baptism) {
            season = 'Tempo di Natale'; color = 'white';
            if (same(date, baptism)) celebration = 'Battesimo del Signore';
            if (date >= christmas) {
                var hf = sundayOnOrAfter(add(christmas, 1));
                if (hf.getUTCFullYear() !== y) hf = d(y, 12, 30); // nessuna domenica tra 26 e 31: si celebra il 30
                if (same(date, hf)) return r(season, 'white', 'Santa Famiglia di Gesù, Maria e Giuseppe', 'Festa');
            }
        } else if (date > ash && date < holyThu) {
            season = 'Quaresima'; color = 'violet';
            var lw = Math.floor(diffDays(date, add(ash, 4)) / 7) + 1;
            if (isSunday) { celebration = ORD[lw] + ' Domenica di Quaresima'; if (lw === 4) { color = 'rose'; celebration += ' (Laetare)'; } }
            if (date > palm) celebration = celebration || 'Settimana Santa';
        } else if (date > E && date < pentecost) {
            season = 'Tempo di Pasqua'; color = 'white';
            if (date < add(E, 7)) celebration = 'Ottava di Pasqua';
            else if (isSunday) celebration = ORD[diffDays(date, E) / 7 + 1] + ' Domenica di Pasqua';
        } else {
            season = 'Tempo ordinario'; color = 'green';
            if (isSunday) {
                var n;
                if (date < ash) n = Math.floor(diffDays(date, baptism) / 7) + 1;
                else n = 34 - Math.floor(diffDays(add(advent1, -7), date) / 7);
                celebration = ORD[n] + ' Domenica del Tempo ordinario';
            }
        }

        // Le solennità fisse prevalgono; le feste non prevalgono sulle domeniche
        var f = fixed[md];
        if (f) {
            var strong = f[2] === 'Solennità' || f[2] === 'Commemorazione';
            var protectedSeason = (season === 'Avvento' || season === 'Quaresima' || season === 'Tempo di Pasqua') && isSunday;
            if ((strong && !protectedSeason) || (!strong && !isSunday)) {
                return r(season, f[1], f[0], f[2]);
            }
        }
        return r(season, color, celebration, isSunday ? 'Domenica' : null);
    }

    // ---------- Rito romano antico (Messale del 1962) ----------
    function tridentine(date) {
        var base = roman(date);
        var y = date.getUTCFullYear();
        var E = easter(y);
        var septuagesima = add(E, -63), ash = add(E, -46), passion = add(E, -14);
        var pentecost = add(E, 49);
        if (date >= septuagesima && date < ash) {
            var names = ['Settuagesima', 'Sessagesima', 'Quinquagesima'];
            var w = Math.floor(diffDays(date, septuagesima) / 7);
            return r('Tempo di Settuagesima', 'violet', date.getUTCDay() === 0 ? 'Domenica di ' + names[w] : null);
        }
        if (same(date, passion)) return r('Tempo di Passione', 'violet', 'I Domenica di Passione');
        if (date > pentecost && date <= add(pentecost, 6)) return r('Ottava di Pentecoste', 'red', 'Ottava di Pentecoste');
        if (base.season === 'Tempo ordinario') {
            base.season = date < E ? 'Tempo dopo l\'Epifania' : 'Tempo dopo Pentecoste';
            if (base.celebration && base.celebration.indexOf('Domenica del Tempo ordinario') !== -1) base.celebration = 'Domenica ' + base.season.replace('Tempo ', '');
        }
        if (base.celebration === 'Commemorazione di tutti i fedeli defunti') base.color = 'black';
        if (base.celebration && base.celebration.indexOf('Venerdì Santo') === 0) base.color = 'black';
        return base;
    }

    // ---------- Rito ambrosiano ----------
    function ambrosian(date) {
        var y = date.getUTCFullYear();
        var E = easter(y);
        var christmas = d(y, 12, 25);
        var advent1 = sundayOnOrAfter(d(y, 11, 12)); // prima domenica dopo San Martino (11/11)
        var lent1 = add(E, -42);                      // la Quaresima ambrosiana inizia di domenica
        var ash = add(E, -46);
        var base = roman(date);
        if (date >= advent1 && date < christmas) {
            var w = Math.floor(diffDays(date, advent1) / 7) + 1;
            return r('Avvento ambrosiano', 'violet', date.getUTCDay() === 0 ? ORD[w] + ' Domenica di Avvento' : null);
        }
        if (same(date, ash)) return r('Tempo ordinario', 'green', 'Nessun Mercoledì delle Ceneri: la Quaresima ambrosiana inizia la domenica');
        if (date > ash && date < lent1) return r('Tempo ordinario', 'green', 'Ultimi giorni prima della Quaresima (\"Carnevalone\")');
        if (date >= lent1 && date < add(E, -7)) {
            var lw = Math.floor(diffDays(date, lent1) / 7) + 1;
            var names = { 2: 'della Samaritana', 3: 'di Abramo', 4: 'del Cieco', 5: 'di Lazzaro' };
            return r('Quaresima ambrosiana', 'violet', date.getUTCDay() === 0 ? ORD[lw] + ' Domenica di Quaresima' + (names[lw] ? ' – ' + names[lw] : '') : null);
        }
        if (base.season === 'Tempo ordinario' && date > E) base.season = 'Tempo dopo Pentecoste';
        if (base.season === 'Tempo ordinario' && date < E) base.season = 'Tempo dopo l\'Epifania';
        if (base.celebration && base.celebration.indexOf('Domenica del Tempo ordinario') !== -1) base.celebration = 'Domenica ' + base.season.replace('Tempo ', '');
        return base;
    }

    var RITES = {
        roman: { label: 'Rito romano', label_en: 'Roman rite', fn: roman },
        'roman-tridentine': { label: 'Rito romano antico (1962)', label_en: 'Roman rite (1962)', fn: tridentine },
        ambrosian: { label: 'Rito ambrosiano', label_en: 'Ambrosian rite', fn: ambrosian }
    };

    function parse(iso) { var p = iso.split('-'); return d(+p[0], +p[1], +p[2]); }

    window.Liturgy = {
        COLORS: COLORS,
        RITES: RITES,
        easter: easter,
        forDate: function (iso, rite) {
            var date = typeof iso === 'string' ? parse(iso) : iso;
            var res = (RITES[rite] || RITES.roman).fn(date);
            res.colorInfo = COLORS[res.color];
            return res;
        },
        todayIso: function () {
            var n = new Date();
            return n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0');
        }
    };
})();
