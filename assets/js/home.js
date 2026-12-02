/* Centro Chiesa – box "Oggi nella liturgia" in home */
(function () {
    'use strict';
    if (!window.Liturgy) return;
    function render() {
        var en = window.CC.lang() === 'en';
        var x = window.Liturgy.forDate(window.Liturgy.todayIso(), 'roman');
        var date = new Date().toLocaleDateString(en ? 'en-GB' : 'it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
        document.getElementById('today-swatch').style.background = x.colorInfo.hex;
        document.getElementById('today-title').textContent = x.celebration || x.season;
        document.getElementById('today-sub').textContent = date + ' · ' + (x.celebration ? x.season + ' · ' : '') +
            (en ? 'Colour: ' + x.colorInfo.en : 'Colore: ' + x.colorInfo.it);
    }
    render();
    document.addEventListener('languagechange', render);
})();
