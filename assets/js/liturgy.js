/* =========================================================
   Pane e Parola – calcolo del tempo liturgico e del colore
   Calcolo algoritmico (data della Pasqua + regole del calendario).
   Copre tempi, domeniche e principali solennità e feste.
   Santi e letture del giorno arrivano dai file in assets/data/liturgia.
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
            1228: ['Santi Innocenti, martiri', 'red', 'Festa'],
            // Feste del calendario romano generale e del proprio d'Italia
            125: ['Conversione di San Paolo, apostolo', 'white', 'Festa'],
            214: ['Santi Cirillo, monaco, e Metodio, vescovo, patroni d\'Europa', 'white', 'Festa'],
            222: ['Cattedra di San Pietro, apostolo', 'white', 'Festa'],
            425: ['San Marco, evangelista', 'red', 'Festa'],
            429: ['Santa Caterina da Siena, vergine e dottore della Chiesa, patrona d\'Italia e d\'Europa', 'white', 'Festa'],
            503: ['Santi Filippo e Giacomo, apostoli', 'red', 'Festa'],
            514: ['San Mattia, apostolo', 'red', 'Festa'],
            531: ['Visitazione della B. V. Maria', 'white', 'Festa'],
            703: ['San Tommaso, apostolo', 'red', 'Festa'],
            711: ['San Benedetto, abate, patrono d\'Europa', 'white', 'Festa'],
            722: ['Santa Maria Maddalena', 'white', 'Festa'],
            723: ['Santa Brigida, religiosa, patrona d\'Europa', 'white', 'Festa'],
            725: ['San Giacomo, apostolo', 'red', 'Festa'],
            809: ['Santa Teresa Benedetta della Croce, vergine e martire, patrona d\'Europa', 'red', 'Festa'],
            810: ['San Lorenzo, diacono e martire', 'red', 'Festa'],
            824: ['San Bartolomeo, apostolo', 'red', 'Festa'],
            908: ['Natività della B. V. Maria', 'white', 'Festa'],
            921: ['San Matteo, apostolo ed evangelista', 'red', 'Festa'],
            929: ['Santi Michele, Gabriele e Raffaele, arcangeli', 'white', 'Festa'],
            1018: ['San Luca, evangelista', 'red', 'Festa'],
            1028: ['Santi Simone e Giuda, apostoli', 'red', 'Festa'],
            1109: ['Dedicazione della Basilica Lateranense', 'white', 'Festa'],
            1130: ['Sant\'Andrea, apostolo', 'red', 'Festa']
        };
        // San Giuseppe e l'Annunciazione si spostano quando cadono di domenica, nella Settimana Santa
        // o nell'Ottava di Pasqua (Norme per l'ordinamento dell'anno liturgico, n. 5 e 60)
        var joseph = d(y, 3, 19), annunciation = d(y, 3, 25);
        if (joseph >= palm && joseph < E) joseph = add(palm, -1);
        else if (joseph.getUTCDay() === 0) joseph = add(joseph, 1);
        if (annunciation >= palm && annunciation <= add(E, 7)) annunciation = add(E, 8);
        else if (annunciation.getUTCDay() === 0) annunciation = add(annunciation, 1);
        var moved = { 319: joseph, 325: annunciation };
        [319, 325].forEach(function (k) {
            var feast = fixed[k];
            delete fixed[k];
            if (same(date, moved[k])) fixed[md] = feast;
        });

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
            // Le feste del Signore prevalgono sulle domeniche del Tempo ordinario; in Italia l'Immacolata resta l'8 dicembre
            var ofTheLord = [202, 806, 914, 1109].indexOf(md) !== -1 && season === 'Tempo ordinario';
            var protectedSeason = (season === 'Avvento' || season === 'Quaresima' || season === 'Tempo di Pasqua') && isSunday && md !== 1208;
            var inOctave = date > E && date < add(E, 7) || date > palm && date < E;
            if (!inOctave && ((strong && !protectedSeason) || (!strong && (!isSunday || ofTheLord)))) {
                return r(season, f[1], f[0], f[2]);
            }
        }
        return r(season, color, celebration, isSunday ? 'Domenica' : null);
    }

    // ---------- Rito ambrosiano ----------
    // Fonti: Messale e Lezionario ambrosiano (struttura dell'anno), it.wikipedia "Rito ambrosiano", Cathopedia.
    // Colori: morello (reso come viola) in Avvento e Quaresima, nessun rosa, rosso nella Settimana Autentica,
    // per l'Eucaristia (Giovedì Santo, Corpus Domini, Sacro Cuore) e nel tempo dopo Pentecoste e dopo il Martirio del Precursore.
    function ambrosian(date) {
        var y = date.getUTCFullYear();
        var E = easter(y);
        var md = (date.getUTCMonth() + 1) * 100 + date.getUTCDate();
        var isSunday = date.getUTCDay() === 0;
        var christmas = d(y, 12, 25);
        var advent1 = sundayOnOrAfter(d(y, 11, 12));       // domenica dopo San Martino (11/11)
        var lent1 = add(E, -42);                           // la Quaresima inizia di domenica
        var palm = add(E, -7), traditio = add(E, -8);
        var pentecost = add(E, 49);
        var epiphany = d(y, 1, 6), baptism = sundayOnOrAfter(add(epiphany, 1));
        var martyr = d(y, 8, 29);
        var dedication = add(sundayOnOrAfter(d(y, 10, 1)), 14); // terza domenica di ottobre
        var christKing = add(advent1, -7);
        var base = roman(date);

        var fixed = {
            1207: ['Ordinazione di sant\'Ambrogio, vescovo e dottore della Chiesa, patrono della diocesi', 'white', 'Solennità'],
            1208: ['Immacolata Concezione della B. V. Maria', 'white', 'Solennità'],
            1225: ['Natale del Signore', 'white', 'Solennità'],
            101: ['Ottava del Natale nella Circoncisione del Signore', 'white', 'Solennità'],
            106: ['Epifania del Signore', 'white', 'Solennità'],
            118: ['Cattedra di San Pietro, apostolo', 'white', 'Festa'],
            125: ['Conversione di San Paolo, apostolo', 'white', 'Festa'],
            1216: ['Commemorazione dell\'annuncio a San Giuseppe', 'violet', null],
            319: ['San Giuseppe, sposo della B. V. Maria', 'white', 'Solennità'],
            325: ['Annunciazione del Signore', 'white', 'Solennità'],
            624: ['Natività di San Giovanni il Precursore', 'white', 'Solennità'],
            629: ['Santi Pietro e Paolo, apostoli', 'red', 'Solennità'],
            815: ['Assunzione della B. V. Maria', 'white', 'Solennità'],
            829: ['Martirio di San Giovanni il Precursore', 'red', 'Festa'],
            1101: ['Tutti i Santi', 'white', 'Solennità'],
            1102: ['Commemorazione di tutti i fedeli defunti', 'violet', 'Commemorazione'],
            1104: ['San Carlo Borromeo, vescovo', 'white', 'Solennità'],
            // Feste del calendario ambrosiano (Messale Ambrosiano 2024, Proprio dei santi)
            1111: ['San Martino di Tours, vescovo', 'white', 'Festa'],
            1130: ['Sant\'Andrea, apostolo', 'red', 'Festa'],
            214: ['Santi Cirillo, monaco, e Metodio, vescovo, patroni d\'Europa', 'white', 'Festa'],
            425: ['San Marco, evangelista', 'red', 'Festa'],
            429: ['Santa Caterina da Siena, vergine e dottore della Chiesa, patrona d\'Italia e d\'Europa', 'white', 'Festa'],
            503: ['Santi Filippo e Giacomo, apostoli', 'red', 'Festa'],
            509: ['Elevazione dei corpi dei santi Ambrogio, Gervaso e Protaso', 'red', 'Festa'],
            514: ['San Mattia, apostolo', 'red', 'Festa'],
            531: ['Visitazione della B. V. Maria', 'white', 'Festa'],
            611: ['San Barnaba, apostolo', 'red', 'Festa'],
            703: ['San Tommaso, apostolo', 'red', 'Festa'],
            711: ['San Benedetto, abate, patrono d\'Europa', 'white', 'Festa'],
            722: ['Santa Maria Maddalena', 'white', 'Festa'],
            723: ['Santa Brigida, religiosa, patrona d\'Europa', 'white', 'Festa'],
            725: ['San Giacomo, apostolo', 'red', 'Festa'],
            806: ['Trasfigurazione del Signore', 'white', 'Festa'],
            809: ['Santa Teresa Benedetta della Croce, vergine e martire, patrona d\'Europa', 'red', 'Festa'],
            810: ['San Lorenzo, diacono e martire', 'red', 'Festa'],
            824: ['San Bartolomeo, apostolo', 'red', 'Festa'],
            908: ['Natività della B. V. Maria', 'white', 'Festa'],
            914: ['Esaltazione della Santa Croce', 'red', 'Festa'],
            921: ['San Matteo, apostolo ed evangelista', 'red', 'Festa'],
            925: ['Sant\'Anatalo e tutti i santi vescovi milanesi', 'white', 'Festa'],
            929: ['Santi Michele, Gabriele e Raffaele, arcangeli', 'white', 'Festa'],
            1018: ['San Luca, evangelista', 'red', 'Festa'],
            1028: ['Santi Simone e Giuda, apostoli', 'red', 'Festa'],
            1109: ['Dedicazione della Basilica Lateranense', 'white', 'Festa']
        };
        // Annunciazione e San Giuseppe dal sabato in Traditione Symboli all'Ottava di Pasqua: passano al lunedì dopo la
        // II domenica di Pasqua (San Giuseppe al martedì, se il lunedì è occupato). Messale Ambrosiano, 19 marzo.
        var hit = function (day) { return day >= traditio && day <= add(E, 7); };
        var annHit = hit(d(y, 3, 25)), josHit = hit(d(y, 3, 19));
        if (annHit && same(date, add(E, 8))) fixed[md] = fixed[325];
        if (josHit && same(date, add(E, annHit ? 9 : 8))) fixed[md] = fixed[319];
        // Se il 7 dicembre è domenica, l'Ordinazione di sant'Ambrogio si anticipa al sabato 6 (così nel 2025)
        if (md === 1206 && d(y, 12, 7).getUTCDay() === 0) fixed[1206] = fixed[1207];
        // «La domenica cede soltanto alle solennità e alle feste del Signore» (Norme generali ambrosiane, n. 4):
        // una solennità della Vergine o dei santi che cade di domenica passa al lunedì (decreto per l'Assunta del 2021)
        var yest = add(date, -1), ymd = (yest.getUTCMonth() + 1) * 100 + yest.getUTCDate();
        if (yest.getUTCDay() === 0 && [1208, 319, 624, 629, 815].indexOf(ymd) !== -1 && !fixed[md]) fixed[md] = fixed[ymd];

        // Settimana Autentica e Pasqua
        if (same(date, palm)) return r('Settimana Autentica', 'red', 'Domenica delle Palme nella Passione del Signore');
        if (same(date, traditio)) return r('Quaresima ambrosiana', 'red', 'Sabato in Traditione Symboli');
        if (same(date, add(E, -3))) return r('Triduo pasquale', 'red', 'Giovedì della Settimana Autentica – Cena del Signore');
        if (same(date, add(E, -2))) return r('Triduo pasquale', 'red', 'Venerdì della Settimana Autentica – Passione del Signore');
        if (same(date, add(E, -1))) return r('Triduo pasquale', 'red', 'Sabato della Settimana Autentica – Veglia pasquale (la sera, in bianco)');
        if (date > palm && date < add(E, -3)) return r('Settimana Autentica', 'red', null);
        if (same(date, E)) return r('Tempo di Pasqua', 'white', 'Pasqua di Risurrezione', 'Solennità');
        if (same(date, add(E, 7))) return r('Tempo di Pasqua', 'white', 'Domenica in Albis depositis', 'Domenica');
        if (same(date, add(E, 39))) return r('Tempo di Pasqua', 'white', 'Ascensione del Signore', 'Solennità');
        if (same(date, add(E, 42))) return r('Tempo di Pasqua', 'white', 'Domenica dopo l\'Ascensione', 'Domenica');
        if (same(date, pentecost)) return r('Tempo di Pasqua', 'red', 'Pentecoste', 'Solennità');
        if (same(date, add(E, 56))) return r('Tempo dopo Pentecoste', 'white', 'Santissima Trinità', 'Solennità');
        if (same(date, add(E, 60))) return r('Tempo dopo Pentecoste', 'red', 'Santissimo Corpo e Sangue di Cristo', 'Solennità');
        if (same(date, add(E, 68))) return r('Tempo dopo Pentecoste', 'red', 'Sacratissimo Cuore di Gesù', 'Solennità');
        if (same(date, dedication)) return r('Tempo dopo la Dedicazione', 'white', 'Dedicazione del Duomo di Milano, chiesa madre di tutti i fedeli ambrosiani', 'Solennità');
        if (same(date, christKing)) return r('Tempo dopo la Dedicazione', 'white', 'Nostro Signore Gesù Cristo Re dell\'universo', 'Solennità');

        var season, color, celebration = null;
        if (date >= advent1 && date < christmas) {
            season = 'Avvento ambrosiano'; color = 'violet';
            var w = Math.floor(diffDays(date, advent1) / 7) + 1;
            var adv = ['', 'della venuta del Signore', 'dei figli del Regno', 'delle profezie adempiute', 'dell\'ingresso del Messia', 'del Precursore', 'dell\'Incarnazione o della divina maternità della B. V. Maria'];
            if (isSunday) {
                celebration = w === 6 ? 'Domenica dell\'Incarnazione o della divina maternità della B. V. Maria' : ORD[w] + ' Domenica di Avvento – ' + adv[w];
                if (w === 6) color = 'white';
            }
            else if (md >= 1217 && md <= 1223) celebration = 'Feria prenatalizia «dell\'Accolto»';
        } else if (date >= christmas || date <= baptism) {
            season = 'Tempo di Natale'; color = 'white';
            if (same(date, baptism)) celebration = 'Battesimo del Signore';
        } else if (date > baptism && date < lent1) {
            season = 'Tempo dopo l\'Epifania'; color = 'green';
            if (isSunday) {
                var lastJan = add(d(y, 1, 31), -d(y, 1, 31).getUTCDay());
                if (same(date, lastJan)) { celebration = 'Santa Famiglia di Gesù, Maria e Giuseppe'; color = 'white'; }
                else if (same(date, add(lent1, -7))) celebration = 'Ultima Domenica dopo l\'Epifania, detta «del perdono»';
                else if (same(date, add(lent1, -14))) celebration = 'Penultima Domenica dopo l\'Epifania, detta «della divina clemenza»';
                else celebration = ORD[Math.floor(diffDays(date, baptism) / 7) + 1] + ' Domenica dopo l\'Epifania';
            }
        } else if (date >= lent1 && date < palm) {
            season = 'Quaresima ambrosiana'; color = 'violet';
            var lw = Math.floor(diffDays(date, lent1) / 7) + 1;
            var names = { 1: 'all\'inizio di Quaresima', 2: 'della Samaritana', 3: 'di Abramo', 4: 'del Cieco', 5: 'di Lazzaro' };
            if (isSunday) celebration = ORD[lw] + ' Domenica di Quaresima – ' + names[lw];
            else if (date.getUTCDay() === 5) celebration = 'Venerdì aliturgico (non si celebra la Messa)';
        } else if (date > E && date <= pentecost) {
            season = 'Tempo di Pasqua'; color = 'white';
            if (date < add(E, 7)) celebration = 'Settimana in Albis';
            else if (isSunday) celebration = ORD[diffDays(date, E) / 7 + 1] + ' Domenica di Pasqua';
        } else if (date > pentecost && date < martyr) {
            season = 'Tempo dopo Pentecoste'; color = 'red';
            // la domenica dopo Pentecoste è la Santissima Trinità: la II è la seconda domenica dopo Pentecoste
            if (isSunday) celebration = diffDays(martyr, date) <= 7 ? 'Domenica che precede il Martirio di San Giovanni il Precursore'
                : ORD[Math.floor(diffDays(date, pentecost) / 7)] + ' Domenica dopo Pentecoste';
        } else if (date >= martyr && date < dedication) {
            season = 'Tempo dopo il Martirio di San Giovanni il Precursore'; color = 'red';
            if (isSunday) celebration = ORD[Math.floor(diffDays(date, martyr) / 7) + 1] + ' Domenica dopo il Martirio';
        } else {
            season = 'Tempo dopo la Dedicazione'; color = 'green';
            if (isSunday) celebration = ORD[Math.floor(diffDays(date, dedication) / 7)] + ' Domenica dopo la Dedicazione';
        }

        var f = fixed[md];
        if (f) {
            var protectedTime = (season === 'Quaresima ambrosiana' && f[2] !== 'Solennità') || date >= palm && date <= add(E, 7);
            // Di domenica prevale la domenica, tranne Natale, Circoncisione ed Epifania (es. 1/11/2026: II Domenica dopo la Dedicazione)
            var sundayWins = isSunday && [1225, 101, 106].indexOf(md) === -1;
            if (!protectedTime && !sundayWins) return r(season, f[1], f[0], f[2]);
        }
        // Feste romane che valgono anche per il calendario ambrosiano (es. Santo Stefano, Presentazione)
        if (base.rank === 'Festa' && !isSunday && season !== 'Quaresima ambrosiana' && /Santo Stefano|San Giovanni, apostolo|Santi Innocenti|Presentazione|Trasfigurazione|Esaltazione/.test(base.celebration)) {
            return r(season, base.color, base.celebration, base.rank);
        }
        return r(season, color, celebration, isSunday ? 'Domenica' : null);
    }

    var RITES = {
        roman: { label: 'Rito romano', label_en: 'Roman rite', fn: roman },
        ambrosian: { label: 'Rito ambrosiano', label_en: 'Ambrosian rite', fn: ambrosian }
    };


    // ---------- Settimana del salterio (Liturgia delle Ore, ciclo di quattro settimane) ----------
    // Restituisce 1-4, oppure 0 nei giorni con salmi propri (ottava di Natale, ottava di Pasqua,
    // per l'ambrosiano anche ferie prenatalizie e Settimana Autentica). Regole: Principi e norme
    // per la Liturgia delle Ore (romana n. 133, ambrosiana n. 134-135): il ciclo riparte dalla
    // I settimana alla prima domenica di Avvento, alla prima settimana del Tempo ordinario e alla
    // prima domenica di Quaresima; dalla II domenica di Pasqua riparte dalla II settimana;
    // nel Tempo ordinario segue il numero della settimana.
    function psalterWeek(date, rite) {
        var amb = rite === 'ambrosian';
        var y = date.getUTCFullYear(), E = easter(y);
        var christmas = d(y, 12, 25);
        var advent1 = amb ? sundayOnOrAfter(d(y, 11, 12)) : add(sundayBefore(christmas), -21);
        var romanAdvent1 = add(sundayBefore(christmas), -21);
        var lent1 = add(E, -42), ash = add(E, -46), pentecost = add(E, 49);
        var baptism = sundayOnOrAfter(add(d(y, 1, 6), 1));
        var cyc = function (n) { return ((n - 1) % 4 + 4) % 4 + 1; };
        var weekFrom = function (start) { return Math.floor(diffDays(date, start) / 7) + 1; };
        var md = (date.getUTCMonth() + 1) * 100 + date.getUTCDate();

        if (md >= 1225 || md <= 101) return 0;                       // ottava di Natale
        if (date >= advent1) {                                        // Avvento
            if (amb && md >= 1217) return 0;                          // ferie prenatalizie ambrosiane
            return cyc(weekFrom(advent1));
        }
        if (date < baptism) {                                         // tempo di Natale dopo il 1° gennaio
            var holyFamily = sundayOnOrAfter(d(y - 1, 12, 26));
            if (diffDays(holyFamily, d(y - 1, 12, 31)) > 0) holyFamily = d(y - 1, 12, 30);
            return cyc(weekFrom(add(holyFamily, -holyFamily.getUTCDay())));
        }
        var lentStart = amb ? lent1 : ash;
        if (date < lentStart) return cyc(weekFrom(baptism));          // Tempo ordinario prima della Quaresima
        if (date < lent1) return 4;                                   // dalle Ceneri al sabato: IV settimana
        if (date < E) {
            if (amb && date >= add(E, -7)) return 0;                  // Settimana Autentica
            return cyc(weekFrom(lent1));
        }
        if (date < add(E, 7)) return 0;                               // ottava di Pasqua
        if (date <= pentecost) return cyc(weekFrom(E));               // Tempo di Pasqua (II domenica -> II)
        // Tempo ordinario dopo Pentecoste: la settimana 34 è quella che precede l'Avvento romano
        var n = 34 - Math.floor(diffDays(add(romanAdvent1, -1), date) / 7);
        return cyc(n);
    }

    function parse(iso) { var p = iso.split('-'); return d(+p[0], +p[1], +p[2]); }

    window.Liturgy = {
        COLORS: COLORS,
        RITES: RITES,
        easter: easter,
        psalterWeek: function (iso, rite) { return psalterWeek(typeof iso === 'string' ? parse(iso) : iso, rite); },
        forDate: function (iso, rite) {
            var date = typeof iso === 'string' ? parse(iso) : iso;
            var res = (RITES[rite] || RITES.roman).fn(date);
            res.colorInfo = COLORS[res.color];
            // In inglese tempo e celebrazione passano dal traduttore di liturgy-en.js (se caricato)
            if (window.CC && window.CC.lang() === 'en' && window.LiturgyEN) {
                res.season_it = res.season; res.celebration_it = res.celebration;
                res.season = window.LiturgyEN.title(res.season) || res.season;
                if (res.celebration) res.celebration = window.LiturgyEN.title(res.celebration) || res.celebration;
            }
            return res;
        },
        todayIso: function () {
            var n = new Date();
            return n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0');
        }
    };
})();
