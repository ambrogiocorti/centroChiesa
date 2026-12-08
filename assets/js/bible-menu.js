/* Centro Chiesa – voce "Bibbia" con menu a tendina
   Al passaggio del mouse si apre un pannello a fisarmonica:
   Introduzione · Antico/Nuovo Testamento → gruppi → libri → capitoli.
   Ogni livello ha la sua Introduzione (introduzione.html?id=...). */
(function () {
    'use strict';
    var li = document.getElementById('bible-menu-container');
    if (!li) return;
    var page = location.pathname.split('/').pop();
    var active = ['bibbia.html', 'capitolo.html', 'introduzione.html'].indexOf(page) !== -1;
    var libri = null;
    function en() { return window.CC && window.CC.lang() === 'en'; }
    function esc(s) { return window.CC.escape(s); }
    function t(o) { return en() && o.nome_en ? o.nome_en : o.nome; }
    function L(it, eng) { return en() ? eng : it; }

    li.className = 'nav-dropdown bible-dd';
    li.innerHTML =
        '<a href="bibbia.html" class="nav-dropdown-btn' + (active ? ' active' : '') + '" aria-haspopup="true" aria-expanded="false">' +
        '<span data-lang-key="nav_bible">Bibbia</span> <span class="caret" aria-hidden="true">▾</span></a>' +
        '<div class="bible-panel"><p class="bp-loading">…</p></div>';
    var btn = li.querySelector('.nav-dropdown-btn');
    var panel = li.querySelector('.bible-panel');

    function row(label, key, level) {
        // Riga con pulsante +/− che apre il livello successivo
        return '<div class="bp-row bp-l' + level + '">' +
            '<button type="button" class="bp-toggle" data-key="' + key + '" aria-expanded="false">' +
            '<span>' + esc(label) + '</span><span class="bp-sign" aria-hidden="true">+</span></button></div>' +
            '<div class="bp-children" data-for="' + key + '" hidden>';
    }
    function intro(id, level) {
        return '<a class="bp-link bp-l' + level + '" href="introduzione.html?id=' + id + '">' + L('Introduzione', 'Introduction') + '</a>';
    }
    function chapters(b, level) {
        // La griglia dei capitoli si crea solo quando si apre il libro
        return '<div class="bp-chapters bp-l' + level + '" data-book="' + b.id + '" data-n="' + b.capitoli + '"></div>';
    }
    function build() {
        var html = '<a class="bp-link bp-l0 bp-top" href="introduzione.html?id=bibbia">' + L('Introduzione', 'Introduction') + '</a>';
        libri.testamenti.forEach(function (te) {
            html += row(t(te), te.id, 0) + intro(te.id, 1);
            libri.gruppi.filter(function (g) { return g.testamento === te.id; }).forEach(function (g) {
                if (g.libri.length === 1) { // gruppo di un solo libro (Atti, Apocalisse): si apre direttamente sul libro
                    var b0 = g.libri[0];
                    html += row(t(g), 'b-' + b0.id, 1) + intro(b0.id, 2) + chapters(b0, 2) + '</div>';
                    return;
                }
                html += row(t(g), 'g-' + g.id, 1) + intro(g.id, 2);
                g.libri.forEach(function (b) {
                    html += row(t(b), 'b-' + b.id, 2) + intro(b.id, 3) + chapters(b, 3) + '</div>';
                });
                html += '</div>';
            });
            html += '</div>';
        });
        panel.innerHTML = html;
    }
    function fillChapters(box) {
        if (box.childElementCount) return;
        var id = box.dataset.book, n = +box.dataset.n, links = '';
        for (var i = 1; i <= n; i++) links += '<a href="capitolo.html?libro=' + id + '&cap=' + i + '">' + i + '</a>';
        box.innerHTML = '<p class="bp-hint">' + L('Seleziona il capitolo', 'Choose a chapter') + '</p><div class="bp-grid">' + links + '</div>';
        var q = new URLSearchParams(location.search);
        if (page === 'capitolo.html' && q.get('libro') === id) {
            var cur = box.querySelector('a[href$="&cap=' + q.get('cap') + '"]');
            if (cur) cur.classList.add('current');
        }
    }

    panel.addEventListener('click', function (e) {
        var tg = e.target.closest('.bp-toggle');
        if (!tg) return;
        e.preventDefault();
        e.stopPropagation();
        var kids = panel.querySelector('.bp-children[data-for="' + tg.dataset.key + '"]');
        var open = tg.getAttribute('aria-expanded') !== 'true';
        // Chiude gli altri elementi aperti dello stesso livello, come una fisarmonica
        var parent = tg.closest('.bp-children') || panel;
        Array.prototype.forEach.call(parent.children, function (el) {
            var o = el.classList.contains('bp-row') && el.querySelector('.bp-toggle');
            if (!o || o === tg || o.getAttribute('aria-expanded') !== 'true') return;
            o.setAttribute('aria-expanded', 'false'); o.querySelector('.bp-sign').textContent = '+';
            var k = panel.querySelector('.bp-children[data-for="' + o.dataset.key + '"]'); if (k) k.hidden = true;
        });
        tg.setAttribute('aria-expanded', String(open));
        tg.querySelector('.bp-sign').textContent = open ? '−' : '+';
        if (kids) {
            kids.hidden = !open;
            var ch = null;
            Array.prototype.forEach.call(kids.children, function (el) { if (el.classList.contains('bp-chapters')) ch = el; });
            if (open && ch) fillChapters(ch);
        }
    });

    // Apertura: al passaggio del mouse su desktop; al tocco su touch e nel menu mobile
    var hoverable = window.matchMedia('(hover: hover) and (min-width: 961px)');
    var closeTimer = null;
    function setOpen(open) {
        li.classList.toggle('open', open);
        btn.setAttribute('aria-expanded', String(open));
    }
    li.addEventListener('mouseenter', function () { if (hoverable.matches) { clearTimeout(closeTimer); setOpen(true); } });
    li.addEventListener('mouseleave', function () { if (hoverable.matches) closeTimer = setTimeout(function () { setOpen(false); }, 300); });
    btn.addEventListener('click', function (e) {
        if (hoverable.matches) return; // su desktop il clic porta all'indice dei libri
        e.preventDefault();
        setOpen(!li.classList.contains('open'));
    });
    btn.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); var f = panel.querySelector('a, button'); if (f) f.focus(); }
    });
    li.addEventListener('focusout', function () {
        setTimeout(function () { if (hoverable.matches && !li.contains(document.activeElement)) setOpen(false); }, 0);
    });
    document.addEventListener('click', function (e) { if (!li.contains(e.target)) setOpen(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && li.classList.contains('open')) { setOpen(false); btn.focus(); } });

    window.CC.fetchJSON('assets/data/libri.json').then(function (d) { libri = d; build(); }).catch(function () {
        panel.innerHTML = '<a class="bp-link bp-l0" href="bibbia.html">' + L('Tutti i libri', 'All books') + '</a>';
    });
    document.addEventListener('languagechange', function () { if (libri) build(); });
})();
