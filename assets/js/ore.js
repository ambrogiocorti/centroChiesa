/* Centro Chiesa – Liturgia delle Ore (ore.html?data=AAAA-MM-GG&ora=lodi-mattutine)
   I testi sono in assets/data/ore/<rito>/AAAA-MM-GG.json (tools/importa_ore.py). */
(function () {
    'use strict';
    var CC = window.CC, L = window.Liturgy, esc = CC.escape;
    var input = document.getElementById('date-input');
    var DIR = { roman: 'assets/data/ore/romano/', ambrosian: 'assets/data/ore/ambrosiano/' };
    var FONTI = {
        roman: 'https://www.chiesacattolica.it/la-liturgia-delle-ore/',
        ambrosian: 'https://www.chiesadimilano.it/liturgia-delle-ore'
    };
    var NOMI_EN = {
        'invitatorio': 'Invitatory', 'ufficio-delle-letture': 'Office of Readings', 'lodi-mattutine': 'Morning Prayer',
        'ora-media': 'Daytime Prayer', 'vespri': 'Evening Prayer', 'primi-vespri': 'Evening Prayer I',
        'secondi-vespri': 'Evening Prayer', 'compieta': 'Night Prayer', 'compieta-dopo-i-primi-vespri': 'Night Prayer (after EP I)',
        'compieta-dopo-i-secondi-vespri': 'Night Prayer'
    };
    var indici = {}, current = null, chosen = CC.param('ora');

    function en() { return CC.lang() === 'en'; }
    function rite() { return DIR[CC.rite()] ? CC.rite() : 'roman'; }
    function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
    function base(id) { return id.replace(/-\d+$/, ''); }
    function nome(o) {
        var n = en() && NOMI_EN[base(o.id)] ? NOMI_EN[base(o.id)] : o.nome;
        // Nei giorni con Primi e Secondi Vespri, i Primi (e la loro Compieta) si dicono la sera prima
        var ids = current ? current.ore.map(function (x) { return x.id; }) : [];
        if (ids.indexOf('secondi-vespri') !== -1) {
            if (o.id === 'primi-vespri') n = en() ? 'Evening Prayer I (eve)' : 'Primi Vespri (vigilia)';
            if (o.id === 'compieta-dopo-i-primi-vespri') n = en() ? 'Night Prayer (eve)' : 'Compieta (vigilia)';
            if (o.id === 'secondi-vespri') n = en() ? 'Evening Prayer II' : 'Secondi Vespri';
        }
        return n;
    }

    function updateUrl() {
        var u = new URL(location.href);
        u.searchParams.set('data', input.value);
        if (chosen) u.searchParams.set('ora', chosen); else u.searchParams.delete('ora');
        history.replaceState(null, '', u);
    }
    function shift(n) {
        var d = new Date(input.value + 'T12:00:00');
        d.setDate(d.getDate() + n);
        setDate(iso(d));
    }
    function setDate(v) { input.value = v; updateUrl(); load(); }

    // L'ora suggerita in base all'orologio, come nell'app: Lodi al mattino, Vespri la sera...
    function oraSuggerita(ore) {
        var h = new Date().getHours(), ids = ore.map(function (o) { return o.id; });
        var pref = h < 4 ? ['compieta-dopo-i-secondi-vespri', 'compieta'] :
            h < 10 ? ['lodi-mattutine'] :
            h < 15 ? ['ora-media'] :
            h < 21 ? ['secondi-vespri', 'vespri', 'primi-vespri'] :
            ['compieta-dopo-i-secondi-vespri', 'compieta', 'compieta-dopo-i-primi-vespri'];
        for (var i = 0; i < pref.length; i++) if (ids.indexOf(pref[i]) !== -1) return pref[i];
        return ids[0];
    }

    // Difesa in più: dell'HTML dei file teniamo solo i tag e le classi previsti
    var TAGS = { P: 1, BR: 1, STRONG: 1, EM: 1, H4: 1, SPAN: 1 };
    var CLASSES = { 'ore-titolo': 1, 'ore-sub': 1, 'ore-ant': 1, 'rubric': 1, 'ore-nota': 1, 'ore-rif': 1, 'ore-v': 1 };
    function sanitize(html) {
        var doc = new DOMParser().parseFromString('<div>' + html + '</div>', 'text/html');
        (function walk(node) {
            Array.prototype.slice.call(node.childNodes).forEach(function (c) {
                if (c.nodeType === 3) return;
                if (c.nodeType !== 1 || !TAGS[c.tagName]) {
                    if (c.nodeType === 1) { walk(c); while (c.firstChild) node.insertBefore(c.firstChild, c); }
                    node.removeChild(c);
                    return;
                }
                var k = c.getAttribute('class');
                Array.prototype.slice.call(c.attributes).forEach(function (a) { c.removeAttribute(a.name); });
                if (k && CLASSES[k]) c.setAttribute('class', k);
                walk(c);
            });
        })(doc.body.firstChild);
        return doc.body.firstChild.innerHTML;
    }

    function renderTabs(ore) {
        var tabs = document.getElementById('hours-tabs');
        tabs.innerHTML = ore.map(function (o) {
            var sel = o.id === chosen;
            return '<button type="button" role="tab" data-ora="' + esc(o.id) + '" aria-selected="' + sel + '"' + (sel ? '' : ' tabindex="-1"') + '>' + esc(nome(o)) + '</button>';
        }).join('');
    }

    function renderHour() {
        var box = document.getElementById('hours-text');
        var o = current && current.ore.filter(function (x) { return x.id === chosen; })[0];
        if (!o) { box.innerHTML = ''; return; }
        box.innerHTML = '<h2 class="hours-name">' + esc(nome(o)) + '</h2>' + sanitize(o.html);
        renderTabs(current.ore);
    }

    function renderSummary(day, data) {
        var date = new Date(day + 'T12:00:00');
        var label = date.toLocaleDateString(en() ? 'en-GB' : 'it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
        label = label.charAt(0).toUpperCase() + label.slice(1);
        var calc = L.forDate(day, rite());
        var c = calc.colorInfo;
        var title = data && data.titolo ? sentence(data.titolo) : (calc.celebration || calc.season);
        document.getElementById('hours-summary').innerHTML =
            '<div class="today-card"><div class="today-swatch" style="background:' + c.hex + '"></div><div>' +
            '<p class="eyebrow" style="margin-bottom:0.2rem">' + esc(label) + '</p>' +
            '<h2 class="day-title">' + esc(title) + '</h2>' +
            '<p>' + esc(en() ? CC.riteLabel(rite()) + ' rite' : 'Rito ' + CC.riteLabel(rite()).toLowerCase()) + ' · ' + esc(calc.season) + '</p>' +
            psalterHtml(day, data) + '</div>' +
            '<a class="btn btn-secondary" href="giorno.html?data=' + day + '">' + (en() ? 'Mass readings' : 'Letture della Messa') + '</a></div>';
    }
    // Settimana del salterio: per il romano vale quella indicata dalla CEI, altrimenti il calcolo
    var ROMAN_N = ['', 'I', 'II', 'III', 'IV'];
    function psalterHtml(day, data) {
        var w = L.psalterWeek(day, rite());
        var t = data && data.titolo || '';
        var m = t.match(/\b(I{1,3}|IV) SETTIMANA DEL SALTERIO/);
        if (m) w = ROMAN_N.indexOf(m[1]);
        var proper = /LITURGIA PROPRIA/i.test(t);
        var label;
        if (!w) label = en() ? 'Proper psalms' : 'Salmi propri';
        else label = en() ? 'Psalter week ' + ROMAN_N[w] : ROMAN_N[w] + ' settimana del salterio';
        if (w && proper) label += en() ? ' · proper psalms today' : ' · oggi salmi propri';
        return '<p class="psalter-week"><span class="psalter-badge">' + (w ? ROMAN_N[w] : '★') + '</span>' + esc(label) + '</p>';
    }

    // "MERCOLEDI' - II SETTIMANA DI AVVENTO" -> "Mercoledì · II settimana di Avvento"
    var MAIUSCOLE = ['avvento', 'natale', 'quaresima', 'pasqua', 'pentecoste', 'signore', 'maria', 'vergine', 'salterio',
        'epifania', 'dedicazione', 'domenica', 'concezione', 'b.', 'v.', 's.', 'ss.', 'dio', 'cristo', 'gesù', 'spirito', 'santo', 'trinità', 'ottava', 'chiesa', 'ambrogio'];
    function sentence(s) {
        if (!s) return s;
        s = s.replace(/(\S)'(?=\s|$)/g, function (m, c) { return { E: 'È', I: 'Ì', A: 'À', O: 'Ò', U: 'Ù' }[c] || m; });
        return s.split(/\s+-\s+/).map(function (part) {
            if (part !== part.toUpperCase()) return part;
            var nomeProprio = part.indexOf(',') !== -1, primaVirgola = true;
            return part.toLowerCase().split(' ').map(function (w, i) {
                var prima = nomeProprio && primaVirgola;
                if (w.indexOf(',') !== -1) primaVirgola = false;
                if (/^[ivxl]+,?$/.test(w)) return w.toUpperCase();
                if (prima && ['e', 'di', 'da', 'de', 'del', 'della', 'dei'].indexOf(w) === -1) return w.charAt(0).toUpperCase() + w.slice(1);
                if (i === 0 || MAIUSCOLE.indexOf(w.replace(/[^a-zàèéìòù.]/g, '')) !== -1) return w.charAt(0).toUpperCase() + w.slice(1);
                return w;
            }).join(' ');
        }).join(' · ');
    }

    function index(rt) {
        if (!indici[rt]) indici[rt] = CC.fetchJSON(DIR[rt] + 'indice.json').catch(function () { return []; });
        return indici[rt];
    }

    function load() {
        var day = input.value, rt = rite();
        if (!day) return;
        index(rt).then(function (i) {
            return i.indexOf(day) !== -1 ? CC.fetchJSON(DIR[rt] + day + '.json').catch(function () { return null; }) : null;
        }).then(function (data) {
            if (day !== input.value || rt !== rite()) return; // nel frattempo è cambiato qualcosa
            current = data && data.ore && data.ore.length ? data : null;
            renderSummary(day, current);
            var src = document.getElementById('hours-source');
            if (!current) {
                document.getElementById('hours-tabs').innerHTML = '';
                document.getElementById('hours-text').innerHTML = '<p class="notice">' + (en()
                    ? 'The Liturgy of the Hours for this day is not available on the site yet. '
                    : 'La Liturgia delle Ore di questo giorno non è ancora disponibile sul sito. ') +
                    '<a href="' + FONTI[rt] + '" target="_blank" rel="noopener">' + (en() ? 'Open the official source' : 'Apri la fonte ufficiale') + '</a>.</p>';
                src.textContent = '';
                return;
            }
            var ids = current.ore.map(function (o) { return o.id; });
            if (!chosen || ids.indexOf(chosen) === -1) {
                // stessa ora con un altro nome nell'altro rito (es. secondi-vespri -> vespri)
                var alt = chosen && ids.filter(function (x) { return x.indexOf(chosen.split('-')[0]) === 0 || chosen.indexOf(x.split('-')[0]) === 0; })[0];
                chosen = alt || oraSuggerita(current.ore);
                updateUrl();
            }
            renderHour();
            src.innerHTML = (en() ? 'Source: ' : 'Fonte: ') + '<a href="' + esc(current.url) + '" target="_blank" rel="noopener">' + esc(current.fonte) + '</a>. ' + esc(current.copyright || '');
        });
    }

    // Grandezza del testo (salvata)
    var size = 1;
    try { size = parseFloat(localStorage.getItem('hoursSize')) || 1; } catch (e) { /* */ }
    function applySize() {
        document.getElementById('hours-text').style.setProperty('--hours-scale', size);
        try { localStorage.setItem('hoursSize', String(size)); } catch (e) { /* */ }
    }
    document.getElementById('size-up').addEventListener('click', function () { size = Math.min(1.6, Math.round((size + 0.1) * 10) / 10); applySize(); });
    document.getElementById('size-down').addEventListener('click', function () { size = Math.max(0.8, Math.round((size - 0.1) * 10) / 10); applySize(); });
    applySize();

    var tabs = document.getElementById('hours-tabs');
    tabs.addEventListener('click', function (e) {
        var b = e.target.closest('button[data-ora]');
        if (!b) return;
        chosen = b.dataset.ora; updateUrl(); renderHour();
        b = tabs.querySelector('[data-ora="' + chosen + '"]'); if (b) b.focus();
    });
    tabs.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        var bs = Array.prototype.slice.call(tabs.querySelectorAll('button'));
        var i = bs.indexOf(document.activeElement); if (i === -1) return;
        var n = bs[(i + (e.key === 'ArrowRight' ? 1 : bs.length - 1)) % bs.length];
        n.click(); e.preventDefault();
    });

    document.getElementById('day-prev').addEventListener('click', function () { shift(-1); });
    document.getElementById('day-next').addEventListener('click', function () { shift(1); });
    document.getElementById('day-today').addEventListener('click', function () { setDate(L.todayIso()); });
    input.addEventListener('change', function () { setDate(input.value); });
    document.addEventListener('languagechange', load);
    document.addEventListener('ritechange', function () { markRite(); load(); });
    function markRite() {
        Array.prototype.forEach.call(document.querySelectorAll('#day-rite button'), function (b) { b.setAttribute('aria-pressed', String(b.dataset.rite === rite())); });
    }
    document.getElementById('day-rite').addEventListener('click', function (e) {
        var b = e.target.closest('button[data-rite]'); if (b) CC.setRite(b.dataset.rite);
    });
    markRite();

    input.value = CC.param('data') || L.todayIso();
    load();
})();
