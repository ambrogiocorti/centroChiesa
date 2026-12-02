/* Centro Chiesa – voce "Bibbia" con menu a tendina */
(function () {
    'use strict';
    var li = document.getElementById('bible-menu-container');
    if (!li) return;
    var page = location.pathname.split('/').pop();
    var active = page === 'bibbia.html' || page === 'capitolo.html';

    li.className = 'nav-dropdown';
    li.innerHTML =
        '<button type="button" class="nav-dropdown-btn' + (active ? ' active' : '') + '" aria-expanded="false" aria-haspopup="true">' +
        '<span data-lang-key="nav_bible">Bibbia</span> <span class="caret" aria-hidden="true">▾</span></button>' +
        '<div class="nav-dropdown-menu">' +
        '<a href="bibbia.html" data-lang-key="bible_all_books">Tutti i libri</a>' +
        '<span class="dropdown-label" data-lang-key="bible_ot">Antico Testamento</span>' +
        '<a href="bibbia.html#pentateuco" data-lang-key="bible_pentateuch">Pentateuco</a>' +
        '<a href="bibbia.html#sapienziali" data-lang-key="bible_wisdom">Libri sapienziali e Salmi</a>' +
        '<a href="bibbia.html#profetici" data-lang-key="bible_prophets">Profeti</a>' +
        '<span class="dropdown-label" data-lang-key="bible_nt">Nuovo Testamento</span>' +
        '<a href="bibbia.html#vangeli" data-lang-key="bible_gospels">Vangeli</a>' +
        '<a href="bibbia.html#lettere" data-lang-key="bible_letters">Atti e Lettere</a>' +
        '</div>';
    if (active) li.querySelector('.nav-dropdown-btn').style.color = 'var(--primary-color)';

    var btn = li.querySelector('.nav-dropdown-btn');
    function setOpen(open) {
        li.classList.toggle('open', open);
        btn.setAttribute('aria-expanded', String(open));
    }
    btn.addEventListener('click', function (e) {
        e.stopPropagation();
        setOpen(!li.classList.contains('open'));
    });
    document.addEventListener('click', function (e) {
        if (!li.contains(e.target)) setOpen(false);
    });
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') setOpen(false);
    });
})();
