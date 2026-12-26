/* =========================================================
   Pane e Parola – liturgia in inglese
   1) LiturgyEN.title(): traduce titoli dei giorni, tempi, gradi e nomi dei santi
      (regole + dizionario; se non riconosce il testo restituisce null e si mostra l'italiano).
   2) LiturgyEN.sections(): sostituisce le letture con il testo della World English Bible
      (Catholic Edition, dominio pubblico) partendo dai riferimenti CEI.
      Le preghiere della Messa (colletta, antifone, prefazio…) restano in italiano:
      la traduzione liturgica inglese ufficiale (ICEL) è protetta da copyright.
   ========================================================= */
(function () {
    'use strict';

    var WEEKDAYS = { 'lunedi': 'Monday', 'martedi': 'Tuesday', 'mercoledi': 'Wednesday', 'giovedi': 'Thursday', 'venerdi': 'Friday', 'sabato': 'Saturday', 'domenica': 'Sunday' };
    var MONTHS = { gennaio: 'January', febbraio: 'February', marzo: 'March', aprile: 'April', maggio: 'May', giugno: 'June', luglio: 'July', agosto: 'August', settembre: 'September', ottobre: 'October', novembre: 'November', dicembre: 'December' };
    var ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12, xiii: 13, xiv: 14, xv: 15, xvi: 16, xvii: 17, xviii: 18, xix: 19, xx: 20, xxi: 21, xxii: 22, xxiii: 23, xxiv: 24, xxv: 25, xxvi: 26, xxvii: 27, xxviii: 28, xxix: 29, xxx: 30, xxxi: 31, xxxii: 32, xxxiii: 33, xxxiv: 34 };
    var ORDWORDS = { primo: 1, secondo: 2, terzo: 3, quarto: 4, quinto: 5, sesto: 6, settimo: 7, ottavo: 8 };

    function ordinal(n) {
        var s = ['th', 'st', 'nd', 'rd'], v = n % 100;
        return n + (s[(v - 20) % 10] || s[v] || s[0]);
    }
    function ord(roman) { var n = ROMAN[roman]; return n ? ordinal(n) : roman.toUpperCase(); }

    var SEASONS = {
        'avvento': 'Advent', 'avvento ambrosiano': 'Ambrosian Advent', 'tempo di natale': 'Christmas Time', 'natale': 'Christmas',
        'quaresima': 'Lent', 'quaresima ambrosiana': 'Ambrosian Lent', 'triduo pasquale': 'Easter Triduum', 'tempo di pasqua': 'Easter Time',
        'pasqua': 'Easter', 'tempo ordinario': 'Ordinary Time', 'del tempo ordinario': 'in Ordinary Time',
        'settimana autentica': 'Authentic Week (Holy Week)', 'tempo dopo l\'epifania': 'Time after Epiphany',
        'tempo dopo pentecoste': 'Time after Pentecost', 'tempo dopo la dedicazione': 'Time after the Dedication',
        'tempo dopo il martirio di san giovanni il precursore': 'Time after the Martyrdom of Saint John the Forerunner',
        'tempo di natale ambrosiano': 'Christmas Time'
    };

    // Celebrazioni con un nome proprio (testo normalizzato: minuscole, senza accenti, apostrofo semplice)
    var FIXED = {
        'natale del signore': 'The Nativity of the Lord',
        'epifania del signore': 'The Epiphany of the Lord',
        'battesimo del signore': 'The Baptism of the Lord',
        'presentazione del signore': 'The Presentation of the Lord',
        'annunciazione del signore': 'The Annunciation of the Lord',
        'trasfigurazione del signore': 'The Transfiguration of the Lord',
        'ascensione del signore': 'The Ascension of the Lord',
        'esaltazione della santa croce': 'The Exaltation of the Holy Cross',
        'maria santissima madre di dio': 'Mary, the Holy Mother of God',
        'immacolata concezione della beata vergine maria': 'The Immaculate Conception of the Blessed Virgin Mary',
        'immacolata concezione della b. v. maria': 'The Immaculate Conception of the Blessed Virgin Mary',
        'immacolata concezione della b.v. maria': 'The Immaculate Conception of the Blessed Virgin Mary',
        'immacolata concezione della b.v.maria': 'The Immaculate Conception of the Blessed Virgin Mary',
        'assunzione della b. v. maria': 'The Assumption of the Blessed Virgin Mary',
        'assunzione della beata vergine maria': 'The Assumption of the Blessed Virgin Mary',
        'beata vergine maria di loreto': 'Our Lady of Loreto',
        'beata maria vergine di guadalupe': 'Our Lady of Guadalupe',
        'beata vergine maria di guadalupe': 'Our Lady of Guadalupe',
        'san giuseppe, sposo della b. v. maria': 'Saint Joseph, Spouse of the Blessed Virgin Mary',
        'nativita di san giovanni battista': 'The Nativity of Saint John the Baptist',
        'nativita di san giovanni il precursore': 'The Nativity of Saint John the Forerunner',
        'martirio di san giovanni il precursore': 'The Martyrdom of Saint John the Forerunner',
        'santi pietro e paolo, apostoli': 'Saints Peter and Paul, Apostles',
        'san francesco d\'assisi, patrono d\'italia': 'Saint Francis of Assisi, Patron of Italy',
        'tutti i santi': 'All Saints',
        'commemorazione di tutti i fedeli defunti': 'The Commemoration of All the Faithful Departed (All Souls)',
        'santo stefano, primo martire': 'Saint Stephen, the First Martyr',
        'santo stefano, protomartire': 'Saint Stephen, the First Martyr',
        'san giovanni, apostolo ed evangelista': 'Saint John, Apostle and Evangelist',
        'santi innocenti, martiri': 'The Holy Innocents, Martyrs',
        'santi innocenti martiri': 'The Holy Innocents, Martyrs',
        'santa famiglia di gesu, maria e giuseppe': 'The Holy Family of Jesus, Mary and Joseph',
        'santa famiglia di gesu\', maria e giuseppe': 'The Holy Family of Jesus, Mary and Joseph',
        'santa famiglia di gesu\', maria e giuseppe, festa': 'The Holy Family of Jesus, Mary and Joseph – Feast',
        'santissimo nome di gesu': 'The Most Holy Name of Jesus',
        'santissima trinita': 'The Most Holy Trinity',
        'santissimo corpo e sangue di cristo': 'The Most Holy Body and Blood of Christ (Corpus Christi)',
        'sacratissimo cuore di gesu': 'The Most Sacred Heart of Jesus',
        'nostro signore gesu cristo re dell\'universo': 'Our Lord Jesus Christ, King of the Universe',
        'domenica di pentecoste': 'Pentecost Sunday', 'pentecoste': 'Pentecost',
        'mercoledi delle ceneri': 'Ash Wednesday',
        'domenica delle palme e della passione del signore': 'Palm Sunday of the Passion of the Lord',
        'domenica delle palme nella passione del signore': 'Palm Sunday of the Passion of the Lord',
        'domenica di pasqua': 'Easter Sunday', 'risurrezione del signore': 'The Resurrection of the Lord',
        'pasqua di risurrezione': 'Easter Sunday of the Resurrection',
        'della divina misericordia': 'Divine Mercy Sunday',
        'giovedi santo': 'Holy Thursday', 'messa nella cena del signore': 'Mass of the Lord\'s Supper',
        'venerdi santo': 'Good Friday', 'passione del signore': 'The Passion of the Lord',
        'sabato santo': 'Holy Saturday', 'veglia pasquale (la sera)': 'Easter Vigil (in the evening)',
        'veglia pasquale (la sera, in bianco)': 'Easter Vigil (in the evening, in white)',
        'settimana santa': 'Holy Week', 'ottava di pasqua': 'Octave of Easter', 'settimana in albis': 'Easter Week (in Albis)',
        'domenica in albis depositis': 'Sunday in Albis depositis (2nd Sunday of Easter)',
        'domenica dopo l\'ascensione': 'Sunday after the Ascension',
        'sabato in traditione symboli': 'Saturday in Traditione Symboli',
        'cena del signore': 'The Lord\'s Supper',
        'giovedi della settimana autentica': 'Thursday of Authentic Week', 'venerdi della settimana autentica': 'Friday of Authentic Week',
        'sabato della settimana autentica': 'Saturday of Authentic Week',
        'dedicazione del duomo di milano, chiesa madre di tutti i fedeli ambrosiani': 'Dedication of Milan Cathedral, mother church of all the Ambrosian faithful',
        'ordinazione di sant\'ambrogio, vescovo e dottore della chiesa, patrono della diocesi': 'Ordination of Saint Ambrose, Bishop and Doctor of the Church, Patron of the Diocese',
        'ordinazione di sant\'ambrogio': 'Ordination of Saint Ambrose',
        'ottava del natale nella circoncisione del signore': 'Octave of Christmas, the Circumcision of the Lord',
        'ottava del natale del signore': 'Octave of the Nativity of the Lord',
        'cattedra di san pietro, apostolo': 'The Chair of Saint Peter, Apostle', 'cattedra di san pietro apostolo': 'The Chair of Saint Peter, Apostle',
        'conversione di san paolo, apostolo': 'The Conversion of Saint Paul, Apostle',
        'commemorazione dell\'annuncio a san giuseppe': 'Commemoration of the Annunciation to Saint Joseph',
        'san carlo borromeo, vescovo': 'Saint Charles Borromeo, Bishop',
        'domenica dell\'incarnazione': 'Sunday of the Incarnation',
        'domenica dell\'incarnazione o della divina maternita della b. v. maria': 'Sunday of the Incarnation, or of the Divine Motherhood of the Blessed Virgin Mary',
        'domenica che precede il martirio di san giovanni il precursore': 'Sunday before the Martyrdom of Saint John the Forerunner',
        'santa caterina da siena, vergine e dottore della chiesa, patrona d\'italia e d\'europa': 'Saint Catherine of Siena, Virgin and Doctor of the Church, Patron of Italy and Europe',
        'santa brigida, religiosa, patrona d\'europa': 'Saint Bridget, Religious, Patron of Europe',
        'santa teresa benedetta della croce, vergine e martire, patrona d\'europa': 'Saint Teresa Benedicta of the Cross, Virgin and Martyr, Patron of Europe',
        'santi cirillo, monaco, e metodio, vescovo, patroni d\'europa': 'Saints Cyril, Monk, and Methodius, Bishop, Patrons of Europe',
        'san benedetto, abate, patrono d\'europa': 'Saint Benedict, Abbot, Patron of Europe',
        'visitazione della b. v. maria': 'The Visitation of the Blessed Virgin Mary',
        'nativita della b. v. maria': 'The Nativity of the Blessed Virgin Mary',
        'santi michele, gabriele e raffaele, arcangeli': 'Saints Michael, Gabriel and Raphael, Archangels',
        'dedicazione della basilica lateranense': 'The Dedication of the Lateran Basilica',
        'sant\'anatalo e tutti i santi vescovi milanesi': 'Saint Anatalus and all the holy Bishops of Milan',
        'elevazione dei corpi dei santi ambrogio, gervaso e protaso': 'Elevation of the Bodies of Saints Ambrose, Gervase and Protase',
        'feria prenatalizia «dell\'accolto»': 'Pre-Christmas weekday «of the Accolto»',
        'messa feriale al mattino': 'Weekday Mass in the morning',
        'liturgia vigiliare vespertina': 'Evening Vigil Liturgy',
        'liturgia vigiliare vespertina del natale del signore': 'Evening Vigil Liturgy of the Nativity of the Lord',
        'messa della vigilia del natale del signore': 'Vigil Mass of the Nativity of the Lord',
        'messa nella notte del natale del signore': 'Mass during the Night of the Nativity of the Lord',
        'messa della vigilia epifania del signore': 'Vigil Mass of the Epiphany of the Lord',
        'messa vespertina nella vigilia': 'Vigil Mass', 'messa nella notte': 'Mass during the Night',
        'messa dell\'aurora': 'Mass at Dawn', 'messa del giorno': 'Mass during the Day',
        'feria del tempo di natale': 'Weekday of Christmas Time', 'lunedi del tempo di natale': 'Monday of Christmas Time',
        'domenica dopo l\'ottava del natale del signore': 'Sunday after the Octave of Christmas',
        'domenica fra l\'ottava di natale': 'Sunday within the Octave of Christmas',
        'santi antenati di gesu cristo': 'The Holy Ancestors of Jesus Christ',
        'venerdi aliturgico (non si celebra la messa)': 'Aliturgical Friday (no Mass is celebrated)',
        'santi basilio magno e gregorio nazianzeno, vescovi e dottori della chiesa': 'Saints Basil the Great and Gregory Nazianzen, Bishops and Doctors of the Church',
        'ultima domenica dopo l\'epifania, detta «del perdono»': 'Last Sunday after Epiphany, «of Forgiveness»',
        'della venuta del signore': 'of the Coming of the Lord', 'dei figli del regno': 'of the Children of the Kingdom',
        'delle profezie adempiute': 'of the Fulfilled Prophecies', 'dell\'ingresso del messia': 'of the Entry of the Messiah',
        'del precursore': 'of the Forerunner', 'dell\'incarnazione o della divina maternita della b. v. maria': 'of the Incarnation, or of the Divine Motherhood of the Blessed Virgin Mary',
        'all\'inizio di quaresima': 'at the beginning of Lent', 'della samaritana': 'of the Samaritan Woman', 'di abramo': 'of Abraham',
        'del cieco': 'of the Man Born Blind', 'di lazzaro': 'of Lazarus', 'messa vespertina nella vigilia': 'Vigil Mass',
        'penultima domenica dopo l\'epifania, detta «della divina clemenza»': 'Second-to-last Sunday after Epiphany, «of Divine Clemency»'
    };

    var GRADES = {
        'solennita': 'Solemnity', 'festa': 'Feast', 'memoria': 'Memorial', 'memoria facoltativa': 'Optional Memorial',
        'memoria obbligatoria': 'Memorial', 'commemorazione': 'Commemoration', 'domenica': 'Sunday', 'feria': 'Weekday'
    };

    // Nomi propri dei santi (italiano -> inglese). I nomi non elencati restano come sono.
    var NAMES = {
        abacuc: 'Habakkuk', abramo: 'Abraham', adriano: 'Adrian', agata: 'Agatha', aggeo: 'Haggai', agnese: 'Agnes', agostino: 'Augustine',
        alberto: 'Albert', alessandro: 'Alexander', alfonso: 'Alphonsus', ambrogio: 'Ambrose', anastasio: 'Anastasius', andrea: 'Andrew',
        angela: 'Angela', anna: 'Anne', anselmo: 'Anselm', antonio: 'Anthony', apollinare: 'Apollinaris', atanasio: 'Athanasius',
        barbara: 'Barbara', barnaba: 'Barnabas', bartolomeo: 'Bartholomew', basilio: 'Basil', beda: 'Bede', benedetto: 'Benedict',
        bernardo: 'Bernard', bernardino: 'Bernardine', biagio: 'Blaise', bonaventura: 'Bonaventure', bonifacio: 'Boniface', brigida: 'Bridget',
        bruno: 'Bruno', caio: 'Caius', callisto: 'Callistus', camillo: 'Camillus', carlo: 'Charles', caterina: 'Catherine', cecilia: 'Cecilia',
        chiara: 'Clare', cipriano: 'Cyprian', cirillo: 'Cyril', clemente: 'Clement', colomba: 'Columba', cornelio: 'Cornelius',
        cosma: 'Cosmas', damaso: 'Damasus', damiano: 'Damian', daniele: 'Daniel', davide: 'David', dionigi: 'Denis', domenico: 'Dominic',
        edmondo: 'Edmund', efrem: 'Ephrem', elena: 'Helen', elia: 'Elijah', elisabetta: 'Elizabeth', ermete: 'Hermes', eugenio: 'Eugene',
        eusebio: 'Eusebius', fabiano: 'Fabian', felice: 'Felix', filippo: 'Philip', francesca: 'Frances', francesco: 'Francis',
        gabriele: 'Gabriel', gennaro: 'Januarius', geremia: 'Jeremiah', gerolamo: 'Jerome', girolamo: 'Jerome', gertrude: 'Gertrude',
        giacomo: 'James', gioacchino: 'Joachim', giorgio: 'George', giosafat: 'Josaphat', giovanna: 'Joan', giovanni: 'John',
        giuda: 'Jude', giuliano: 'Julian', giuseppe: 'Joseph', giustino: 'Justin', gregorio: 'Gregory', ignazio: 'Ignatius', igino: 'Hyginus',
        ilario: 'Hilary', ireneo: 'Irenaeus', isidoro: 'Isidore', lazzaro: 'Lazarus', leone: 'Leo', lorenzo: 'Lawrence', luca: 'Luke',
        lucia: 'Lucy', luigi: 'Aloysius', malachia: 'Malachi', marcello: 'Marcellus', marcellino: 'Marcellinus', marco: 'Mark',
        margherita: 'Margaret', maria: 'Mary', marta: 'Martha', martino: 'Martin', massimiliano: 'Maximilian', massimo: 'Maximus',
        matteo: 'Matthew', mattia: 'Matthias', michea: 'Micah', michele: 'Michael', monica: 'Monica', naum: 'Nahum', nicola: 'Nicholas',
        norberto: 'Norbert', paolo: 'Paul', patrizio: 'Patrick', pietro: 'Peter', policarpo: 'Polycarp', raffaele: 'Raphael',
        raimondo: 'Raymond', rita: 'Rita', roberto: 'Robert', romualdo: 'Romuald', rosa: 'Rose', saba: 'Sabbas', scolastica: 'Scholastica',
        sebastiano: 'Sebastian', silvestro: 'Sylvester', simone: 'Simon', sisto: 'Sixtus', sofonia: 'Zephaniah', stefano: 'Stephen',
        teresa: 'Teresa', tommaso: 'Thomas', timoteo: 'Timothy', tito: 'Titus', valentino: 'Valentine', valeriano: 'Valerian',
        vincenzo: 'Vincent', zefirino: 'Zephyrinus', zaccaria: 'Zechariah', saverio: 'Xavier', damasceno: 'Damascene', croce: 'the Cross',
        magno: 'the Great', nazianzeno: 'Nazianzen', canisio: 'Canisius', diego: 'Diego', beckett: 'Becket', sincletica: 'Syncletica',
        secondina: 'Secondina', potito: 'Potitus', arcadio: 'Arcadius', antenati: 'Ancestors', innocenti: 'Innocents'
    };
    var ROLES = [
        ['vescovi e dottori della chiesa', 'Bishops and Doctors of the Church'], ['vescovo e dottore della chiesa', 'Bishop and Doctor of the Church'],
        ['presbitero e dottore della chiesa', 'Priest and Doctor of the Church'], ['sacerdote e dottore della chiesa', 'Priest and Doctor of the Church'],
        ['diacono e dottore della chiesa', 'Deacon and Doctor of the Church'], ['vergine e dottore della chiesa', 'Virgin and Doctor of the Church'],
        ['dottore della chiesa', 'Doctor of the Church'], ['vescovo e martire', 'Bishop and Martyr'], ['vescovi e martiri', 'Bishops and Martyrs'],
        ['presbitero e martire', 'Priest and Martyr'], ['sacerdote e martire', 'Priest and Martyr'], ['papa e martire', 'Pope and Martyr'],
        ['vergine e martire', 'Virgin and Martyr'], ['diacono e martire', 'Deacon and Martyr'], ['religioso e martire', 'Religious and Martyr'],
        ['apostolo ed evangelista', 'Apostle and Evangelist'], ['apostoli', 'Apostles'], ['apostolo', 'Apostle'], ['evangelista', 'Evangelist'],
        ['presbiteri', 'Priests'], ['presbitero', 'Priest'], ['sacerdote', 'Priest'], ['vescovi', 'Bishops'], ['vescovo', 'Bishop'],
        ['papa', 'Pope'], ['martiri', 'Martyrs'], ['martire', 'Martyr'], ['vergine', 'Virgin'], ['abate', 'Abbot'], ['badessa', 'Abbess'],
        ['monaco', 'Monk'], ['eremita', 'Hermit'], ['diacono', 'Deacon'], ['religiosa', 'Religious'], ['religioso', 'Religious'],
        ['profeta', 'Prophet'], ['re', 'King'], ['vedova', 'Widow'], ['protomartire', 'the First Martyr'], ['e compagni', 'and Companions']
    ];

    function norm(s) {
        return String(s || '').replace(/[’‘`]/g, '\'').replace(/\s+/g, ' ').trim().toLowerCase()
            .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/gesu'/g, 'gesu');
    }
    function cap(w) { return w.charAt(0).toUpperCase() + w.slice(1); }

    function season(t) {
        return SEASONS[t] || (t.indexOf('tempo di ') === 0 && SEASONS[t.slice(9)]) || null;
    }

    var CONNECT = { e: 'and', ed: 'and', o: 'or', di: 'of', da: 'of', della: 'of', del: 'of', de: 'de', 'dell\'': 'of', d: 'of' };
    function saint(t, orig) {
        var m = t.match(/^(santa|santi|sante|santo|sant'|san|beata|beati|beato)\s*(.+)$/);
        if (!m) return null;
        var prefix = { san: 'Saint', 'sant\'': 'Saint', santo: 'Saint', santa: 'Saint', santi: 'Saints', sante: 'Saints', beato: 'Blessed', beata: 'Blessed', beati: 'Blessed' }[m[1]];
        var o = String(orig).replace(/[’‘`]/g, '\'').replace(/\s+/g, ' ').trim();
        var upper = o === o.toUpperCase();
        o = o.slice(o.length - m[2].length); // stessa lunghezza: norm() non cambia il numero di caratteri tranne gli accenti
        var oWords = String(orig).replace(/[’‘`]/g, '\'').replace(/\s+/g, ' ').trim().split(' ');
        var rest = m[2], role = '';
        var comma = rest.indexOf(',');
        var names = comma === -1 ? rest : rest.slice(0, comma), roles = comma === -1 ? '' : rest.slice(comma + 1).trim();
        if (!roles) {
            ROLES.forEach(function (r) { if (!role && new RegExp(' ' + r[0] + '$').test(names)) { role = r[1]; names = names.slice(0, -r[0].length - 1); } });
        } else {
            ROLES.forEach(function (r) { if (!role && roles === r[0]) role = r[1]; });
            if (!role) return null;
        }
        var nWords = names.split(' ');
        // parole originali corrispondenti ai nomi (dopo il prefisso)
        var startIdx = m[1] === 'sant\'' && !/^sant'\s/.test(t) ? 0 : 1;
        var origNames = oWords.slice(startIdx, startIdx + nWords.length);
        if (startIdx === 0 && origNames.length) origNames[0] = origNames[0].replace(/^sant'/i, '');
        var bad = false;
        var out = nWords.map(function (w, i) {
            var ow = (origNames[i] || w).replace(/[,;:]+$/, '');
            var open = /^\(/.test(ow) ? '(' : '', close = /\)$/.test(ow) ? ')' : '';
            ow = ow.replace(/^\(|\)$/g, ''); w = w.replace(/^\(|\)$/g, '');
            if (CONNECT[w] !== undefined) return CONNECT[w];
            if (ROMAN[w] && w.length < 5) return w.toUpperCase();
            if (NAMES[w]) return open + NAMES[w] + close;
            if (!upper && /^[a-zà-ÿ]/.test(ow)) bad = true; // parola italiana non tradotta (es. "martiri")
            if (upper) ow = ow.charAt(0) + ow.slice(1).toLowerCase();
            return open + ow + close;
        }).join(' ');
        if (bad) return null;
        return prefix + ' ' + out + (role ? ', ' + role : '');
    }

    function part(raw) {
        var t = norm(raw).replace(/[.]$/, '');
        if (!t) return '';
        if (/ [-\u2013\u2014] /.test(String(raw))) return null; // titoli composti: li divide title()
        if (FIXED[t]) return FIXED[t];
        if (GRADES[t]) return GRADES[t];
        var s = season(t); if (s) return s;
        var m;
        if ((m = t.match(/^anno ([abc])$/))) return 'Year ' + m[1].toUpperCase();
        // "(anno dispari)" / "(anno pari)" in coda
        var year = '';
        if ((m = t.match(/^(.*?)\s*\(anno (dispari|pari)\)$/))) { t = m[1]; year = ' (Year ' + (m[2] === 'dispari' ? 'I' : 'II') + ')'; }
        if ((m = t.match(/^(.*?)\s*\(gaudete\)$/))) return (part(m[1]) || m[1]) + ' (Gaudete)';
        if ((m = t.match(/^(.*?)\s*\(laetare\)$/))) return (part(m[1]) || m[1]) + ' (Laetare)';
        // Settimane e domeniche
        if ((m = t.match(/^(\w+) della ([ivxl]+) settimana (?:di |del )?(.+)$/)) && WEEKDAYS[m[1]] && season(m[3]))
            return WEEKDAYS[m[1]] + ' of the ' + ord(m[2]) + ' Week of ' + season(m[3]).replace(/^in /, '') + year;
        if ((m = t.match(/^(\w+) della settimana della ([ivxl]+|penultima|ultima) domenica dopo l'epifania$/)) && WEEKDAYS[m[1]])
            return WEEKDAYS[m[1]] + ' of the week of the ' + (ROMAN[m[2]] ? ord(m[2]) : m[2] === 'ultima' ? 'last' : 'second-to-last') + ' Sunday after Epiphany';
        if ((m = t.match(/^([ivxl]+) domenica (di|del|dopo) (.+)$/))) {
            var what = m[3];
            var en = m[2] === 'dopo' ? 'after ' + (part(what) || cap(what)).replace(/^The /, 'the ') : (m[2] === 'del' ? 'in ' : 'of ') + (season(what) || season('tempo ' + what) || cap(what)).replace(/^in /, '');
            if (/^l'epifania$/.test(what)) en = 'after Epiphany';
            if (what === 'il martirio') en = 'after the Martyrdom';
            if (what === 'la dedicazione') en = 'after the Dedication';
            if (what === 'pentecoste') en = 'after Pentecost';
            return ord(m[1]) + ' Sunday ' + en + year;
        }
        if ((m = t.match(/^([ivxl]+) domenica$/))) return ord(m[1]) + ' Sunday';
        if ((m = t.match(/^(\w+) dopo l'epifania$/)) && WEEKDAYS[m[1]]) return WEEKDAYS[m[1]] + ' after Epiphany';
        if ((m = t.match(/^([ivxl]+) feria dopo l'epifania$/))) return ord(m[1]) + ' weekday after Epiphany';
        if ((m = t.match(/^([ivxl]+) feria prenatalizia «dell'accolto»$/))) return ord(m[1]) + ' Pre-Christmas weekday «of the Accolto»';
        if ((m = t.match(/^feria propria del(?:l')? ?(\d+) (\w+)$/)) && MONTHS[m[2]]) return MONTHS[m[2]] + ' ' + m[1];
        if ((m = t.match(/^(\d+) (\w+)$/)) && MONTHS[m[2]]) return MONTHS[m[2]] + ' ' + m[1];
        if ((m = t.match(/^(\w+) giorno fra l'ottava di natale$/)) && ORDWORDS[m[1]]) return ordinal(ORDWORDS[m[1]]) + ' day within the Octave of Christmas';
        if ((m = t.match(/^([ivxl]+) giorno dell'ottava del natale del signore$/))) return ord(m[1]) + ' day in the Octave of the Nativity of the Lord';
        if ((m = t.match(/^(.+) \((messa .+)\)$/)) && part(m[1]) && part(m[2])) return part(m[1]) + ' (' + part(m[2]) + ')';
        var st = saint(t, raw); if (st) return st + year;
        return null;
    }

    // Titolo completo: le parti separate da " - " o " – " si traducono una per una
    function title(raw) {
        if (!raw) return null;
        var whole = part(raw);
        if (whole) return whole;
        var bits = String(raw).replace(/[–—]/g, ' - ').split(/\s+-\s+|,\s*(?=festa\b|memoria\b|solennit)/i);
        if (bits.length < 2) return null;
        var out = bits.map(part);
        if (out.some(function (x) { return !x; })) return null;
        return out.join(' – ');
    }

    // ---------- Letture ----------
    var SECTION = {
        'prima lettura': 'First Reading', 'seconda lettura': 'Second Reading', 'salmo responsoriale': 'Responsorial Psalm',
        'acclamazione al vangelo': 'Gospel Acclamation', 'vangelo': 'Gospel', 'lettura': 'Reading', 'salmo': 'Psalm',
        'epistola': 'Epistle', 'sequenza': 'Sequence', 'antifona': 'Entrance Antiphon', 'colletta': 'Collect',
        'sulle offerte': 'Prayer over the Offerings', 'antifona alla comunione': 'Communion Antiphon', 'dopo la comunione': 'Prayer after Communion',
        'prefazio': 'Preface', 'orazione': 'Prayer', 'all\'ingresso': 'Entrance Chant', 'all\'inizio dell\'assemblea liturgica': 'Opening Prayer',
        'dopo il vangelo': 'Chant after the Gospel', 'a conclusione della liturgia della parola': 'Prayer at the End of the Liturgy of the Word',
        'sui doni': 'Prayer over the Gifts', 'allo spezzare del pane': 'Chant at the Breaking of the Bread', 'alla comunione': 'Communion Chant',
        'salmello': 'Psalmellus', 'responsorio': 'Responsory', 'lettura vigiliare': 'Vigil Reading', 'vangelo della risurrezione': 'Gospel of the Resurrection',
        'annuncio della pasqua': 'Easter Proclamation', 'i lettura': 'First Reading', 'ii lettura': 'Second Reading', 'iii lettura': 'Third Reading', 'iv lettura': 'Fourth Reading'
    };
    var READINGS = ['prima lettura', 'seconda lettura', 'lettura', 'epistola', 'vangelo', 'vangelo della risurrezione', 'lettura vigiliare', 'i lettura', 'ii lettura', 'iii lettura', 'iv lettura'];
    var PSALMS = ['salmo responsoriale', 'salmo'];

    function sectionTitle(t) { return SECTION[norm(t)] || t; }

    function words(s) {
        return norm(s).replace(/[^a-z' ]/g, ' ').split(/[\s']+/).filter(function (w) { return w.length > 3; });
    }
    function overlap(verse, bag) {
        var w = words(verse); if (w.length < 2) return 0;
        var hit = w.filter(function (x) { return bag[x]; }).length;
        return hit / w.length;
    }

    // Salmo: si riconoscono i versetti CEI presenti nel testo del lezionario e si prendono gli stessi dalla WEB
    function psalm(s) {
        var p = window.Scripture.parse(s.rif || (s.intro || '').replace(/^Dal\s+/, ''));
        if (!p || p.cei.toLowerCase() !== 'sal') return Promise.resolve(null);
        var c = p.spans[0].c1;
        return Promise.all([window.Scripture.chapter('it', 'sal', c), window.Scripture.chapter('en', 'sal', c), window.Scripture.psalmOffset('sal', c)]).then(function (r) {
            var it = r[0], en = r[1], off = r[2];
            var paras = s.testo.split(/\n{2,}/);
            var resp = [], body = [];
            // Romano: il ritornello inizia con "R."; ambrosiano: è il primo paragrafo
            var hasR = /(^|\n)R\./.test(s.testo);
            paras.forEach(function (q, i) {
                if (/^R\./.test(q) || (!hasR && i === 0)) resp.push(q.replace(/^R\.\s*/, '').replace(/\nOppure:[\s\S]*/, ''));
                else if (!/^Oppure:/.test(q)) body.push(q);
            });
            var bag = {}; words(body.join(' ')).forEach(function (w) { bag[w] = true; });
            var picked = it.filter(function (v) { return overlap(v.t, bag) >= 0.6; }).map(function (v) { return parseInt(v.n, 10) - off; });
            if (!picked.length) return null;
            function enVerse(n) { return en.filter(function (v) { return parseInt(v.n, 10) === n; })[0]; }
            var response = null;
            if (resp.length) {
                var rb = {}; words(resp[0]).forEach(function (w) { rb[w] = true; });
                var best = null, score = 0;
                it.forEach(function (v) {
                    var w = words(v.t), hit = w.filter(function (x) { return rb[x]; }).length / Math.max(1, words(resp[0]).length);
                    if (hit > score) { score = hit; best = v; }
                });
                if (best && score >= 0.6 && enVerse(parseInt(best.n, 10) - off)) response = enVerse(parseInt(best.n, 10) - off).t;
            }
            var groups = [], cur = [];
            picked.forEach(function (n, i) {
                if (i && n !== picked[i - 1] + 1) { groups.push(cur); cur = []; }
                var v = enVerse(n); if (v) cur.push(v.t);
            });
            if (cur.length) groups.push(cur);
            var ranges = [], a = picked[0];
            picked.forEach(function (n, i) { if (i === picked.length - 1 || picked[i + 1] !== n + 1) { ranges.push(a === n ? String(a) : a + '-' + n); a = picked[i + 1]; } });
            var text = (response ? 'R. ' + response + '\n\n' : '') + groups.map(function (g) { return g.join('\n'); }).join(response ? '\n\nR.\n\n' : '\n\n') + (response ? '\n\nR.' : '');
            return { rif: 'Psalm ' + c + ':' + ranges.join(', '), testo: text };
        }).catch(function () { return null; });
    }

    var PROPHETS = ['is', 'ger', 'bar', 'ez', 'dn', 'os', 'gl', 'am', 'abd', 'gio', 'mi', 'na', 'ab', 'sof', 'ag', 'zc', 'ml'];
    var PAUL = { rm: 'Romans', '1cor': 'Corinthians', '2cor': 'Corinthians', gal: 'Galatians', ef: 'Ephesians', fil: 'Philippians', col: 'Colossians', '1ts': 'Thessalonians', '2ts': 'Thessalonians', '1tm': 'Timothy', '2tm': 'Timothy', tt: 'Titus', fm: 'Philemon' };
    var LETTERS = { eb: 'the Letter to the Hebrews', gc: 'the Letter of Saint James', '1pt': 'the First Letter of Saint Peter', '2pt': 'the Second Letter of Saint Peter', '1gv': 'the First Letter of Saint John', '2gv': 'the Second Letter of Saint John', '3gv': 'the Third Letter of Saint John', gd: 'the Letter of Saint Jude', atti: 'the Acts of the Apostles', ap: 'the Book of Revelation', ct: 'the Song of Songs', sal: 'the Book of Psalms' };
    function introName(b) {
        if (LETTERS[b.id]) return LETTERS[b.id];
        if (PAUL[b.id]) return (/^1/.test(b.id) ? 'the First Letter' : /^2/.test(b.id) ? 'the Second Letter' : 'the Letter') + ' of Saint Paul ' + (/tm|tt|fm/.test(b.id) ? 'to ' : 'to the ') + PAUL[b.id];
        if (PROPHETS.indexOf(b.id) !== -1) return 'the Book of the Prophet ' + b.nome_en;
        return 'the Book of ' + b.nome_en.replace(/^([12]) (.+)$/, function (a, n, x) { return (n === '1' ? 'First ' : 'Second ') + x; });
    }

    // Acclamazione "Alleluia ... (Rif)": si prende il versetto dalla WEB
    function acclamation(s) {
        var m = s.testo.match(/\((Cf\.\s*)?([1-3]?\s?[A-Z][a-z]+\s+\d+,[^)]+)\)/);
        if (!m || !/^Alleluia/i.test(s.testo.trim())) return Promise.resolve(null);
        if (/^Sal\b/.test(m[2])) return Promise.resolve(null); // nelle antifone i Salmi hanno la numerazione greca
        return Promise.all([window.Scripture.verses(m[2], 'en'), window.Scripture.format(m[2], 'en')]).then(function (r) {
            if (!r[0]) return null;
            var t = r[0].verses.map(function (v) { return v.t; }).join(' ');
            return { testo: 'Alleluia, alleluia.\n\n' + t + ' (' + (m[1] ? 'cf. ' : '') + r[1] + ')\n\nAlleluia.' };
        });
    }

    function reading(s, gospel) {
        return Promise.all([window.Scripture.verses(s.rif, 'en'), window.Scripture.format(s.rif, 'en')]).then(function (r) {
            if (!r[0]) return null;
            var vv = r[0].verses, b = r[0].book, paras = [], cur = [], prevC = null, prevN = null;
            vv.forEach(function (v) {
                var n = parseInt(v.n, 10);
                if (prevC !== null && (v.c !== prevC || n !== prevN + 1)) { paras.push(cur.join(' ')); cur = []; }
                cur.push(v.t); prevC = v.c; prevN = n;
            });
            if (cur.length) paras.push(cur.join(' '));
            var intro = gospel ? 'A reading from the holy Gospel according to ' + b.nome_en : 'A reading from ' + introName(b);
            return { rif: r[1], intro: intro, testo: paras.join('\n\n') + '\n\n' + (gospel ? 'The Gospel of the Lord.' : 'The Word of the Lord.') };
        });
    }

    // Converte le sezioni della Messa: -> Promise<[sezioni]> con titolo/rif/testo inglesi e flag "italiano"
    function sections(list) {
        return Promise.all((list || []).map(function (s) {
            var key = norm(s.titolo), base = { titolo: sectionTitle(s.titolo), titolo_it: s.titolo, rubrica: s.rubrica };
            if (s.rubrica) return Promise.resolve(Object.assign({}, s, { italiano: true }));
            var job = null;
            if (PSALMS.indexOf(key) !== -1) job = psalm(s);
            else if (READINGS.indexOf(key) !== -1 && s.rif) job = reading(s, key.indexOf('vangelo') === 0);
            else if (key === 'acclamazione al vangelo') job = acclamation(s);
            return Promise.resolve(job).then(function (en) {
                if (en) return Object.assign(base, en, { fonte_en: true });
                return Object.assign(base, { testo: s.testo, rif: s.rif, sottotitolo: s.sottotitolo, intro: s.intro, italiano: true });
            }).catch(function () { return Object.assign(base, { testo: s.testo, rif: s.rif, italiano: true }); });
        }));
    }

    window.LiturgyEN = { title: title, sectionTitle: sectionTitle, sections: sections, norm: norm };
})();
