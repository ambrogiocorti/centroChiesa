/* Centro Chiesa – catechismo (catechismo.html e lezione-catechismo.html?lezione=1-2) */
(function () {
    'use strict';
    var CC = window.CC;
    var db = null;
    var isLessonPage = !!document.getElementById('lesson-body');
    var currentYear = CC.param('anno');

    function findLesson(id) {
        var r = null;
        db.anni.forEach(function (a) {
            a.lezioni.forEach(function (l, i) { if (l.id === id) r = { anno: a, lezione: l, index: i }; });
        });
        return r;
    }

    function renderList() {
        var en = CC.lang() === 'en';
        var side = document.getElementById('years-sidebar-container');
        var list = document.getElementById('lessons-list-container');
        if (!db.anni.some(function (a) { return a.id === currentYear; })) currentYear = db.anni[0].id;
        side.innerHTML = db.anni.map(function (a) {
            return '<button type="button" class="year-btn' + (a.id === currentYear ? ' active' : '') + '" data-year="' + a.id + '" aria-pressed="' + (a.id === currentYear) + '">' +
                '<span>' + CC.escape(CC.t(a, 'nome')) + '</span><span>' + CC.escape(CC.t(a, 'eta')) + '</span></button>';
        }).join('');
        var anno = db.anni.filter(function (a) { return a.id === currentYear; })[0];
        document.getElementById('current-year-title').textContent = CC.t(anno, 'nome') + ' – ' + CC.t(anno, 'tema');
        document.getElementById('current-year-desc').textContent = CC.t(anno, 'descrizione');
        list.innerHTML = anno.lezioni.map(function (l, i) {
            return '<article class="lesson-card"><p class="eyebrow">' + (en ? 'Lesson ' : 'Lezione ') + (i + 1) + ' · ' + CC.escape(CC.t(l, 'parola')) + '</p>' +
                '<h3>' + CC.escape(CC.t(l, 'titolo')) + '</h3><p>' + CC.escape(CC.t(l, 'sintesi')) + '</p>' +
                '<a class="read-lesson-btn" href="lezione-catechismo.html?lezione=' + encodeURIComponent(l.id) + '">' + (en ? 'Open the lesson →' : 'Apri la lezione →') + '</a></article>';
        }).join('');
    }

    function renderLesson() {
        var en = CC.lang() === 'en';
        var body = document.getElementById('lesson-body');
        var found = findLesson(CC.param('lezione') || '');
        if (!found) {
            document.getElementById('lesson-title').textContent = en ? 'Lesson not found' : 'Lezione non trovata';
            document.getElementById('lesson-year-eyebrow').textContent = '';
            body.innerHTML = '<p><a href="catechismo.html">' + (en ? 'Back to the list of lessons' : 'Torna all\'elenco delle lezioni') + '</a></p>';
            return;
        }
        var a = found.anno, l = found.lezione;
        var t = function (f) { return CC.t(l, f); };
        document.title = t('titolo') + (en ? ' – Catechism' : ' – Catechismo') + ' – Centro Chiesa';
        document.getElementById('lesson-year-eyebrow').textContent = CC.t(a, 'nome') + ' · ' + (en ? 'Lesson ' : 'Lezione ') + (found.index + 1);
        document.getElementById('lesson-title').textContent = t('titolo');
        var back = document.querySelector('main a.contact-link[href^="catechismo.html"]');
        if (back) back.href = 'catechismo.html?anno=' + a.id;

        var html = '<p><span class="tag">' + CC.escape(CC.t(a, 'tema')) + '</span><span class="tag">' + CC.escape(CC.t(a, 'eta')) + '</span></p>' +
            '<section class="lesson-section"><h2>🎯 ' + (en ? 'Goal' : 'Obiettivo') + '</h2><p>' + CC.escape(t('obiettivo')) + '</p></section>' +
            '<section class="lesson-section"><h2>📖 ' + (en ? 'Word of God' : 'Parola di Dio') + '</h2><p><strong>' + CC.escape(t('parola')) + '</strong></p>' +
            t('racconto').map(function (p) { return '<p>' + CC.escape(p) + '</p>'; }).join('') + '</section>' +
            '<section class="lesson-section"><h2>🧩 ' + (en ? 'Activities' : 'Attività') + '</h2><ul>' +
            t('attivita').map(function (x) { return '<li>' + CC.escape(x) + '</li>'; }).join('') + '</ul></section>' +
            riteBox(l) +
            '<div class="prayer-box"><p>' + CC.escape(t('preghiera')) + '</p></div>';

        var prev = a.lezioni[found.index - 1], next = a.lezioni[found.index + 1];
        html += '<nav class="chapter-nav">' +
            (prev ? '<a class="btn btn-secondary" href="lezione-catechismo.html?lezione=' + prev.id + '">← ' + CC.escape(CC.t(prev, 'titolo')) + '</a>' : '<span></span>') +
            (next ? '<a class="btn btn-secondary" href="lezione-catechismo.html?lezione=' + next.id + '">' + CC.escape(CC.t(next, 'titolo')) + ' →</a>' : '<span></span>') +
            '</nav>';
        body.innerHTML = html;
    }

    // Approfondimento per il rito scelto (romano o ambrosiano)
    function riteBox(l) {
        var rt = CC.rite ? CC.rite() : 'roman', x = l.riti && l.riti[rt];
        if (x && CC.lang() === 'en' && l.riti_en && l.riti_en[rt]) x = l.riti_en[rt];
        if (!x) return '';
        return '<section class="lesson-section rite-note"><h2>⛪ ' + CC.escape((CC.lang() === 'en' ? 'In the ' + CC.riteLabel(rt) + ' rite' : 'Nel rito ' + CC.riteLabel(rt).toLowerCase())) + '</h2>' +
            x.map(function (p) { return '<p>' + CC.escape(p) + '</p>'; }).join('') + '</section>';
    }

    function render() { if (!db) return; isLessonPage ? renderLesson() : renderList(); }

    document.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('.year-btn');
        if (!b) return;
        currentYear = b.dataset.year;
        history.replaceState(null, '', '?anno=' + currentYear);
        renderList();
    });
    document.addEventListener('languagechange', render);
    document.addEventListener('ritechange', render);

    CC.fetchJSON('assets/data/catechismo.json').then(function (d) { db = d; render(); }).catch(function () {
        var el = document.getElementById(isLessonPage ? 'lesson-body' : 'lessons-list-container');
        if (el) el.innerHTML = '<p class="notice">' + (CC.lang() === 'en' ? 'Could not load the lessons. Please try again later.' : 'Impossibile caricare le lezioni. Riprova più tardi.') + '</p>';
    });
})();
