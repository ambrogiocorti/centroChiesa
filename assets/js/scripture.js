/* =========================================================
   Centro Chiesa – testo biblico per riferimento (IT / EN)
   Italiano: CEI 2008 (assets/data/bibbia). Inglese: World English Bible,
   Catholic Edition, dominio pubblico (assets/data/bible-en).
   Usato da letture del giorno e versetto del giorno.
   ========================================================= */
(function () {
    'use strict';
    var CC = window.CC;
    var DIR = { it: 'assets/data/bibbia/', en: 'assets/data/bible-en/' };
    var cache = {}, libri = null;

    function books() {
        if (!libri) {
            libri = CC.fetchJSON('assets/data/libri.json').then(function (d) {
                var byCei = {}, byId = {};
                d.gruppi.forEach(function (g) {
                    g.libri.forEach(function (b) { b.testamento = g.testamento; byCei[b.cei.toLowerCase()] = b; byId[b.id] = b; });
                });
                return { byCei: byCei, byId: byId };
            });
        }
        return libri;
    }

    function chapter(lang, id, cap) {
        var k = lang + '/' + id + '-' + cap;
        if (!cache[k]) cache[k] = CC.fetchJSON(DIR[lang] + id + '-' + cap + '.json').then(function (d) { return d.versetti || []; });
        return cache[k];
    }

    function num(v) { return parseInt(String(v).replace(/[^0-9]/g, ''), 10); }

    // "Mt 9,35-38-10,1.6-8" -> { cei: "Mt", spans: [{ c1, v1, c2, v2 }] }
    // Accetta spazi e trattini lunghi (letture ambrosiane), lettere dei mezzi versetti (10a),
    // "Sal 71 (72)" (numerazione ebraica tra parentesi) e "Sir 48,1-4(NV)[gr.48,1-4]" (si usa il greco).
    function parse(ref) {
        if (!ref) return null;
        var s = String(ref).replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim();
        var gr = s.match(/\[gr\.\s*([^\]]+)\]/);
        s = s.replace(/\(NV\)/g, '').replace(/\[[^\]]*\]/g, '').trim();
        var m = s.match(/^(?:Cf\.\s*)?([1-3]?\s?[A-Za-zÀ-ÿ]+)\s*(.*)$/);
        if (!m) return null;
        var cei = m[1].replace(/\s/g, ''), rest = gr ? gr[1] : m[2];
        var heb = rest.match(/^(\d+)\s*\((\d+)\)\s*(.*)$/); // Sal 71 (72), 1-2
        if (heb) rest = heb[2] + (heb[3] ? heb[3].replace(/^,?\s*/, ',') : '');
        rest = rest.replace(/\s/g, '');
        if (!rest) return null;
        var spans = [];
        rest.split(';').forEach(function (group) {
            if (!group) return;
            var cm = group.match(/^(\d+)(?:,(.*))?$/);
            if (!cm) return;
            var cur = +cm[1];
            if (!cm[2]) { spans.push({ c1: cur, v1: 1, c2: cur, v2: 999 }); return; }
            cm[2].split('.').forEach(function (item) {
                if (!item) return;
                var parts = item.split('-').filter(Boolean);
                function point(p) {
                    if (p.indexOf(',') !== -1) { var q = p.split(','); cur = +q[0]; return { c: cur, v: num(q[1]) }; }
                    return { c: cur, v: num(p) };
                }
                var a = point(parts[0]), z = point(parts[parts.length - 1]);
                if (!isNaN(a.v) && !isNaN(z.v)) spans.push({ c1: a.c, v1: a.v, c2: z.c, v2: z.v });
            });
        });
        return spans.length ? { cei: cei, spans: spans } : null;
    }

    // Nei Salmi la CEI numera il titolo come versetto, la WEB no: si calcola lo scarto.
    function psalmOffset(id, cap) {
        if (id !== 'sal') return Promise.resolve(0);
        return Promise.all([chapter('it', id, cap), chapter('en', id, cap)]).then(function (r) {
            return Math.max(0, r[0].length - r[1].length);
        }).catch(function () { return 0; });
    }

    // -> Promise<[{ c, n, t }]> con i versetti del riferimento nella lingua chiesta
    function verses(ref, lang) {
        var p = typeof ref === 'string' ? parse(ref) : ref;
        if (!p) return Promise.resolve(null);
        return books().then(function (B) {
            var b = B.byCei[p.cei.toLowerCase()];
            if (!b) return null;
            var caps = [];
            p.spans.forEach(function (s) { for (var c = s.c1; c <= s.c2; c++) if (caps.indexOf(c) === -1) caps.push(c); });
            return Promise.all(caps.map(function (c) {
                return Promise.all([chapter(lang, b.id, c), lang === 'en' ? psalmOffset(b.id, c) : 0]);
            })).then(function (res) {
                var out = [];
                p.spans.forEach(function (s) {
                    for (var c = s.c1; c <= s.c2; c++) {
                        var r = res[caps.indexOf(c)], off = r[1];
                        var from = c === s.c1 ? s.v1 : 1, to = c === s.c2 ? s.v2 : 999;
                        r[0].forEach(function (v) {
                            var n = num(v.n) + off;
                            if (n >= from && n <= to && !out.some(function (o) { return o.c === c && o.n === v.n; })) out.push({ c: c, n: v.n, t: v.t });
                        });
                    }
                });
                return out.length ? { book: b, verses: out } : null;
            });
        }).catch(function () { return null; });
    }

    // "Is 11,1-10" -> "Isaiah 11:1-10" (in inglese) – resta uguale in italiano
    function format(ref, lang) {
        if (lang !== 'en' || !ref) return Promise.resolve(ref);
        var p = parse(ref);
        if (!p) return Promise.resolve(ref);
        return books().then(function (B) {
            var b = B.byCei[p.cei.toLowerCase()];
            if (!b) return ref;
            var s = String(ref).replace(/[–—]/g, '-').replace(/\(NV\)/g, '').replace(/\[[^\]]*\]/g, '').replace(/^Cf\.\s*/, '');
            var rest = s.replace(/^\s*[1-3]?\s?[A-Za-zÀ-ÿ]+\s*/, '').replace(/\s+/g, '');
            if (b.id === 'sal') rest = rest.replace(/^(\d+)\((\d+)\)/, '$2');
            return b.nome_en + ' ' + rest.replace(/,/g, ':').replace(/;/g, '; ').replace(/\./g, ', ');
        });
    }

    // "Gen 3,9-15.20" -> "capitolo.html?libro=gen&cap=3&hl=9-15,20" (versetti evidenziati nel primo capitolo)
    function link(ref) {
        var p = parse(ref);
        if (!p || !p.spans.length) return Promise.resolve(null);
        return books().then(function (B) {
            var b = B.byCei[p.cei.toLowerCase()];
            if (!b) return null;
            var c = p.spans[0].c1, hl = [];
            p.spans.forEach(function (s) {
                if (s.c1 > c || (s.v1 === 1 && s.v2 === 999)) return;
                var to = s.c2 > c ? 999 : s.v2;
                hl.push(s.v1 === to ? String(s.v1) : s.v1 + '-' + (to === 999 ? 200 : to));
            });
            return 'capitolo.html?libro=' + encodeURIComponent(b.id) + '&cap=' + c + (hl.length ? '&hl=' + hl.join(',') : '');
        }).catch(function () { return null; });
    }

    window.Scripture = { link: link, parse: parse, verses: verses, format: format, chapter: chapter, books: books, psalmOffset: psalmOffset };
})();
