/* Centro Chiesa – pagina Paramenti
   Figura stilizzata con i paramenti indosso: ogni paramento è cliccabile e prende il colore liturgico scelto.
   Dati (testi, colori, figure) in assets/data/paramenti.json. */
(function () {
    'use strict';
    var CC = window.CC, esc = CC.escape;
    var db = null;
    var state = {
        rite: CC.param('rito') || CC.rite(),
        figure: CC.param('figura') || 'sacerdote',
        color: CC.param('colore') || 'white'
    };
    function en() { return CC.lang() === 'en'; }

    /* ---------- Disegno ---------- */
    var SKIN = '#e9c7a4', SKIN_DARK = '#c99d77', HAIR = '#5a4636', GOLD = '#d4b24d', GOLD_DARK = '#a8862c';
    var ALB = '#fbfaf3', ALB_LINE = '#cfc8b4';

    function shade(hex, f) { // f < 0 scurisce, f > 0 schiarisce
        var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
        function c(x) { return Math.max(0, Math.min(255, Math.round(f < 0 ? x * (1 + f) : x + (255 - x) * f))); }
        return '#' + ((1 << 24) + (c(r) << 16) + (c(g) << 8) + c(b)).toString(16).slice(1);
    }
    function trim(hex) { // bordi dorati, ma più scuri sul bianco e sull'oro
        return (hex === '#f4f1e8' || hex === '#d4b24d') ? GOLD_DARK : GOLD;
    }

    // Ogni parte: funzione che restituisce l'SVG dato il colore del giorno (c) e il rito
    var PARTS = {
        'alba': function () {
            return '<path d="M160 150 L240 150 L274 172 L304 424 L286 432 L262 262 L270 724 L130 724 L138 262 L114 432 L96 424 L126 172 Z" fill="' + ALB + '" stroke="' + ALB_LINE + '" stroke-width="2"/>' +
                '<path d="M170 300 L160 720 M200 300 L200 722 M230 300 L240 720" stroke="' + ALB_LINE + '" stroke-width="1.5" fill="none" opacity="0.8"/>' +
                '<path d="M126 600 Q200 615 274 600" stroke="' + ALB_LINE + '" stroke-width="1" fill="none" opacity="0.5"/>';
        },
        'amitto': function () {
            return '<path d="M166 144 Q200 172 234 144 L242 162 Q200 194 158 162 Z" fill="#ffffff" stroke="' + ALB_LINE + '" stroke-width="2"/>';
        },
        'cingolo': function () {
            return '<path d="M138 392 Q200 404 262 392" stroke="#efe9d8" stroke-width="7" fill="none" stroke-linecap="round"/>' +
                '<path d="M150 396 Q146 520 142 650 M160 398 Q160 520 156 640" stroke="#efe9d8" stroke-width="5" fill="none" stroke-linecap="round"/>' +
                '<path d="M136 648 L148 648 L152 676 L132 676 Z M150 638 L162 638 L166 664 L146 664 Z" fill="#efe9d8" stroke="' + ALB_LINE + '" stroke-width="1.2"/>';
        },
        'stola': function (c) {
            var t = trim(c);
            return '<path d="M176 150 L193 152 L186 700 L166 700 Z M224 150 L207 152 L214 700 L234 700 Z" fill="' + c + '" stroke="' + shade(c, -0.35) + '" stroke-width="1.5"/>' +
                '<path d="M166 686 L186 686 M214 686 L234 686" stroke="' + t + '" stroke-width="4"/>' +
                '<path d="M176 664 L176 680 M170 671 L182 671 M224 664 L224 680 M218 671 L230 671" stroke="' + t + '" stroke-width="3"/>';
        },
        'stola-diacono': function (c, rite) {
            var t = trim(c);
            return '<path d="M238 148 L258 158 L150 486 L130 478 Z" fill="' + c + '" stroke="' + shade(c, -0.35) + '" stroke-width="1.5"/>' +
                '<path d="M140 480 L156 486 L150 620 L132 616 Z" fill="' + shade(c, -0.12) + '" stroke="' + shade(c, -0.35) + '" stroke-width="1.5"/>' +
                '<path d="M134 604 L150 608" stroke="' + t + '" stroke-width="4"/>';
        },
        'casula': function (c) {
            var t = trim(c);
            return '<path d="M152 148 Q200 170 248 148 L292 188 Q322 420 302 612 Q200 646 98 612 Q78 420 108 188 Z" fill="' + c + '" stroke="' + shade(c, -0.35) + '" stroke-width="2"/>' +
                '<path d="M118 260 Q130 440 116 600 M282 260 Q270 440 284 600" stroke="' + shade(c, -0.22) + '" stroke-width="2" fill="none" opacity="0.7"/>' +
                '<path d="M189 168 L211 168 L213 632 L187 632 Z" fill="' + t + '" opacity="0.95"/>' +
                '<path d="M150 158 L200 262 L250 158" stroke="' + t + '" stroke-width="18" fill="none" stroke-linejoin="round" opacity="0.95"/>' +
                '<path d="M200 330 m-12 0 l24 0 m-12 -12 l0 24" stroke="' + shade(t, -0.3) + '" stroke-width="4"/>';
        },
        'dalmatica': function (c) {
            var t = trim(c);
            return '<path d="M152 148 Q200 168 248 148 L314 182 L322 300 L278 304 L274 604 L126 604 L122 304 L78 300 L86 182 Z" fill="' + c + '" stroke="' + shade(c, -0.35) + '" stroke-width="2"/>' +
                '<path d="M164 160 L178 160 L178 604 L164 604 Z M222 160 L236 160 L236 604 L222 604 Z" fill="' + t + '"/>' +
                '<path d="M178 560 L222 560 L222 572 L178 572 Z M178 210 L222 210 L222 222 L178 222 Z" fill="' + t + '"/>' +
                '<path d="M80 284 L322 284" stroke="' + t + '" stroke-width="0" />' +
                '<path d="M82 288 L120 290 M280 290 L320 288" stroke="' + t + '" stroke-width="8"/>';
        },
        'piviale': function (c) {
            var t = trim(c);
            return '<path d="M152 148 Q200 166 248 148 L300 196 Q332 470 320 704 L232 704 L216 206 L184 206 L168 704 L80 704 Q68 470 100 196 Z" fill="' + c + '" stroke="' + shade(c, -0.35) + '" stroke-width="2"/>' +
                '<path d="M184 206 L168 704 L190 704 L204 206 Z M216 206 L232 704 L210 704 L196 206 Z" fill="' + t + '" opacity="0.95"/>' +
                '<path d="M106 260 Q96 480 100 700 M294 260 Q304 480 300 700" stroke="' + shade(c, -0.22) + '" stroke-width="2" fill="none" opacity="0.7"/>' +
                '<rect x="176" y="196" width="48" height="24" rx="6" fill="' + GOLD + '" stroke="' + GOLD_DARK + '" stroke-width="2"/>' +
                '<circle cx="200" cy="208" r="6" fill="' + GOLD_DARK + '"/>';
        },
        'velo-omerale': function () {
            return '<path d="M142 158 Q200 186 258 158 L296 206 L306 430 Q252 446 200 424 Q148 446 94 430 L104 206 Z" fill="#fbfaf3" stroke="' + GOLD + '" stroke-width="3"/>' +
                '<path d="M120 230 Q118 330 112 420 M280 230 Q282 330 288 420" stroke="' + ALB_LINE + '" stroke-width="1.5" fill="none"/>';
        },
        'ostensorio': function () {
            var rays = '';
            for (var i = 0; i < 24; i++) {
                var a = i * Math.PI / 12, r1 = 30, r2 = i % 2 ? 50 : 60;
                rays += 'M' + (200 + r1 * Math.cos(a)).toFixed(1) + ' ' + (300 + r1 * Math.sin(a)).toFixed(1) + ' L' + (200 + r2 * Math.cos(a)).toFixed(1) + ' ' + (300 + r2 * Math.sin(a)).toFixed(1) + ' ';
            }
            return '<path d="' + rays + '" stroke="' + GOLD + '" stroke-width="4" stroke-linecap="round"/>' +
                '<circle cx="200" cy="300" r="30" fill="' + GOLD + '" stroke="' + GOLD_DARK + '" stroke-width="2"/>' +
                '<circle cx="200" cy="300" r="20" fill="#fffdf4" stroke="' + GOLD_DARK + '" stroke-width="1.5"/>' +
                '<path d="M200 330 L200 400 M188 400 L212 400" stroke="' + GOLD + '" stroke-width="8" stroke-linecap="round"/>' +
                '<path d="M200 236 L200 222 M194 228 L206 228" stroke="' + GOLD_DARK + '" stroke-width="3"/>';
        },
        'mitra': function () {
            return '<path d="M164 84 L168 34 L200 6 L232 34 L236 84 Z" fill="#fbfaf3" stroke="' + GOLD_DARK + '" stroke-width="2"/>' +
                '<path d="M193 10 L207 10 L207 84 L193 84 Z M164 70 L236 70 L236 84 L164 84 Z" fill="' + GOLD + '"/>' +
                '<path d="M200 32 m-8 0 l16 0 m-8 -8 l0 16" stroke="' + GOLD_DARK + '" stroke-width="3"/>';
        },
        'croce-pettorale': function () {
            return '<path d="M176 154 Q200 220 224 154" stroke="' + GOLD + '" stroke-width="2.5" fill="none"/>' +
                '<path d="M200 214 L200 262 M184 230 L216 230" stroke="' + GOLD + '" stroke-width="7" stroke-linecap="round"/>' +
                '<circle cx="200" cy="230" r="4" fill="#b3261e"/>';
        },
        'pastorale': function () {
            return '<path d="M318 730 L318 140" stroke="#b08a3c" stroke-width="7" stroke-linecap="round"/>' +
                '<path d="M318 146 Q316 88 348 86 Q376 88 372 116 Q368 138 344 132 Q334 128 338 116" stroke="' + GOLD + '" stroke-width="7" fill="none" stroke-linecap="round"/>' +
                '<circle cx="318" cy="150" r="7" fill="' + GOLD + '"/>' +
                '<ellipse cx="306" cy="402" rx="20" ry="16" fill="' + SKIN + '" stroke="' + SKIN_DARK + '" stroke-width="1.5"/>';
        },
        'anello': function () {
            return '<circle cx="296" cy="400" r="7" fill="none" stroke="' + GOLD + '" stroke-width="4"/><circle cx="296" cy="394" r="3.5" fill="#6a3dc8"/>';
        },
        'mani-giunte': function () {
            return '<path d="M182 372 Q200 336 218 372 Q214 402 200 410 Q186 402 182 372 Z" fill="' + SKIN + '" stroke="' + SKIN_DARK + '" stroke-width="1.5"/>' +
                '<path d="M200 346 L200 406" stroke="' + SKIN_DARK + '" stroke-width="1.2"/>';
        },
        'mani': function () {
            return '<ellipse cx="104" cy="446" rx="14" ry="18" fill="' + SKIN + '" stroke="' + SKIN_DARK + '" stroke-width="1.5"/>' +
                '<ellipse cx="296" cy="446" rx="14" ry="18" fill="' + SKIN + '" stroke="' + SKIN_DARK + '" stroke-width="1.5"/>';
        }
    };
    // Parti decorative (non cliccabili)
    function body() {
        return '<ellipse cx="200" cy="742" rx="96" ry="10" fill="rgba(0,0,0,0.12)"/>' +
            '<ellipse cx="174" cy="728" rx="22" ry="9" fill="#2b2b2b"/><ellipse cx="226" cy="728" rx="22" ry="9" fill="#2b2b2b"/>' +
            '<rect x="186" y="112" width="28" height="44" rx="8" fill="' + SKIN + '"/>';
    }
    function head(withMitre) {
        return '<ellipse cx="200" cy="86" rx="34" ry="40" fill="' + SKIN + '" stroke="' + SKIN_DARK + '" stroke-width="1.5"/>' +
            (withMitre ? '' : '<path d="M166 80 Q166 40 200 42 Q234 40 234 80 Q226 60 200 58 Q174 60 166 80 Z" fill="' + HAIR + '"/>') +
            '<circle cx="187" cy="88" r="2.6" fill="#3a2e25"/><circle cx="213" cy="88" r="2.6" fill="#3a2e25"/>' +
            '<path d="M190 106 Q200 112 210 106" stroke="#a0705a" stroke-width="2" fill="none" stroke-linecap="round"/>';
    }

    function partColor(v) {
        if (v.colorato) return colorHex(state.color);
        return v.fisso ? v.fisso[2] : '#fbfaf3';
    }
    function colorHex(k) {
        var c = db.colori[k];
        return state.rite === 'ambrosian' && c.hex_amb ? c.hex_amb : c.hex;
    }
    function colorName(k) {
        var c = db.colori[k];
        if (state.rite === 'ambrosian' && c.it_amb) return en() ? c.en_amb : c.it_amb;
        return en() ? c.en : c.it;
    }

    function drawFigure() {
        var f = db.figure[state.figure], parts = f.parti.slice();
        // Nel rito ambrosiano la stola del diacono va sopra la dalmatica; nel romano sotto
        if (state.rite === 'roman') {
            var i = parts.indexOf('stola-diacono'), j = parts.indexOf('dalmatica');
            if (i > j && j !== -1) { parts.splice(i, 1); parts.splice(j, 0, 'stola-diacono'); }
        }
        var svg = '<svg viewBox="0 0 400 760" role="img" aria-label="' + esc(en() ? f.en : f.it) + '" xmlns="http://www.w3.org/2000/svg">' + body();
        parts.forEach(function (k) {
            if (k === 'mitra') return;
            var v = db.paramenti[k];
            var inner = PARTS[k](partColor(v || {}), state.rite);
            if (!v) { svg += inner; return; } // mani: decorative
            svg += '<g class="vest-part" data-v="' + k + '" tabindex="0" role="button" aria-label="' + esc(en() ? v.n_en : v.n) + '"><title>' + esc(en() ? v.n_en : v.n) + '</title>' + inner + '</g>';
        });
        svg += head(parts.indexOf('mitra') !== -1);
        if (parts.indexOf('mitra') !== -1) {
            var m = db.paramenti.mitra;
            svg += '<g class="vest-part" data-v="mitra" tabindex="0" role="button" aria-label="' + esc(en() ? m.n_en : m.n) + '"><title>' + esc(en() ? m.n_en : m.n) + '</title>' + PARTS.mitra() + '</g>';
        }
        svg += '</svg>';
        document.getElementById('vest-figure').innerHTML = svg;

        // Elenco accessibile delle parti indossate
        document.getElementById('vestments-grid').innerHTML = f.parti.filter(function (k) { return db.paramenti[k]; }).map(function (k) {
            var v = db.paramenti[k];
            return '<li><button type="button" class="vest-item" data-v="' + k + '"><span class="vest-dot" style="background:' + partColor(v) + '"></span>' +
                '<span><strong>' + esc(en() ? v.n_en : v.n) + '</strong><small>' + esc(CC.t(v, 'tipo')) + (v.colorato ? ' · ' + (en() ? 'colour of the day' : 'colore del giorno') : '') + '</small></span></button></li>';
        }).join('');
    }

    function drawControls() {
        document.getElementById('rite-buttons').innerHTML = Object.keys(db.riti).map(function (k) {
            var r = db.riti[k];
            return '<button type="button" data-rite="' + k + '" aria-pressed="' + (k === state.rite) + '">' + esc(en() ? r.en : r.it) + '</button>';
        }).join('');
        document.getElementById('figure-buttons').innerHTML = Object.keys(db.figure).map(function (k) {
            var f = db.figure[k];
            return '<button type="button" data-figure="' + k + '" aria-pressed="' + (k === state.figure) + '">' + esc(en() ? f.en : f.it) + '</button>';
        }).join('');
        var rite = db.riti[state.rite];
        if (rite.colori.indexOf(state.color) === -1) state.color = rite.colori[0];
        document.getElementById('colors-grid').innerHTML = rite.colori.map(function (k) {
            return '<button type="button" data-color="' + k + '" aria-pressed="' + (k === state.color) + '"><span class="chip-swatch" style="background:' + colorHex(k) + '"></span>' + esc(colorName(k)) + '</button>';
        }).join('');
        var c = db.colori[state.color];
        document.getElementById('color-info').innerHTML =
            '<p><strong>' + esc(colorName(state.color)) + '.</strong> ' + esc(en() ? c.d_en : c.d) + '</p>' +
            '<p><strong>' + (en() ? 'When: ' : 'Quando: ') + '</strong>' + esc(en() ? c.u_en : c.u) + '</p>' +
            (state.rite === 'ambrosian' && c.amb ? '<p class="notice">' + esc(CC.t(c, 'amb')) + '</p>' : '') +
            (rite.nota ? '<p class="sources">' + esc(CC.t(rite, 'nota')) + '</p>' : '');
    }

    function render() {
        if (!db) return;
        if (!db.riti[state.rite]) state.rite = 'roman';
        if (!db.figure[state.figure]) state.figure = 'sacerdote';
        drawControls();
        drawFigure();
        var url = new URL(location.href);
        url.searchParams.set('colore', state.color); url.searchParams.set('figura', state.figure);
        url.searchParams.delete('rito');
        history.replaceState(null, '', url);
    }

    /* ---------- Popup ---------- */
    var lastFocus = null;
    function commonsUrl(v) { return 'https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(v.img.replace(/ /g, '_')) + '?width=' + (v.w || 500); }
    function openPopup(k) {
        var v = db.paramenti[k]; if (!v) return;
        lastFocus = document.activeElement;
        document.getElementById('popup-tag').textContent = v.tipo;
        document.getElementById('popup-title').textContent = en() ? v.n_en : v.n;
        document.getElementById('popup-color').textContent = v.colorato
            ? (en() ? 'Colour of the day: ' : 'Colore del giorno: ') + colorName(state.color)
            : (v.fisso ? v.fisso[en() ? 1 : 0] : (en() ? 'Always white' : 'Sempre bianco'));
        document.getElementById('popup-description').textContent = CC.t(v, 'd');
        document.getElementById('popup-who').textContent = CC.t(v, 'chi');
        document.getElementById('popup-uses').textContent = CC.t(v, 'u');
        var rn = document.getElementById('popup-rite');
        rn.hidden = !(state.rite === 'ambrosian' && v.amb); rn.textContent = CC.t(v, 'amb');
        // Dettaglio ingrandito della parte, con il colore scelto
        document.getElementById('popup-figure').innerHTML = '<svg viewBox="60 0 330 760" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
            (k === 'mitra' ? head(true) : '') + PARTS[k](partColor(v), state.rite) + '</svg>';
        var im = document.getElementById('popup-image'), cr = document.getElementById('popup-credit');
        im.hidden = true; cr.hidden = true;
        if (v.img) {
            im.onload = function () { im.hidden = false; cr.hidden = false; };
            im.onerror = function () { im.hidden = true; cr.hidden = true; };
            im.alt = (en() ? 'Photo: ' : 'Foto: ') + (en() ? v.n_en : v.n);
            im.src = commonsUrl(v);
            cr.innerHTML = (en() ? 'Photo: ' : 'Foto: ') + (v.aut ? esc(v.aut) + ', ' : '') + '<a href="https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(v.img.replace(/ /g, '_')) + '" target="_blank" rel="noopener">Wikimedia Commons</a> · ' + esc(en() && v.lic === 'Pubblico dominio' ? 'Public domain' : v.lic);
        }
        document.getElementById('vestments-popup').hidden = false;
        document.getElementById('popup-close').focus();
    }
    function closePopup() {
        document.getElementById('vestments-popup').hidden = true;
        if (lastFocus) lastFocus.focus();
    }

    /* ---------- Eventi ---------- */
    document.addEventListener('click', function (e) {
        var t = e.target.closest ? e.target : null; if (!t) return;
        var b;
        if ((b = t.closest('[data-rite]')) && b.closest('#rite-buttons')) { state.rite = b.dataset.rite; CC.setRite(state.rite); return; }
        if ((b = t.closest('[data-figure]'))) { state.figure = b.dataset.figure; render(); return; }
        if ((b = t.closest('[data-color]'))) { state.color = b.dataset.color; render(); return; }
        if ((b = t.closest('[data-v]')) && !b.closest('#vestments-popup')) { openPopup(b.dataset.v); return; }
        if (t.id === 'vestments-popup') closePopup();
    });
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && !document.getElementById('vestments-popup').hidden) closePopup();
        if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('vest-part')) { e.preventDefault(); openPopup(e.target.getAttribute('data-v')); }
    });
    document.getElementById('popup-close').addEventListener('click', closePopup);
    document.addEventListener('ritechange', function (e) { state.rite = e.detail.rite; render(); });
    document.addEventListener('languagechange', render);

    CC.fetchJSON('assets/data/paramenti.json').then(function (d) {
        db = d; render();
        var v = CC.param('paramento');
        if (v && db.paramenti[v]) openPopup(v);
    }).catch(function () {
        document.getElementById('vest-figure').innerHTML = '<p class="notice">' + (CC.lang() === 'en' ? 'Could not load the vestments. Please try again later.' : 'Impossibile caricare i paramenti. Riprova più tardi.') + '</p>';
    });
})();
