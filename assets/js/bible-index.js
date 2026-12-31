/* Pane e Parola – indice della Bibbia (bibbia.html) */
(function () {
    'use strict';
    var CC = window.CC;
    var root = document.getElementById('bible-index');
    var filter = document.getElementById('book-filter');
    var libri = null, commenti = [];  // commenti: id dei libri che li hanno

    function norm(s) { return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }

    function render() {
        if (!libri) return;
        var en = CC.lang() === 'en';
        var q = filter && filter.value ? norm(filter.value.trim()) : '';
        var html = '';
        libri.testamenti.forEach(function (t) {
            var groups = libri.gruppi.filter(function (g) { return g.testamento === t.id; });
            var block = '';
            groups.forEach(function (g) {
                var books = g.libri.filter(function (b) {
                    return !q || norm(b.nome).indexOf(q) !== -1 || norm(b.nome_en).indexOf(q) !== -1;
                });
                if (!books.length) return;
                block += '<div class="book-group" id="' + g.id + '"><h3>' + CC.escape(CC.t(g, 'nome')) + '</h3><div class="books-grid">' +
                    books.map(function (b) {
                        return '<button type="button" class="book-btn" id="libro-' + b.id + '" data-book="' + b.id + '" aria-expanded="false">' +
                            '<span>' + CC.escape(CC.t(b, 'nome')) + '</span><small>' + b.capitoli + '</small></button>';
                    }).join('') + '</div></div>';
            });
            if (block) html += '<section class="testament"><h2>' + CC.escape(CC.t(t, 'nome')) + '</h2>' + block + '</section>';
        });
        root.innerHTML = html || '<p class="notice">' + (en ? 'No book found.' : 'Nessun libro trovato.') + '</p>';
    }

    function bookById(id) {
        var r = null;
        libri.gruppi.forEach(function (g) { g.libri.forEach(function (b) { if (b.id === id) r = b; }); });
        return r;
    }

    function toggleBook(btn) {
        var grid = btn.parentElement;
        var open = grid.querySelector('.chapters-panel');
        var wasThis = btn.getAttribute('aria-expanded') === 'true';
        if (open) open.remove();
        grid.querySelectorAll('.book-btn').forEach(function (x) { x.setAttribute('aria-expanded', 'false'); });
        if (wasThis) return;
        var b = bookById(btn.dataset.book);
        var en = CC.lang() === 'en';
        var panel = document.createElement('div');
        panel.className = 'chapters-panel';
        var links = '';
        var hasC = commenti.indexOf(b.id) !== -1;
        for (var i = 1; i <= b.capitoli; i++) {
            links += '<a href="capitolo.html?libro=' + b.id + '&cap=' + i + '"' + (hasC ? ' class="has-commentary" title="' + (en ? 'With commentary' : 'Con commento') + '"' : '') + '>' + i + '</a>';
        }
        panel.innerHTML = '<h4>' + CC.escape(CC.t(b, 'nome')) + ' – ' + (en ? 'choose a chapter' : 'scegli un capitolo') + '</h4><div class="chapters-grid">' + links + '</div>';
        // inserisci il pannello dopo l'ultima card della stessa riga
        var items = Array.prototype.slice.call(grid.querySelectorAll('.book-btn'));
        var top = btn.offsetTop, after = btn;
        items.forEach(function (x) { if (x.offsetTop === top) after = x; });
        after.insertAdjacentElement('afterend', panel);
        btn.setAttribute('aria-expanded', 'true');
    }

    root.addEventListener('click', function (e) {
        var btn = e.target.closest('.book-btn');
        if (btn) toggleBook(btn);
    });
    if (filter) filter.addEventListener('input', render);
    document.addEventListener('languagechange', render);

    Promise.all([
        CC.fetchJSON('assets/data/libri.json'),
        CC.fetchJSON('assets/data/commenti/indice.json').catch(function () { return []; })
    ]).then(function (res) {
        libri = res[0]; commenti = res[1];
        render();
        var h = location.hash.slice(1);
        if (h) {
            var target = document.getElementById(h);
            if (target) {
                if (target.classList.contains('book-btn')) toggleBook(target);
                target.scrollIntoView();
            }
        }
    }).catch(function () {
        root.innerHTML = '<p class="notice">' + (CC.lang() === 'en' ? 'Could not load the list of books.' : 'Impossibile caricare l\'elenco dei libri.') + '</p>';
    });
})();
