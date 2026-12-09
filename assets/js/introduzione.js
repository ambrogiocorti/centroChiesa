/* Centro Chiesa – introduzione.html?id=bibbia|at|nt|<gruppo>|<libro> */
(function () {
    'use strict';
    var CC = window.CC, esc = CC.escape;
    function en() { return CC.lang() === 'en'; }
    function t(o) { return CC.t(o, 'nome'); }
    var data = null;

    function find(libri, id) {
        var r = { kind: null };
        libri.testamenti.forEach(function (te) { if (te.id === id) r = { kind: 'testamento', obj: te }; });
        libri.gruppi.forEach(function (g) {
            if (g.id === id && g.libri.length > 1) r = { kind: 'gruppo', obj: g, te: g.testamento };
            g.libri.forEach(function (b) { if (b.id === id) r = { kind: 'libro', obj: b, gruppo: g, te: g.testamento }; });
        });
        if (id === 'bibbia') r = { kind: 'bibbia', obj: { nome: 'La Bibbia', nome_en: 'The Bible' } };
        return r;
    }
    function link(id, label) { return '<a href="introduzione.html?id=' + id + '">' + esc(label) + '</a>'; }

    function render() {
        if (!data) return;
        var libri = data[0], intro = en() && data[2] ? Object.assign({}, data[1], data[2]) : data[1];
        var id = CC.param('id') || 'bibbia';
        var f = find(libri, id);
        if (!f.kind || !intro[id]) {
            document.getElementById('intro-title').textContent = en() ? 'Page not found' : 'Pagina non trovata';
            document.getElementById('intro-text').innerHTML = '<p><a href="introduzione.html?id=bibbia">' + (en() ? 'Introduction to the Bible' : 'Introduzione alla Bibbia') + '</a></p>';
            return;
        }
        var teObj = f.te && libri.testamenti.filter(function (x) { return x.id === f.te; })[0];
        var crumbs = [link('bibbia', en() ? 'Bible' : 'Bibbia')];
        if (teObj) crumbs.push(link(teObj.id, t(teObj)));
        if (f.kind === 'libro' && f.gruppo.libri.length > 1) crumbs.push(link(f.gruppo.id, t(f.gruppo)));
        document.getElementById('intro-crumbs').innerHTML = f.kind === 'bibbia' ? '' : crumbs.join(' › ');
        document.getElementById('intro-eyebrow').textContent = en() ? 'Introduction' : 'Introduzione';
        var title = f.kind === 'libro' ? t(f.obj) : t(f.obj);
        document.getElementById('intro-title').textContent = title;
        document.title = (en() ? 'Introduction: ' : 'Introduzione: ') + title + ' – Centro Chiesa';
        document.getElementById('intro-text').innerHTML = intro[id].map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('');

        var more = '';
        if (f.kind === 'bibbia') {
            more = '<div class="intro-children">' + libri.testamenti.map(function (x) {
                return '<a href="introduzione.html?id=' + x.id + '"><strong>' + esc(t(x)) + '</strong></a>';
            }).join('') + '</div>';
        } else if (f.kind === 'testamento') {
            more = '<div class="intro-children">' + libri.gruppi.filter(function (g) { return g.testamento === id; }).map(function (g) {
                var target = g.libri.length === 1 ? g.libri[0].id : g.id;
                return '<a href="introduzione.html?id=' + target + '"><strong>' + esc(t(g)) + '</strong><small>' + g.libri.length + (g.libri.length === 1 ? (en() ? ' book' : ' libro') : (en() ? ' books' : ' libri')) + '</small></a>';
            }).join('') + '</div>';
        } else if (f.kind === 'gruppo') {
            more = '<div class="intro-children">' + f.obj.libri.map(function (b) {
                return '<a href="introduzione.html?id=' + b.id + '"><strong>' + esc(t(b)) + '</strong><small>' + b.capitoli + (en() ? ' chapters' : ' capitoli') + '</small></a>';
            }).join('') + '</div>';
        } else if (f.kind === 'libro') {
            var links = '';
            for (var i = 1; i <= f.obj.capitoli; i++) links += '<a href="capitolo.html?libro=' + f.obj.id + '&cap=' + i + '">' + i + '</a>';
            more = '<div class="chapters-panel"><h4>' + (en() ? 'Choose a chapter' : 'Seleziona il capitolo') + '</h4><div class="chapters-grid">' + links + '</div></div>';
        }
        document.getElementById('intro-more').innerHTML = more;
    }
    Promise.all([CC.fetchJSON('assets/data/libri.json'), CC.fetchJSON('assets/data/introduzioni.json'), CC.fetchJSON('assets/data/introduzioni-en.json').catch(function () { return null; })]).then(function (d) { data = d; render(); })
        .catch(function () { document.getElementById('intro-text').innerHTML = '<p class="notice">' + (CC.lang() === 'en' ? 'Could not load the introduction.' : 'Impossibile caricare l\'introduzione.') + '</p>'; });
    document.addEventListener('languagechange', render);
})();
