/* =========================================================
   Pane e Parola – pannello di amministrazione
   Sito statico su GitHub Pages: ogni salvataggio è un commit
   nel repository tramite l'API di GitHub (token personale).
   ========================================================= */
(function () {
    'use strict';

    // ------------------------------------------------------------------
    // Impostazioni
    // ------------------------------------------------------------------
    var DEFAULTS = { owner: 'ambrogiocorti', repo: 'centroChiesa', branch: 'main' };
    var cfg = Object.assign({}, DEFAULTS, readJSON(localStorage.getItem('cc-admin-cfg')) || {});
    var token = sessionStorage.getItem('cc-admin-token') || localStorage.getItem('cc-admin-token') || '';
    var SITE = new URL('../', location.href).href;          // radice del sito pubblico
    var DATA = 'assets/data/';

    function readJSON(s) { try { return JSON.parse(s); } catch (e) { return null; } }
    function saveCfg() { localStorage.setItem('cc-admin-cfg', JSON.stringify(cfg)); }

    // ------------------------------------------------------------------
    // Utilità DOM
    // ------------------------------------------------------------------
    function h(tag, attrs) {
        var el = document.createElement(tag);
        if (attrs) Object.keys(attrs).forEach(function (k) {
            var v = attrs[k];
            if (v == null || v === false) return;
            if (k === 'class') el.className = v;
            else if (k === 'text') el.textContent = v;
            else if (k === 'html') el.innerHTML = v;
            else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
            else if (k in el && typeof v !== 'string') el[k] = v;
            else el.setAttribute(k, v === true ? '' : v);
        });
        for (var i = 2; i < arguments.length; i++) append(el, arguments[i]);
        return el;
    }
    function append(el, c) {
        if (c == null || c === false) return;
        if (Array.isArray(c)) c.forEach(function (x) { append(el, x); });
        else el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
    function trunc(s, n) { s = String(s || ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
    function slug(s) {
        return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
            .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    }
    var toastTimer;
    function toast(msg, isError) {
        var t = document.getElementById('toast');
        t.textContent = msg; t.className = 'show' + (isError ? ' error' : '');
        clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.className = ''; }, isError ? 7000 : 3500);
    }
    function fmtDate(iso) {
        var d = new Date(iso);
        return d.toLocaleDateString('it-IT', { day: '2-digit', month: 'short', year: 'numeric' }) + ' ' +
            d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
    }
    function todayISO() {
        var d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
        return d.toISOString().slice(0, 10);
    }

    // ------------------------------------------------------------------
    // API GitHub
    // ------------------------------------------------------------------
    function api(path, opts) {
        opts = opts || {};
        var headers = { 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
        if (token) headers.Authorization = 'Bearer ' + token;
        if (opts.body) headers['Content-Type'] = 'application/json';
        return fetch('https://api.github.com' + path, {
            method: opts.method || 'GET', headers: headers, cache: 'no-store',
            body: opts.body ? JSON.stringify(opts.body) : undefined
        }).then(function (r) {
            if (r.status === 204) return null;
            return r.json().catch(function () { return {}; }).then(function (j) {
                if (!r.ok) {
                    var e = new Error(errorText(r.status, j));
                    e.status = r.status; throw e;
                }
                return j;
            });
        });
    }
    function errorText(status, j) {
        if (status === 401) return 'Chiave di accesso non valida o scaduta.';
        if (status === 403) return 'Permessi insufficienti: la chiave deve avere "Contents: Read and write" sul repository.';
        if (status === 404) return 'Non trovato (controlla il nome del repository nelle Impostazioni).';
        if (status === 409) return 'Il file è stato modificato nel frattempo da qualcun altro.';
        if (status === 422) return 'GitHub ha rifiutato la modifica: ' + (j && j.message || '');
        return 'Errore GitHub ' + status + (j && j.message ? ': ' + j.message : '');
    }
    function repoPath(p) { return '/repos/' + cfg.owner + '/' + cfg.repo + p; }
    function contentsPath(path) {
        return repoPath('/contents/' + path.split('/').map(encodeURIComponent).join('/'));
    }
    function b64ToText(b64) {
        var bin = atob(b64.replace(/\s/g, ''));
        var bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return new TextDecoder('utf-8').decode(bytes);
    }
    function bytesToB64(bytes) {
        var s = '', CH = 0x8000;
        for (var i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
        return btoa(s);
    }
    function textToB64(text) { return bytesToB64(new TextEncoder().encode(text)); }

    var cache = {};   // path -> { sha, text }
    function getFile(path, fresh) {
        if (!fresh && cache[path]) return Promise.resolve(cache[path]);
        return api(contentsPath(path) + '?ref=' + encodeURIComponent(cfg.branch)).then(function (j) {
            if (Array.isArray(j)) throw new Error(path + ' è una cartella');
            var p = j.encoding === 'base64' && j.content
                ? Promise.resolve(b64ToText(j.content))
                : api(repoPath('/git/blobs/' + j.sha)).then(function (b) { return b64ToText(b.content); });
            return p.then(function (text) { cache[path] = { sha: j.sha, text: text }; return cache[path]; });
        });
    }
    function putFile(path, content, sha, message, isBase64) {
        return api(contentsPath(path), {
            method: 'PUT',
            body: { message: message, content: isBase64 ? content : textToB64(content), sha: sha || undefined, branch: cfg.branch }
        }).then(function (j) {
            if (!isBase64) cache[path] = { sha: j.content.sha, text: content };
            else delete cache[path];
            lastSave = new Date(); updateStatus();
            return j;
        });
    }
    function deleteFile(path, sha, message) {
        return api(contentsPath(path), { method: 'DELETE', body: { message: message, sha: sha, branch: cfg.branch } })
            .then(function () { delete cache[path]; lastSave = new Date(); updateStatus(); });
    }
    function listDir(path) {
        return api(contentsPath(path) + '?ref=' + encodeURIComponent(cfg.branch));
    }
    function getJSON(path, fresh) {
        return getFile(path, fresh).then(function (f) { return JSON.parse(f.text); });
    }
    // Riscrive il JSON con lo stesso stile di rientro del file originale
    function stringifyLike(data, original) {
        var m = /^[\[{]\r?\n([ \t]+)/.exec(original || '');
        var indent = m ? m[1] : (original && !/^[\[{]\r?\n/.test(original) ? 0 : 2);
        var out = JSON.stringify(data, null, indent);
        if (original && /\n$/.test(original)) out += '\n';
        return out;
    }
    // Legge il file aggiornato, applica la modifica e salva (riprova una volta in caso di conflitto)
    function commitJSON(path, mutate, message, createIfMissing) {
        function attempt(n) {
            return getFile(path, true).catch(function (e) {
                if (e.status === 404 && createIfMissing) return { sha: null, text: '' };
                throw e;
            }).then(function (f) {
                var data = f.text ? JSON.parse(f.text) : clone(createIfMissing);
                var result = mutate(data);
                return putFile(path, stringifyLike(data, f.text), f.sha, message).then(function () { return result; });
            }).catch(function (e) {
                if (e.status === 409 && n === 0) return attempt(1);
                throw e;
            });
        }
        return attempt(0);
    }
    function commitMsg(text) { return text + ' (dal pannello admin)'; }

    // ------------------------------------------------------------------
    // Stato, menu e router
    // ------------------------------------------------------------------
    var dirty = false, lastSave = null, user = null;
    function setDirty(v) { dirty = v; updateStatus(); }
    function updateStatus() {
        var s = document.getElementById('ab-status');
        if (!s) return;
        s.textContent = dirty ? '● Modifiche non salvate' : (lastSave ? '✓ Salvato alle ' + lastSave.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) + ' · online in circa 1 minuto' : '');
    }
    window.addEventListener('beforeunload', function (e) { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

    var MENU = [
        { r: 'bacheca', ico: '⌂', l: 'Bacheca' },
        { sep: true },
        { r: 'pagine', ico: '▤', l: 'Pagine' },
        { r: 'media', ico: '▣', l: 'Media' },
        { sep: true },
        { r: 'percorsi', ico: '✎', l: 'Catechismo', sub: [{ r: 'percorsi', l: 'Percorsi' }, { r: 'lezioni', l: 'Lezioni' }] },
        { r: 'commenti', ico: '✚', l: 'Bibbia', sub: [{ r: 'commenti', l: 'Commenti ai capitoli' }, { r: 'bibbia', l: 'Testo biblico' }] },
        { r: 'liturgia', ico: '☼', l: 'Liturgia del giorno' },
        { r: 'schede', ico: '⛪', l: 'Schede Chiesa' },
        { r: 'glossario', ico: 'Aa', l: 'Glossario' },
        { r: 'santi', ico: '✝', l: 'Santi' },
        { sep: true },
        { r: 'file', ico: '{ }', l: 'File dati (avanzato)' },
        { r: 'impostazioni', ico: '⚙', l: 'Impostazioni' }
    ];
    function routeGroup(r) {
        for (var i = 0; i < MENU.length; i++) {
            var m = MENU[i];
            if (m.r === r) return m.r;
            if (m.sub && m.sub.some(function (s) { return s.r === r; })) return m.r;
        }
        return r;
    }
    function renderMenu(route) {
        var nav = document.getElementById('menu');
        var group = routeGroup(route);
        var ul = h('ul');
        MENU.forEach(function (m) {
            if (m.sep) { ul.appendChild(h('li', { class: 'sep' })); return; }
            var li = h('li', null, h('a', { href: '#/' + m.r, class: group === m.r ? 'current' : '', title: m.l },
                h('span', { class: 'ico', 'aria-hidden': 'true', text: m.ico }), h('span', { class: 'lbl', text: m.l })));
            if (m.sub && group === m.r) {
                li.appendChild(h('div', { class: 'sub' }, m.sub.map(function (s) {
                    return h('a', { href: '#/' + s.r, class: s.r === route ? 'current' : '' }, s.l);
                })));
            }
            ul.appendChild(li);
        });
        nav.innerHTML = ''; nav.appendChild(ul);
    }

    var lastHash = location.hash;
    function parseHash() {
        var hsh = location.hash.replace(/^#\/?/, '');
        var q = hsh.indexOf('?');
        var parts = (q === -1 ? hsh : hsh.slice(0, q)).split('/');
        return { route: parts[0] || 'bacheca', action: parts[1] || '', params: new URLSearchParams(q === -1 ? '' : hsh.slice(q + 1)) };
    }
    function go(hash, replace) {
        setDirty(false);
        if (replace) { history.replaceState(null, '', hash); lastHash = location.hash; router(); }
        else location.hash = hash;
    }
    window.addEventListener('hashchange', function () {
        if (dirty && !confirm('Ci sono modifiche non salvate. Uscire comunque?')) {
            history.replaceState(null, '', lastHash); return;
        }
        setDirty(false); lastHash = location.hash; router();
    });

    var content;
    function router() {
        var p = parseHash();
        renderMenu(p.route);
        content.innerHTML = '<div class="loading"><span class="spinner"></span> Caricamento…</div>';
        window.scrollTo(0, 0);
        var view = VIEWS[p.route] || VIEWS.bacheca;
        Promise.resolve().then(function () { return view(p); }).then(function (el) {
            if (el) { content.innerHTML = ''; content.appendChild(el); }
        }).catch(function (e) {
            console.error(e);
            content.innerHTML = '';
            content.appendChild(h('div', { class: 'notice notice-error' }, h('p', null, e.message || String(e))));
        });
    }

    // ------------------------------------------------------------------
    // Motore dei moduli
    // ------------------------------------------------------------------
    // Tipi: text, number, date, textarea, paras (paragrafi separati da riga vuota),
    // lines (una voce per riga), select, check, group, repeater, row (due campi affiancati)
    function buildForm(fields, obj) {
        return h('div', { class: 'fields' }, fields.map(function (f) { return buildField(f, obj); }));
    }
    function onEdit() { setDirty(true); }
    function buildField(f, obj) {
        if (f.t === 'row') return h('div', { class: 'row2' }, f.fields.map(function (x) { return buildField(x, obj); }));
        if (f.t === 'group') {
            if (!obj[f.k] || typeof obj[f.k] !== 'object') obj[f.k] = {};
            return h('fieldset', { class: 'group' }, h('legend', null, f.l), f.help ? h('p', { class: 'help description', text: f.help }) : null,
                buildForm(f.fields, obj[f.k]));
        }
        if (f.t === 'repeater') return buildRepeater(f, obj);
        var id = 'f-' + Math.random().toString(36).slice(2, 9);
        var wrap = h('div', { class: 'field' });
        var input;
        var val = obj[f.k];
        switch (f.t) {
            case 'textarea':
                input = h('textarea', { id: id, class: f.tall ? 'tall' : '', rows: f.rows || 4 });
                input.value = val == null ? '' : val;
                input.addEventListener('input', function () { obj[f.k] = input.value; onEdit(); });
                break;
            case 'paras':
            case 'lines':
                var sep = f.t === 'paras' ? '\n\n' : '\n';
                input = h('textarea', { id: id, class: f.tall ? 'tall' : '', rows: f.rows || (f.t === 'paras' ? 6 : 4) });
                input.value = Array.isArray(val) ? val.join(sep) : (val || '');
                input.addEventListener('input', function () {
                    obj[f.k] = input.value.split(f.t === 'paras' ? /\n\s*\n/ : /\n/)
                        .map(function (s) { return s.trim(); }).filter(Boolean);
                    onEdit();
                });
                break;
            case 'select':
                var opts = typeof f.options === 'function' ? f.options() : f.options;
                input = h('select', { id: id }, opts.map(function (o) {
                    o = typeof o === 'string' ? { v: o, l: o } : o;
                    return h('option', { value: o.v }, o.l);
                }));
                if (val != null && !opts.some(function (o) { return (o.v || o) === String(val); }))
                    input.appendChild(h('option', { value: val }, val));
                input.value = val == null ? (f.def || '') : String(val);
                if (val == null && input.value) obj[f.k] = input.value;
                input.addEventListener('change', function () { obj[f.k] = input.value; onEdit(); if (f.onchange) f.onchange(input.value, obj); });
                break;
            case 'check':
                input = h('input', { type: 'checkbox', id: id });
                input.checked = !!val;
                input.addEventListener('change', function () {
                    if (input.checked) obj[f.k] = true; else delete obj[f.k];
                    onEdit();
                });
                wrap.appendChild(h('label', { class: 'check', for: id }, input, f.l));
                if (f.help) wrap.appendChild(h('div', { class: 'help', text: f.help }));
                return wrap;
            default:
                input = h('input', { id: id, type: f.t === 'number' ? 'number' : (f.t === 'date' ? 'date' : 'text') });
                if (f.t === 'number' && f.min != null) input.min = f.min;
                input.value = val == null ? '' : val;
                input.addEventListener('input', function () {
                    obj[f.k] = f.t === 'number' ? (input.value === '' ? '' : Number(input.value)) : input.value;
                    onEdit();
                });
        }
        if (f.readonly) input.disabled = true;
        if (f.ph) input.placeholder = f.ph;
        if (f.required) input.required = true;
        if (f.l) wrap.appendChild(h('label', { for: id }, f.l, f.required ? ' *' : ''));
        wrap.appendChild(input);
        if (f.help) wrap.appendChild(h('div', { class: 'help', text: f.help }));
        return wrap;
    }
    function buildRepeater(f, obj) {
        if (!Array.isArray(obj[f.k])) obj[f.k] = [];
        var arr = obj[f.k];
        var list = h('div', { class: 'repeater' });
        var openSet = new Set();
        function draw() {
            list.innerHTML = '';
            arr.forEach(function (item, i) {
                var isOpen = f.open || openSet.has(item);
                var box = h('div', { class: 'repeater-item' + (isOpen ? ' open' : '') });
                var titleText = f.itemLabel ? f.itemLabel(item, i) : (f.singular + ' ' + (i + 1));
                var head = h('div', { class: 'repeater-head', onclick: function (e) {
                    if (e.target.closest('button') || f.open) return;
                    if (openSet.has(item)) openSet.delete(item); else openSet.add(item);
                    box.classList.toggle('open');
                } },
                    h('span', { class: 'rt', html: titleText }),
                    h('button', { type: 'button', class: 'icon-btn', title: 'Sposta su', disabled: i === 0, onclick: function () { move(i, -1); } }, '↑'),
                    h('button', { type: 'button', class: 'icon-btn', title: 'Sposta giù', disabled: i === arr.length - 1, onclick: function () { move(i, 1); } }, '↓'),
                    h('button', { type: 'button', class: 'icon-btn del', title: 'Elimina', onclick: function () {
                        if (!confirm('Eliminare questo elemento (' + h('div', { html: titleText }).textContent + ')?')) return;
                        arr.splice(i, 1); onEdit(); draw();
                    } }, '✕'));
                box.appendChild(head);
                var body = h('div', { class: 'repeater-body' }, buildForm(f.fields, item));
                if (!f.open) body.addEventListener('input', function () {
                    head.querySelector('.rt').innerHTML = f.itemLabel ? f.itemLabel(item, i) : (f.singular + ' ' + (i + 1));
                });
                box.appendChild(body);
                list.appendChild(box);
            });
        }
        function move(i, d) {
            var j = i + d; if (j < 0 || j >= arr.length) return;
            var t = arr[i]; arr[i] = arr[j]; arr[j] = t; onEdit(); draw();
        }
        draw();
        return h('div', { class: 'field' }, f.l ? h('div', { class: 'flabel', text: f.l }) : null,
            f.help ? h('div', { class: 'help description', text: f.help }) : null, list,
            h('button', { type: 'button', class: 'button', onclick: function () {
                var it = f.create ? f.create(arr) : {};
                arr.push(it); openSet.add(it); onEdit(); draw();
                var last = list.lastElementChild; if (last) { last.scrollIntoView({ block: 'center' }); var inp = last.querySelector('input,textarea'); if (inp) inp.focus(); }
            } }, '+ Aggiungi ' + (f.singular || 'elemento').toLowerCase()));
    }
    // Rimuove i campi vuoti facoltativi
    function prune(fields, obj) {
        fields.forEach(function (f) {
            if (f.t === 'row') return prune(f.fields, obj);
            var v = obj[f.k];
            if (f.t === 'group' && v) { prune(f.fields, v); }
            if (f.t === 'repeater' && Array.isArray(v)) v.forEach(function (it) { prune(f.fields, it); });
            if (!f.keepEmpty && (v === '' || v == null || (Array.isArray(v) && !v.length) ||
                (v && typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length))) delete obj[f.k];
        });
        return obj;
    }

    // ------------------------------------------------------------------
    // Componenti di pagina
    // ------------------------------------------------------------------
    function head(title, actions, desc) {
        return [h('div', { class: 'wrap-head' }, h('h1', null, title), actions || null),
            desc ? h('p', { class: 'description', html: desc }) : null];
    }
    function addNew(hash, label) { return h('a', { class: 'page-title-action', href: hash }, label || 'Aggiungi nuovo'); }

    // Tabella elenco con ricerca
    function listTable(opts) {
        // opts: columns [{l, v(row)->string|Node, main}], rows [], search(row)->string, empty, filters
        var root = h('div');
        var q = h('input', { type: 'search', placeholder: 'Cerca…', 'aria-label': 'Cerca' });
        var count = h('span', { class: 'count' });
        var tbody = h('tbody');
        function draw() {
            var term = q.value.trim().toLowerCase();
            var rows = opts.rows.filter(function (r) { return !term || (opts.search(r) || '').toLowerCase().indexOf(term) !== -1; });
            count.textContent = rows.length + (rows.length === 1 ? ' elemento' : ' elementi');
            tbody.innerHTML = '';
            if (!rows.length) tbody.appendChild(h('tr', null, h('td', { colspan: opts.columns.length, class: 'empty' }, opts.empty || 'Nessun elemento trovato.')));
            rows.slice(0, opts.limit || 500).forEach(function (r) {
                tbody.appendChild(h('tr', null, opts.columns.map(function (c) {
                    var v = c.v(r);
                    return h('td', { class: c.cls || '' }, v instanceof Node ? v : String(v == null ? '' : v));
                })));
            });
        }
        q.addEventListener('input', draw);
        root.appendChild(h('div', { class: 'tablenav' }, h('span', { class: 'search-box' }, q), opts.filters || null, count));
        root.appendChild(h('table', { class: 'list' },
            h('thead', null, h('tr', null, opts.columns.map(function (c) { return h('th', { style: c.w ? 'width:' + c.w : null }, c.l); }))),
            tbody));
        draw();
        return root;
    }
    function titleCell(text, href, actions, sub) {
        return h('div', null,
            h('div', { class: 'title' }, h('a', { href: href }, text || '(senza titolo)')),
            sub ? h('div', { class: 'muted' }, sub) : null,
            h('div', { class: 'row-actions' }, actions.map(function (a, i) { return [i ? ' | ' : '', a]; })));
    }
    function delLink(label, fn) {
        return h('button', { type: 'button', class: 'button-link delete', onclick: fn }, label || 'Elimina');
    }

    // Schermata di modifica stile WordPress: colonna principale + riquadro "Pubblica"
    function editScreen(o) {
        // o: title, isNew, main (Node), side (Node[]), onSave() -> Promise, onDelete, viewUrl, backHash
        var saveBtn = h('button', { type: 'submit', class: 'button button-primary button-large' }, o.isNew ? 'Pubblica' : 'Aggiorna');
        var form = h('form', { class: 'edit-layout', novalidate: true },
            h('div', null, o.main),
            h('div', { class: 'side' },
                h('div', { class: 'postbox' }, h('h2', null, 'Pubblica'),
                    h('div', { class: 'inside' },
                        h('p', { style: 'margin-top:0' }, o.isNew ? 'Nuovo elemento, non ancora pubblicato.' : 'Pubblicato sul sito.'),
                        o.viewUrl ? h('p', null, h('a', { href: o.viewUrl, target: '_blank', rel: 'noopener' }, 'Vedi sul sito ↗')) : null,
                        h('p', { class: 'muted', style: 'color:#646970;margin-bottom:0' }, 'Dopo il salvataggio il sito si aggiorna in circa un minuto.')),
                    h('div', { class: 'publish-actions' },
                        o.onDelete ? delLink('Sposta nel cestino', function () { o.onDelete(); }) : h('span'),
                        saveBtn)),
                o.side || null));
        form.addEventListener('submit', function (e) {
            e.preventDefault();
            var bad = form.querySelector(':invalid');
            if (bad) { bad.focus(); toast('Compila i campi obbligatori.', true); return; }
            saveBtn.disabled = true; var old = saveBtn.textContent; saveBtn.innerHTML = '<span class="spinner"></span> Salvataggio…';
            Promise.resolve().then(o.onSave).then(function () {
                toast('Salvato. Il sito si aggiornerà in circa un minuto.');
            }).catch(function (err) {
                console.error(err); toast(err.message || String(err), true);
            }).then(function () { saveBtn.disabled = false; saveBtn.textContent = old; });
        });
        return h('div', null, head(o.title, o.backHash ? h('a', { class: 'page-title-action', href: o.backHash }, '← Torna all\'elenco') : null), form);
    }

    // ------------------------------------------------------------------
    // Raccolte di contenuti salvate nei file JSON
    // ------------------------------------------------------------------
    var libri = null;
    function loadLibri() {
        if (libri) return Promise.resolve(libri);
        return getJSON(DATA + 'libri.json').then(function (d) {
            libri = [];
            d.gruppi.forEach(function (g) { g.libri.forEach(function (b) { libri.push(b); }); });
            return libri;
        });
    }
    function bookName(id) { var b = (libri || []).find(function (x) { return x.id === id; }); return b ? b.nome : id; }
    function bookOptions() { return libri.map(function (b) { return { v: b.id, l: b.nome }; }); }

    var COLORS = ['bianco', 'rosso', 'verde', 'viola', 'rosa', 'nero', 'oro'];

    var LESSON_FIELDS = [
        { k: 'sintesi', l: 'Sintesi', t: 'textarea', rows: 2, help: 'Una frase che compare nell\'elenco delle lezioni.' },
        { k: 'obiettivo', l: 'Obiettivo', t: 'textarea', rows: 2 },
        { k: 'parola', l: 'Parola di Dio', t: 'text', ph: 'Es. Genesi 1', help: 'Il brano biblico di riferimento.' },
        { k: 'racconto', l: 'Racconto', t: 'paras', tall: true, help: 'Separa i paragrafi con una riga vuota.' },
        { k: 'attivita', l: 'Attività', t: 'lines', rows: 5, help: 'Una attività per riga.' },
        { k: 'preghiera', l: 'Preghiera', t: 'textarea', rows: 4 },
        { k: 'riti', l: 'Nei diversi riti (facoltativo)', t: 'group', help: 'Paragrafi mostrati in base al rito scelto dal visitatore. Separa i paragrafi con una riga vuota.', fields: [
            { k: 'roman', l: 'Rito romano', t: 'paras', rows: 4 },
            { k: 'ambrosian', l: 'Rito ambrosiano', t: 'paras', rows: 4 }
        ] }
    ];
    var PERCORSO_FIELDS = [
        { t: 'row', fields: [
            { k: 'id', l: 'Codice', t: 'text', required: true, help: 'Breve e unico (es. 1, 2, cresima). Compare negli indirizzi delle lezioni.' },
            { k: 'eta', l: 'Età', t: 'text', ph: 'Es. 7-8 anni' }
        ] },
        { k: 'tema', l: 'Tema', t: 'text' },
        { k: 'descrizione', l: 'Descrizione', t: 'textarea', rows: 4 }
    ];
    var COMMENTO_FIELDS = function () {
        return [
            { t: 'row', fields: [
                { k: '_libro', l: 'Libro', t: 'select', options: bookOptions, required: true },
                { k: '_cap', l: 'Capitolo', t: 'number', min: 1, required: true }
            ] },
            { k: 'sintesi', l: 'Sintesi del capitolo', t: 'textarea', rows: 4 },
            { k: 'commento_bambini', l: 'Commento per i bambini', t: 'paras', tall: true, help: 'Linguaggio semplice, per 6-11 anni. Separa i paragrafi con una riga vuota.' },
            { k: 'domande_bambini', l: 'Domande per i bambini', t: 'lines', rows: 3, help: 'Una domanda per riga.' },
            { k: 'commento', l: 'Commento per i giovani', t: 'paras', tall: true, help: 'Separa i paragrafi con una riga vuota.' },
            { k: 'domande', l: 'Domande per i giovani', t: 'lines', rows: 4, help: 'Una domanda per riga.' },
            { k: 'commento_adulti', l: 'Commento per gli adulti', t: 'paras', tall: true, help: 'Separa i paragrafi con una riga vuota.' },
            { k: 'domande_adulti', l: 'Domande per gli adulti', t: 'lines', rows: 4, help: 'Una domanda per riga.' }
        ];
    };
    var SCHEDA_FIELDS = [
        { t: 'row', fields: [
            { k: '_id', l: 'Codice (indirizzo)', t: 'text', required: true, help: 'Usato in dettaglio-chiesa.html?id=… Solo lettere minuscole, numeri e trattini.' },
            { k: 'sezione', l: 'Sezione', t: 'text', ph: 'Es. Persone · Gerarchia' }
        ] },
        { k: 'descrizione', l: 'Descrizione', t: 'paras', tall: true, help: 'Separa i paragrafi con una riga vuota.' },
        { k: 'curiosita', l: 'Curiosità', t: 'textarea', rows: 3 },
        { k: 'elenco', l: 'Elenco puntato', t: 'lines', rows: 5, help: 'Una voce per riga.' },
        { k: 'correlati', l: 'Schede correlate', t: 'lines', rows: 3, help: 'Codici di altre schede, uno per riga (es. cardinals).' },
        { k: 'fonti', l: 'Fonti', t: 'textarea', rows: 2 }
    ];
    var GLOSSARIO_FIELDS = [
        { k: 'definizione', l: 'Definizione', t: 'textarea', rows: 4, required: true }
    ];
    var LITURGIA_FIELDS = [
        { k: 'colore', l: 'Colore liturgico', t: 'select', options: COLORS, def: 'verde' },
        { k: 'sezioni', l: 'Letture e orazioni', t: 'repeater', singular: 'Sezione',
            help: 'Antifona, colletta, letture, salmo, Vangelo, orazioni: nell\'ordine in cui compaiono.',
            create: function () { return { titolo: '', testo: '' }; },
            itemLabel: function (s, i) { return esc(s.titolo || 'Sezione ' + (i + 1)) + '<small>' + esc(trunc(s.testo, 70)) + '</small>'; },
            fields: [
                { k: 'titolo', l: 'Titolo', t: 'text', keepEmpty: true, ph: 'Es. Prima Lettura' },
                { k: 'testo', l: 'Testo', t: 'textarea', tall: true, keepEmpty: true }
            ] },
        { k: 'santo', l: 'Santo del giorno', t: 'group', fields: [
            { t: 'row', fields: [
                { k: 'nome', l: 'Nome', t: 'text' },
                { k: 'grado', l: 'Grado', t: 'text', ph: 'Es. Memoria, Festa, Solennità' }
            ] },
            { k: 'martirologio', l: 'Dal Martirologio', t: 'textarea', rows: 4 },
            { k: 'altri', l: 'Altri santi del giorno', t: 'lines', rows: 5, help: 'Uno per riga.' }
        ] },
        { k: 'fonte', l: 'Fonte', t: 'text' },
        { k: 'manuale', l: 'Modificato a mano: non sovrascrivere con l\'aggiornamento automatico notturno', t: 'check',
            help: 'Lascialo attivo se hai corretto qualcosa, altrimenti l\'importazione automatica potrebbe annullare la correzione nei giorni vicini.' }
    ];

    // ------------------------------------------------------------------
    // Viste
    // ------------------------------------------------------------------
    var VIEWS = {};

    // ---------- Bacheca ----------
    VIEWS.bacheca = function () {
        return Promise.all([
            getJSON(DATA + 'catechismo.json').catch(function () { return { anni: [] }; }),
            getJSON(DATA + 'commenti/indice.json').catch(function () { return []; }),
            getJSON(DATA + 'chiesa.json').catch(function () { return {}; }),
            getJSON(DATA + 'glossario.json').catch(function () { return { voci: [] }; }),
            getJSON(DATA + 'liturgia/indice.json').catch(function () { return []; }),
            api(repoPath('/commits?per_page=10&sha=' + encodeURIComponent(cfg.branch))).catch(function () { return []; }),
            listDir('').catch(function () { return []; })
        ]).then(function (r) {
            var cat = r[0], lezioni = 0;
            cat.anni.forEach(function (a) { lezioni += (a.lezioni || []).length; });
            var pages = r[6].filter(function (f) { return /\.html$/.test(f.name); }).length;
            var dates = r[4], last = dates[dates.length - 1];
            var today = todayISO();
            var ahead = last ? Math.round((new Date(last) - new Date(today)) / 864e5) : -1;
            var glance = [
                ['#/pagine', pages, 'Pagine'],
                ['#/percorsi', cat.anni.length, 'Percorsi di catechismo'],
                ['#/lezioni', lezioni, 'Lezioni'],
                ['#/commenti', r[1].length, 'Libri con i commenti'],
                ['#/schede', Object.keys(r[2]).length, 'Schede Chiesa'],
                ['#/glossario', (r[3].voci || []).length, 'Voci di glossario'],
                ['#/liturgia', dates.length, 'Giorni di liturgia']
            ];
            var notices = [];
            if (ahead < 7) notices.push(h('div', { class: 'notice notice-warning' }, h('p', null,
                ahead < 0 ? 'Non ci sono ancora giorni di liturgia.' : 'La liturgia del giorno è disponibile solo fino al ' + last + '. Controlla che l\'aggiornamento automatico notturno funzioni (GitHub → Actions).')));
            if (dates.indexOf(today) === -1 && dates.length) notices.push(h('div', { class: 'notice notice-error' }, h('p', null, 'Manca la liturgia di oggi (' + today + ').')));
            return h('div', null, head('Bacheca'), notices,
                h('div', { class: 'dash' },
                    h('div', { class: 'postbox' }, h('h2', null, 'In sintesi'), h('div', { class: 'inside' },
                        h('ul', { class: 'glance' }, glance.map(function (g) {
                            return h('li', null, h('a', { href: g[0] }, h('b', null, String(g[1])), ' ', g[2]));
                        })),
                        last ? h('p', null, 'Liturgia disponibile fino al ', h('b', null, last), '.') : null)),
                    h('div', { class: 'postbox' }, h('h2', null, 'Azioni rapide'), h('div', { class: 'inside' },
                        h('p', null, h('a', { class: 'button', href: '#/lezioni/nuovo' }, '+ Nuova lezione'), ' ',
                            h('a', { class: 'button', href: '#/commenti/nuovo' }, '+ Nuovo commento')),
                        h('p', null, h('a', { class: 'button', href: '#/glossario' }, '+ Voce di glossario'), ' ',
                            h('a', { class: 'button', href: '#/liturgia/modifica?data=' + today }, 'Liturgia di oggi')),
                        h('p', null, h('a', { class: 'button', href: '#/pagine/nuovo' }, '+ Nuova pagina'), ' ',
                            h('a', { class: 'button', href: '#/media' }, 'Carica immagini')))),
                    h('div', { class: 'postbox', style: 'grid-column: 1 / -1' }, h('h2', null, 'Attività recente'), h('div', { class: 'inside' },
                        r[5].length ? h('ul', { class: 'activity' }, r[5].map(function (c) {
                            return h('li', null, h('time', null, fmtDate(c.commit.author.date)), ' ',
                                h('a', { href: c.html_url, target: '_blank', rel: 'noopener' }, c.commit.message.split('\n')[0]),
                                h('span', { style: 'color:#646970' }, ' — ' + (c.commit.author.name || '')));
                        })) : h('p', null, 'Nessuna attività da mostrare.'))))
            );
        });
    };

    // ---------- Pagine ----------
    var DATA_PAGES = {
        'capitolo.html': 'Il contenuto viene dal testo biblico e dai commenti: modificalo da Bibbia.',
        'giorno.html': 'Il contenuto viene dalla Liturgia del giorno.',
        'dettaglio-chiesa.html': 'Il contenuto viene dalle Schede Chiesa.',
        'lezione-catechismo.html': 'Il contenuto viene dalle Lezioni di catechismo.',
        'bibbia.html': 'L\'elenco dei libri viene da assets/data/libri.json.'
    };
    function pageTitle(html) {
        var m = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html || '');
        return m ? m[1].replace(/\s+/g, ' ').trim() : '';
    }
    VIEWS.pagine = function (p) {
        if (p.action === 'modifica') return editPage(p.params.get('file'));
        if (p.action === 'nuovo') return newPage();
        return listDir('').then(function (items) {
            var pages = items.filter(function (f) { return /\.html$/.test(f.name); });
            return Promise.all(pages.map(function (f) {
                return getFile(f.path).then(function (x) { return { f: f, title: pageTitle(x.text) }; }).catch(function () { return { f: f, title: '' }; });
            })).then(function (rows) {
                return h('div', null, head('Pagine', addNew('#/pagine/nuovo'),
                    'Le pagine del sito. Puoi modificarle in modo <b>visuale</b> (come in un editor di testo) o nel <b>codice HTML</b>. Il menu in alto del sito si gestisce in <code>assets/js/main.js</code>.'),
                    listTable({
                        rows: rows, search: function (r) { return r.title + ' ' + r.f.name; },
                        columns: [
                            { l: 'Titolo', v: function (r) {
                                var edit = '#/pagine/modifica?file=' + encodeURIComponent(r.f.path);
                                return titleCell(r.title.replace(/\s*[–|-]\s*Pane e Parola\s*$/, '') || r.f.name, edit, [
                                    h('a', { href: edit }, 'Modifica'),
                                    h('a', { href: SITE + r.f.path, target: '_blank', rel: 'noopener' }, 'Visualizza'),
                                    r.f.name === 'index.html' ? null : delLink('Cestina', function () {
                                        if (!confirm('Eliminare definitivamente la pagina ' + r.f.name + '?\nI link che puntano a questa pagina smetteranno di funzionare.')) return;
                                        getFile(r.f.path, true).then(function (x) { return deleteFile(r.f.path, x.sha, commitMsg('Elimina pagina ' + r.f.name)); })
                                            .then(function () { toast('Pagina eliminata.'); router(); }).catch(function (e) { toast(e.message, true); });
                                    })
                                ].filter(Boolean));
                            } },
                            { l: 'File', w: '200px', v: function (r) { return r.f.name; } },
                            { l: 'Contenuto', w: '35%', v: function (r) { return h('span', { class: 'muted' }, DATA_PAGES[r.f.name] || 'Testo scritto nella pagina'); } }
                        ]
                    }));
            });
        });
    };
    function pageEditor(html, onChange) {
        // Restituisce { el, getHTML() }
        var mode = 'visual', visualDirty = false;
        var frame = h('iframe', { class: 'visual-frame', sandbox: 'allow-same-origin', title: 'Anteprima modificabile' });
        var code = h('textarea', { class: 'code', spellcheck: 'false' });
        code.value = html;
        code.addEventListener('input', onChange);
        code.addEventListener('keydown', function (e) {
            if (e.key === 'Tab') { e.preventDefault(); var s = code.selectionStart; code.setRangeText('    ', s, code.selectionEnd, 'end'); onChange(); }
        });
        function frameDoc() { return frame.contentDocument; }
        function loadVisual(src) {
            var base = '<base href="' + esc(SITE) + '" data-admin><style data-admin>main,[data-admin-edit]{outline:2px dashed #72aee6;outline-offset:4px;min-height:60px}</style>';
            var withBase = /<head[^>]*>/i.test(src) ? src.replace(/<head[^>]*>/i, function (m) { return m + base; }) : base + src;
            visualDirty = false;
            frame.srcdoc = withBase;
        }
        frame.addEventListener('load', function () {
            var d = frameDoc(); if (!d || !d.body) return;
            var target = d.querySelector('main') || d.body;
            if (target !== d.querySelector('main')) target.setAttribute('data-admin-edit', '');
            target.contentEditable = 'true';
            d.addEventListener('input', function () { visualDirty = true; onChange(); });
            d.addEventListener('click', function (e) { var a = e.target.closest('a'); if (a) e.preventDefault(); });
        });
        function clean(node) {
            node.querySelectorAll('[contenteditable]').forEach(function (n) { n.removeAttribute('contenteditable'); });
            [node].concat(Array.prototype.slice.call(node.querySelectorAll('[style=""]'))).forEach(function (n) { if (n.getAttribute('style') === '') n.removeAttribute('style'); });
            node.removeAttribute('contenteditable');
            return node;
        }
        function serialize() {
            var d = frameDoc();
            // Se possibile sostituisce solo <main>…</main> nel sorgente originale, lasciando il resto identico
            var main = d.querySelector('main');
            var re = /<main[\s\S]*<\/main>/i;
            if (main && re.test(code.value) && (code.value.match(/<main[\s>]/gi) || []).length === 1) {
                var html = clean(main.cloneNode(true)).outerHTML;
                return code.value.replace(re, function () { return html; });
            }
            var root = clean(d.documentElement.cloneNode(true));
            root.querySelectorAll('[data-admin]').forEach(function (n) { n.remove(); });
            root.querySelectorAll('[contenteditable]').forEach(function (n) { n.removeAttribute('contenteditable'); });
            root.querySelectorAll('[data-admin-edit]').forEach(function (n) { n.removeAttribute('data-admin-edit'); });
            var doctype = /^\s*<!doctype[^>]*>/i.exec(code.value);
            return (doctype ? doctype[0].trim() : '<!DOCTYPE html>') + '\n' + root.outerHTML + '\n';
        }
        function cmd(c, v) {
            return function () { var d = frameDoc(); d.execCommand(c, false, v); visualDirty = true; onChange(); frame.contentWindow.focus(); };
        }
        var toolbar = h('div', { class: 'toolbar' },
            h('button', { type: 'button', title: 'Grassetto', onclick: cmd('bold') }, h('b', null, 'G')),
            h('button', { type: 'button', title: 'Corsivo', onclick: cmd('italic') }, h('i', null, 'C')),
            h('button', { type: 'button', title: 'Titolo', onclick: cmd('formatBlock', 'h2') }, 'H2'),
            h('button', { type: 'button', title: 'Sottotitolo', onclick: cmd('formatBlock', 'h3') }, 'H3'),
            h('button', { type: 'button', title: 'Paragrafo', onclick: cmd('formatBlock', 'p') }, '¶'),
            h('button', { type: 'button', title: 'Elenco puntato', onclick: cmd('insertUnorderedList') }, '• —'),
            h('button', { type: 'button', title: 'Elenco numerato', onclick: cmd('insertOrderedList') }, '1. —'),
            h('button', { type: 'button', title: 'Inserisci link', onclick: function () {
                var url = prompt('Indirizzo del link (es. catechismo.html o https://…)'); if (url) cmd('createLink', url)();
            } }, '🔗'),
            h('button', { type: 'button', title: 'Togli link', onclick: cmd('unlink') }, '⛓̸'),
            h('button', { type: 'button', title: 'Inserisci immagine', onclick: function () {
                var url = prompt('Percorso dell\'immagine (es. assets/img/uploads/foto.jpg — vedi Media)'); if (url) cmd('insertImage', url)();
            } }, '🖼'),
            h('button', { type: 'button', title: 'Annulla', onclick: cmd('undo') }, '↶'),
            h('button', { type: 'button', title: 'Ripeti', onclick: cmd('redo') }, '↷'));
        var visualPane = h('div', null, toolbar, frame);
        var codePane = h('div', { hidden: true }, code);
        var tVis = h('button', { type: 'button', class: 'active' }, 'Visuale');
        var tCode = h('button', { type: 'button' }, 'Codice HTML');
        tVis.onclick = function () {
            if (mode === 'visual') return;
            mode = 'visual'; tVis.className = 'active'; tCode.className = '';
            loadVisual(code.value); visualPane.hidden = false; codePane.hidden = true;
        };
        tCode.onclick = function () {
            if (mode === 'code') return;
            if (visualDirty) code.value = serialize();
            mode = 'code'; tCode.className = 'active'; tVis.className = '';
            visualPane.hidden = true; codePane.hidden = false;
        };
        loadVisual(html);
        return {
            el: h('div', null, h('div', { class: 'tabs' }, tVis, tCode), h('div', { class: 'editor-box' }, visualPane, codePane),
                h('p', { class: 'description' }, 'In modalità visuale si modifica il contenuto principale della pagina (riquadro tratteggiato). Menu, intestazione e piè di pagina sono comuni a tutto il sito e qui non compaiono.')),
            getHTML: function () { return mode === 'visual' && visualDirty ? serialize() : code.value; },
            reset: function (newHtml) { code.value = newHtml; if (mode === 'visual') loadVisual(newHtml); }
        };
    }
    function setTitle(html, title) {
        var t = esc(title) + ' – Pane e Parola';
        return /<title[^>]*>[\s\S]*?<\/title>/i.test(html) ? html.replace(/(<title[^>]*>)[\s\S]*?(<\/title>)/i, '$1' + t.replace(/\$/g, '$$$$') + '$2') : html;
    }
    function editPage(path) {
        return getFile(path, true).then(function (f) {
            var titleIn = h('input', { class: 'title-input', type: 'text', placeholder: 'Titolo della pagina' });
            titleIn.value = pageTitle(f.text).replace(/\s*[–|-]\s*Pane e Parola\s*$/, '');
            titleIn.addEventListener('input', onEdit);
            var ed = pageEditor(f.text, onEdit);
            var name = path.split('/').pop();
            return editScreen({
                title: 'Modifica pagina', backHash: '#/pagine', viewUrl: SITE + path,
                main: [titleIn, DATA_PAGES[name] ? h('div', { class: 'notice notice-warning' }, h('p', null, DATA_PAGES[name] + ' Qui modifichi solo la struttura della pagina.')) : null, ed.el],
                side: h('div', { class: 'postbox' }, h('h2', null, 'Attributi'), h('div', { class: 'inside' },
                    h('p', null, 'File: ', h('code', null, path)))),
                onSave: function () {
                    var html = ed.getHTML();
                    var title = titleIn.value.trim();
                    if (title && title !== pageTitle(html).replace(/\s*[–|-]\s*Pane e Parola\s*$/, '')) html = setTitle(html, title);
                    return getFile(path, true).then(function (cur) {
                        if (cur.sha !== f.sha && !confirm('La pagina è stata modificata da qualcun altro dopo che l\'hai aperta. Sovrascrivere comunque?')) throw new Error('Salvataggio annullato.');
                        return putFile(path, html, cur.sha, commitMsg('Aggiorna pagina ' + name));
                    }).then(function () { f = cache[path]; setDirty(false); ed.reset(html); });
                }
            });
        });
    }
    function newPage() {
        var titleIn = h('input', { class: 'title-input', type: 'text', placeholder: 'Titolo della pagina', required: true });
        var fileIn = h('input', { type: 'text', placeholder: 'es. orari-messe', required: true, pattern: '[a-z0-9\\-]+' });
        var auto = true;
        titleIn.addEventListener('input', function () { onEdit(); if (auto) fileIn.value = slug(titleIn.value); });
        fileIn.addEventListener('input', function () { auto = false; onEdit(); });
        return getFile('index.html').then(function (tpl) {
            var html = tpl.text.replace(/<main[\s\S]*<\/main>/i,
                '<main>\n        <section class="section">\n            <div class="container">\n                <h1>Titolo</h1>\n                <p>Scrivi qui il contenuto della pagina.</p>\n            </div>\n        </section>\n    </main>')
                .replace(/<script src="assets\/js\/(?!main|bible-menu|lang|theme)[^"]*"><\/script>\s*/g, '')
                .replace(/<meta name="description"[^>]*>/i, '<meta name="description" content="">')
                .replace(/<meta property="og:[^>]*>\s*/gi, '');
            var ed = pageEditor(html, onEdit);
            return editScreen({
                title: 'Aggiungi nuova pagina', isNew: true, backHash: '#/pagine',
                main: [titleIn, ed.el],
                side: h('div', { class: 'postbox' }, h('h2', null, 'Indirizzo'), h('div', { class: 'inside' },
                    h('div', { class: 'field' }, h('label', null, 'Nome del file'), fileIn, h('div', { class: 'help' }, 'Diventa centro-chiesa.it/', h('b', null, 'nome'), '.html')),
                    h('p', { class: 'help', style: 'color:#646970' }, 'Per far comparire la pagina nel menu del sito aggiungi un link da un\'altra pagina o chiedi di inserirla nel menu.'))),
                onSave: function () {
                    var name = slug(fileIn.value) + '.html';
                    if (name === '.html') throw new Error('Indica il nome del file.');
                    var out = setTitle(ed.getHTML(), titleIn.value.trim());
                    return getFile(name, true).then(function () { throw new Error('Esiste già una pagina ' + name + '.'); }, function (e) {
                        if (e.status !== 404) throw e;
                        return putFile(name, out, null, commitMsg('Nuova pagina ' + name));
                    }).then(function () { go('#/pagine/modifica?file=' + encodeURIComponent(name), true); });
                }
            });
        });
    }

    // ---------- Percorsi di catechismo ----------
    var CAT = DATA + 'catechismo.json';
    VIEWS.percorsi = function (p) {
        if (p.action === 'modifica' || p.action === 'nuovo') return editPercorso(p.params.get('id'));
        return getJSON(CAT, true).then(function (d) {
            var rows = d.anni.map(function (a, i) { return { a: a, i: i }; });
            return h('div', null, head('Percorsi di catechismo', addNew('#/percorsi/nuovo'), 'I percorsi (anni) di catechismo, ciascuno con le sue lezioni. L\'ordine qui è l\'ordine sul sito.'),
                listTable({
                    rows: rows, search: function (r) { return r.a.nome + ' ' + r.a.tema; },
                    columns: [
                        { l: 'Percorso', v: function (r) {
                            var edit = '#/percorsi/modifica?id=' + encodeURIComponent(r.a.id);
                            return titleCell(r.a.nome, edit, [
                                h('a', { href: edit }, 'Modifica'),
                                h('a', { href: '#/lezioni?percorso=' + encodeURIComponent(r.a.id) }, 'Lezioni'),
                                h('button', { type: 'button', class: 'button-link', disabled: r.i === 0, onclick: function () { movePercorso(r.a.id, -1); } }, 'Sposta su'),
                                h('button', { type: 'button', class: 'button-link', disabled: r.i === rows.length - 1, onclick: function () { movePercorso(r.a.id, 1); } }, 'Sposta giù'),
                                delLink('Cestina', function () { deletePercorso(r.a); })
                            ], r.a.tema);
                        } },
                        { l: 'Età', w: '120px', v: function (r) { return r.a.eta || ''; } },
                        { l: 'Lezioni', w: '90px', v: function (r) { return h('a', { href: '#/lezioni?percorso=' + encodeURIComponent(r.a.id) }, String((r.a.lezioni || []).length)); } }
                    ]
                }));
        });
    };
    function movePercorso(id, dir) {
        commitJSON(CAT, function (d) {
            var i = d.anni.findIndex(function (a) { return a.id === id; }), j = i + dir;
            if (i < 0 || j < 0 || j >= d.anni.length) return;
            var t = d.anni[i]; d.anni[i] = d.anni[j]; d.anni[j] = t;
        }, commitMsg('Riordina percorsi di catechismo')).then(function () { toast('Ordine salvato.'); router(); }).catch(function (e) { toast(e.message, true); });
    }
    function deletePercorso(a) {
        var n = (a.lezioni || []).length;
        if (!confirm('Eliminare il percorso "' + a.nome + '"' + (n ? ' e le sue ' + n + ' lezioni' : '') + '?')) return;
        commitJSON(CAT, function (d) { d.anni = d.anni.filter(function (x) { return x.id !== a.id; }); }, commitMsg('Elimina percorso ' + a.nome))
            .then(function () { toast('Percorso eliminato.'); go('#/percorsi', true); }).catch(function (e) { toast(e.message, true); });
    }
    function editPercorso(id) {
        return getJSON(CAT, true).then(function (d) {
            var orig = id != null ? d.anni.find(function (a) { return a.id === id; }) : null;
            if (id != null && !orig) throw new Error('Percorso non trovato.');
            var obj = orig ? clone(orig) : { id: String(d.anni.length + 1), nome: '', lezioni: [] };
            delete obj.lezioni;
            var titleIn = h('input', { class: 'title-input', type: 'text', placeholder: 'Nome del percorso (es. Primo anno)', required: true });
            titleIn.value = obj.nome || '';
            titleIn.addEventListener('input', function () { obj.nome = titleIn.value; onEdit(); });
            return editScreen({
                title: orig ? 'Modifica percorso' : 'Nuovo percorso', isNew: !orig, backHash: '#/percorsi', viewUrl: SITE + 'catechismo.html',
                main: [titleIn, h('div', { class: 'postbox' }, h('div', { class: 'inside' }, buildForm(PERCORSO_FIELDS, obj)))],
                side: orig ? h('div', { class: 'postbox' }, h('h2', null, 'Lezioni'), h('div', { class: 'inside' },
                    h('p', null, (orig.lezioni || []).length + ' lezioni in questo percorso.'),
                    h('p', null, h('a', { class: 'button', href: '#/lezioni?percorso=' + encodeURIComponent(orig.id) }, 'Gestisci lezioni'), ' ',
                        h('a', { class: 'button', href: '#/lezioni/nuovo?percorso=' + encodeURIComponent(orig.id) }, '+ Aggiungi')))) : null,
                onDelete: orig ? function () { deletePercorso(orig); } : null,
                onSave: function () {
                    var out = prune(PERCORSO_FIELDS, clone(obj));
                    out.id = String(out.id).trim(); out.nome = (out.nome || '').trim();
                    return commitJSON(CAT, function (data) {
                        if (data.anni.some(function (a) { return a.id === out.id && a.id !== id; })) throw new Error('Esiste già un percorso con codice "' + out.id + '".');
                        if (orig) {
                            var cur = data.anni.find(function (a) { return a.id === id; });
                            if (!cur) throw new Error('Il percorso è stato eliminato nel frattempo.');
                            PERCORSO_KEYS.forEach(function (k) { delete cur[k]; });
                            Object.assign(cur, out);
                        } else {
                            out.lezioni = []; data.anni.push(out);
                        }
                    }, commitMsg((orig ? 'Aggiorna' : 'Nuovo') + ' percorso ' + out.nome)).then(function () {
                        go('#/percorsi/modifica?id=' + encodeURIComponent(out.id), true);
                    });
                }
            });
        });
    }
    var PERCORSO_KEYS = ['id', 'nome', 'eta', 'tema', 'descrizione'];

    // ---------- Lezioni di catechismo ----------
    VIEWS.lezioni = function (p) {
        if (p.action === 'modifica' || p.action === 'nuovo') return editLezione(p.params.get('id'), p.params.get('percorso'));
        var filtro = p.params.get('percorso') || '';
        return getJSON(CAT, true).then(function (d) {
            var rows = [];
            d.anni.forEach(function (a) {
                (a.lezioni || []).forEach(function (l, i) { rows.push({ a: a, l: l, i: i, n: a.lezioni.length }); });
            });
            var sel = h('select', { class: 'filter', 'aria-label': 'Filtra per percorso', onchange: function () {
                go('#/lezioni' + (sel.value ? '?percorso=' + encodeURIComponent(sel.value) : ''));
            } }, h('option', { value: '' }, 'Tutti i percorsi'), d.anni.map(function (a) { return h('option', { value: a.id }, a.nome); }));
            sel.value = filtro;
            if (filtro) rows = rows.filter(function (r) { return r.a.id === filtro; });
            return h('div', null, head('Lezioni di catechismo', addNew('#/lezioni/nuovo' + (filtro ? '?percorso=' + encodeURIComponent(filtro) : ''))),
                listTable({
                    rows: rows, filters: sel, search: function (r) { return r.l.titolo + ' ' + r.l.sintesi + ' ' + r.l.parola; },
                    columns: [
                        { l: 'Titolo', v: function (r) {
                            var edit = '#/lezioni/modifica?id=' + encodeURIComponent(r.l.id);
                            return titleCell(r.l.titolo, edit, [
                                h('a', { href: edit }, 'Modifica'),
                                h('a', { href: SITE + 'lezione-catechismo.html?lezione=' + encodeURIComponent(r.l.id), target: '_blank', rel: 'noopener' }, 'Visualizza'),
                                h('button', { type: 'button', class: 'button-link', disabled: r.i === 0, onclick: function () { moveLezione(r.l.id, -1); } }, 'Su'),
                                h('button', { type: 'button', class: 'button-link', disabled: r.i === r.n - 1, onclick: function () { moveLezione(r.l.id, 1); } }, 'Giù'),
                                delLink('Cestina', function () { deleteLezione(r.l); })
                            ], r.l.sintesi);
                        } },
                        { l: 'Percorso', w: '160px', v: function (r) { return h('a', { href: '#/percorsi/modifica?id=' + encodeURIComponent(r.a.id) }, r.a.nome); } },
                        { l: 'Parola di Dio', w: '150px', v: function (r) { return r.l.parola || ''; } },
                        { l: 'Codice', w: '80px', v: function (r) { return h('code', null, r.l.id); } }
                    ]
                }));
        });
    };
    function findLezione(d, id) {
        for (var i = 0; i < d.anni.length; i++) {
            var ls = d.anni[i].lezioni || [];
            for (var j = 0; j < ls.length; j++) if (ls[j].id === id) return { a: d.anni[i], i: j, l: ls[j] };
        }
        return null;
    }
    function moveLezione(id, dir) {
        commitJSON(CAT, function (d) {
            var f = findLezione(d, id); if (!f) return;
            var ls = f.a.lezioni, j = f.i + dir; if (j < 0 || j >= ls.length) return;
            var t = ls[f.i]; ls[f.i] = ls[j]; ls[j] = t;
        }, commitMsg('Riordina lezioni di catechismo')).then(function () { toast('Ordine salvato.'); router(); }).catch(function (e) { toast(e.message, true); });
    }
    function deleteLezione(l) {
        if (!confirm('Eliminare la lezione "' + l.titolo + '"?')) return;
        commitJSON(CAT, function (d) { var f = findLezione(d, l.id); if (f) f.a.lezioni.splice(f.i, 1); }, commitMsg('Elimina lezione ' + l.titolo))
            .then(function () { toast('Lezione eliminata.'); go('#/lezioni', true); }).catch(function (e) { toast(e.message, true); });
    }
    function editLezione(id, percorso) {
        return getJSON(CAT, true).then(function (d) {
            if (!d.anni.length) throw new Error('Crea prima un percorso di catechismo.');
            var found = id ? findLezione(d, id) : null;
            if (id && !found) throw new Error('Lezione non trovata.');
            var anno = found ? found.a : (d.anni.find(function (a) { return a.id === percorso; }) || d.anni[0]);
            var obj = found ? clone(found.l) : { titolo: '' };
            obj._percorso = anno.id;
            function nextId(aid) {
                var a = d.anni.find(function (x) { return x.id === aid; });
                var n = (a.lezioni || []).length + 1;
                while (findLezione(d, aid + '-' + n)) n++;
                return aid + '-' + n;
            }
            if (!found) obj.id = nextId(anno.id);
            var fields = [
                { t: 'row', fields: [
                    { k: '_percorso', l: 'Percorso', t: 'select', options: d.anni.map(function (a) { return { v: a.id, l: a.nome }; }),
                        onchange: function (v) { if (!found) { obj.id = nextId(v); idIn.value = obj.id; } } },
                    { k: 'id', l: 'Codice', t: 'text', required: true, help: 'Compare nell\'indirizzo: lezione-catechismo.html?lezione=…' }
                ] }
            ].concat(LESSON_FIELDS);
            var titleIn = h('input', { class: 'title-input', type: 'text', placeholder: 'Titolo della lezione', required: true });
            titleIn.value = obj.titolo || '';
            titleIn.addEventListener('input', function () { obj.titolo = titleIn.value; onEdit(); });
            var form = buildForm(fields, obj);
            var idIn = form.querySelectorAll('input[type=text]')[0];
            return editScreen({
                title: found ? 'Modifica lezione' : 'Nuova lezione', isNew: !found, backHash: '#/lezioni',
                viewUrl: found ? SITE + 'lezione-catechismo.html?lezione=' + encodeURIComponent(found.l.id) : null,
                main: [titleIn, h('div', { class: 'postbox' }, h('div', { class: 'inside' }, form))],
                onDelete: found ? function () { deleteLezione(found.l); } : null,
                onSave: function () {
                    var out = prune(LESSON_FIELDS, clone(obj));
                    var target = out._percorso; delete out._percorso;
                    out.id = String(out.id).trim(); out.titolo = (out.titolo || '').trim();
                    return commitJSON(CAT, function (data) {
                        var dup = findLezione(data, out.id);
                        if (dup && (!found || out.id !== found.l.id)) throw new Error('Esiste già una lezione con codice "' + out.id + '".');
                        var dest = data.anni.find(function (a) { return a.id === target; });
                        if (!dest) throw new Error('Percorso non trovato.');
                        dest.lezioni = dest.lezioni || [];
                        var cur = found ? findLezione(data, found.l.id) : null;
                        if (cur && cur.a === dest) {
                            LESSON_FIELDS.concat([{ k: 'id' }, { k: 'titolo' }]).forEach(function (f) { delete cur.l[f.k]; });
                            Object.assign(cur.l, out);
                        } else {
                            var keep = cur ? cur.l : {};
                            if (cur) cur.a.lezioni.splice(cur.i, 1);
                            LESSON_FIELDS.forEach(function (f) { delete keep[f.k]; });
                            dest.lezioni.push(Object.assign({ id: out.id, titolo: out.titolo }, keep, out));
                        }
                    }, commitMsg((found ? 'Aggiorna' : 'Nuova') + ' lezione ' + out.titolo)).then(function () {
                        go('#/lezioni/modifica?id=' + encodeURIComponent(out.id), true);
                    });
                }
            });
        });
    }

    // ---------- Commenti ai capitoli ----------
    // Un file per libro: assets/data/commenti/<libro>.json, con il numero del capitolo come chiave
    var COMM_DIR = DATA + 'commenti/';
    function commFile(libro) { return COMM_DIR + libro + '.json'; }
    function loadComm(libro) {
        return getJSON(commFile(libro), true).catch(function (e) { if (e.status === 404) return {}; throw e; });
    }
    function splitKey(k) { var m = /^(.*)-(\d+)$/.exec(k); return m ? { libro: m[1], cap: Number(m[2]) } : { libro: k, cap: '' }; }
    VIEWS.commenti = function (p) {
        if (p.action === 'modifica' || p.action === 'nuovo') return editCommento(p.params.get('id'), p.params.get('libro'));
        var libro;
        return loadLibri().then(function () {
            libro = (libri.find(function (b) { return b.id === p.params.get('libro'); }) || libri[0]).id;
            return loadComm(libro);
        }).then(function (d) {
            var bookSel = h('select', { class: 'filter', 'aria-label': 'Libro' }, libri.map(function (b) { return h('option', { value: b.id }, b.nome); }));
            bookSel.value = libro;
            bookSel.addEventListener('change', function () { go('#/commenti?libro=' + bookSel.value); });
            var rows = Object.keys(d).map(function (cap) { return { k: libro + '-' + cap, c: d[cap], libro: libro, cap: Number(cap) }; })
                .sort(function (a, b) { return a.cap - b.cap; });
            return h('div', null, head('Commenti ai capitoli', addNew('#/commenti/nuovo?libro=' + libro), 'Sintesi, commenti (bambini, giovani, adulti) e domande mostrati sotto il testo di un capitolo della Bibbia. Scegli il libro.'),
                listTable({
                    rows: rows, filters: bookSel, empty: 'Nessun commento per questo libro.', search: function (r) { return bookName(r.libro) + ' ' + r.cap + ' ' + r.c.tema + ' ' + r.c.sintesi; },
                    columns: [
                        { l: 'Tema', v: function (r) {
                            var edit = '#/commenti/modifica?id=' + encodeURIComponent(r.k);
                            return titleCell(r.c.tema, edit, [
                                h('a', { href: edit }, 'Modifica'),
                                h('a', { href: SITE + 'capitolo.html?libro=' + r.libro + '&cap=' + r.cap, target: '_blank', rel: 'noopener' }, 'Visualizza'),
                                delLink('Cestina', function () { deleteCommento(r.k); })
                            ], trunc(r.c.sintesi, 140));
                        } },
                        { l: 'Capitolo', w: '200px', v: function (r) { return bookName(r.libro) + ' ' + r.cap; } },
                        { l: 'Versioni', w: '170px', v: function (r) {
                            return [['commento_bambini', 'Bambini'], ['commento', 'Giovani'], ['commento_adulti', 'Adulti']]
                                .filter(function (x) { return r.c[x[0]] && r.c[x[0]].length; }).map(function (x) { return x[1]; }).join(', ') || '—';
                        } }
                    ]
                }));
        });
    };
    function deleteCommento(k) {
        if (!confirm('Eliminare il commento a ' + k + '?')) return;
        var s = splitKey(k);
        commitJSON(commFile(s.libro), function (d) { delete d[s.cap]; }, commitMsg('Elimina commento ' + k))
            .then(function () { toast('Commento eliminato.'); go('#/commenti?libro=' + s.libro, true); }).catch(function (e) { toast(e.message, true); });
    }
    function editCommento(id, libro) {
        return Promise.all([id ? loadComm(splitKey(id).libro) : {}, loadLibri()]).then(function (r) {
            var d = r[0];
            var s = id ? splitKey(id) : { libro: libro || libri[0].id, cap: 1 };
            if (id && !d[s.cap]) throw new Error('Commento non trovato.');
            var obj = id ? clone(d[s.cap]) : {};
            obj._libro = s.libro; obj._cap = s.cap;
            var fields = COMMENTO_FIELDS();
            var titleIn = h('input', { class: 'title-input', type: 'text', placeholder: 'Tema del capitolo (es. La creazione)', required: true });
            titleIn.value = obj.tema || '';
            titleIn.addEventListener('input', function () { obj.tema = titleIn.value; onEdit(); });
            return editScreen({
                title: id ? 'Modifica commento' : 'Nuovo commento', isNew: !id, backHash: '#/commenti?libro=' + s.libro,
                viewUrl: id ? SITE + 'capitolo.html?libro=' + s.libro + '&cap=' + s.cap : null,
                main: [titleIn, h('div', { class: 'postbox' }, h('div', { class: 'inside' }, buildForm(fields, obj)))],
                onDelete: id ? function () { deleteCommento(id); } : null,
                onSave: function () {
                    var book = libri.find(function (b) { return b.id === obj._libro; });
                    var cap = Number(obj._cap);
                    if (!book || !cap || cap < 1 || cap > book.capitoli) throw new Error('Capitolo non valido: ' + (book ? book.nome + ' ha ' + book.capitoli + ' capitoli.' : 'scegli il libro.'));
                    var key = book.id + '-' + cap;
                    var out = prune(fields, clone(obj)); delete out._libro; delete out._cap;
                    out.tema = (out.tema || '').trim();
                    var old = id && d[s.cap] ? clone(d[s.cap]) : {};
                    fields.forEach(function (f) { if (f.k) delete old[f.k]; });
                    delete old.tema;
                    return commitJSON(commFile(book.id), function (data) {
                        if (key !== id && data[cap]) throw new Error('Esiste già un commento per ' + book.nome + ' ' + cap + '.');
                        if (id && key !== id && book.id === s.libro) delete data[s.cap];
                        data[cap] = Object.assign(old, out);
                    }, commitMsg((id ? 'Aggiorna' : 'Nuovo') + ' commento ' + book.nome + ' ' + cap), {}).then(function () {
                        // spostato in un altro libro: si toglie dal file di partenza
                        if (id && book.id !== s.libro) return commitJSON(commFile(s.libro), function (data) { delete data[s.cap]; }, commitMsg('Sposta commento ' + id));
                    }).then(function () {
                        go('#/commenti/modifica?id=' + encodeURIComponent(key), true);
                    });
                }
            });
        });
    }

    // ---------- Testo biblico ----------
    VIEWS.bibbia = function (p) {
        return loadLibri().then(function () {
            var libro = p.params.get('libro'), cap = Number(p.params.get('cap')) || 0;
            var book = libri.find(function (b) { return b.id === libro; });
            if (book && cap) return editCapitolo(book, cap);
            var bookSel = h('select', { class: 'filter' }, libri.map(function (b) { return h('option', { value: b.id }, b.nome); }));
            var capSel = h('select', { class: 'filter' });
            function fillCaps() {
                var b = libri.find(function (x) { return x.id === bookSel.value; });
                capSel.innerHTML = '';
                for (var i = 1; i <= b.capitoli; i++) capSel.appendChild(h('option', { value: i }, 'Capitolo ' + i));
            }
            bookSel.addEventListener('change', fillCaps);
            if (book) bookSel.value = book.id;
            fillCaps();
            return h('div', null, head('Testo biblico', null, 'Correggi il testo CEI 2008 di un capitolo (versetti e titoletti). Per i commenti usa <a href="#/commenti">Commenti ai capitoli</a>.'),
                h('div', { class: 'postbox', style: 'max-width:640px' }, h('div', { class: 'inside' },
                    h('div', { class: 'tablenav' }, bookSel, capSel,
                        h('button', { type: 'button', class: 'button button-primary', onclick: function () {
                            go('#/bibbia?libro=' + bookSel.value + '&cap=' + capSel.value);
                        } }, 'Apri capitolo')))));
        });
    };
    function editCapitolo(book, cap) {
        var path = DATA + 'bibbia/' + book.id + '-' + cap + '.json';
        return getFile(path, true).then(function (f) {
            var obj = JSON.parse(f.text);
            var fields = [{ k: 'versetti', t: 'repeater', singular: 'Versetto', open: true,
                create: function (arr) { var last = arr[arr.length - 1]; return { n: String(last ? (parseInt(last.n, 10) || 0) + 1 : 1), t: '' }; },
                itemLabel: function (v) { return 'v. ' + esc(v.n) + (v.titolo ? '<small>' + esc(v.titolo) + '</small>' : '') + (v.omesso ? '<small>(omesso)</small>' : ''); },
                fields: [
                    { t: 'row', fields: [
                        { k: 'n', l: 'Numero', t: 'text', keepEmpty: true },
                        { k: 'titolo', l: 'Titoletto prima del versetto', t: 'text' }
                    ] },
                    { k: 't', l: 'Testo', t: 'textarea', rows: 2, keepEmpty: true },
                    { k: 'omesso', l: 'Versetto omesso (assente nei manoscritti più antichi)', t: 'check' }
                ] }];
            return editScreen({
                title: book.nome + ' ' + cap, backHash: '#/bibbia?libro=' + book.id,
                viewUrl: SITE + 'capitolo.html?libro=' + book.id + '&cap=' + cap,
                main: h('div', { class: 'postbox' }, h('div', { class: 'inside' }, buildForm(fields, obj))),
                side: h('div', { class: 'postbox' }, h('h2', null, 'Naviga'), h('div', { class: 'inside' },
                    cap > 1 ? h('a', { class: 'button', href: '#/bibbia?libro=' + book.id + '&cap=' + (cap - 1) }, '← Cap. ' + (cap - 1)) : null, ' ',
                    cap < book.capitoli ? h('a', { class: 'button', href: '#/bibbia?libro=' + book.id + '&cap=' + (cap + 1) }, 'Cap. ' + (cap + 1) + ' →') : null)),
                onSave: function () {
                    var out = prune(fields, clone(obj));
                    out.versetti = out.versetti || [];
                    return getFile(path, true).then(function (cur) {
                        var data = JSON.parse(cur.text);
                        Object.assign(data, out);
                        return putFile(path, stringifyLike(data, cur.text), cur.sha, commitMsg('Corregge il testo di ' + book.nome + ' ' + cap));
                    }).then(function () { setDirty(false); });
                }
            });
        });
    }

    // ---------- Liturgia del giorno ----------
    var RITI_LIT = { '': 'Rito romano', ambrosiano: 'Rito ambrosiano' };
    function litDir(rito) { return DATA + 'liturgia/' + (rito ? rito + '/' : ''); }
    VIEWS.liturgia = function (p) {
        var rito = p.params.get('rito') || '';
        if (!(rito in RITI_LIT)) rito = '';
        if (p.action === 'modifica' || p.action === 'nuovo') return editLiturgia(p.params.get('data'), rito, p.action === 'nuovo');
        return Promise.all([
            getJSON(litDir(rito) + 'indice.json', true).catch(function () { return []; }),
            listDir(DATA + 'liturgia').catch(function () { return []; })
        ]).then(function (r) {
            var dates = r[0].slice().sort();
            var dirs = r[1].filter(function (x) { return x.type === 'dir' && x.name in RITI_LIT; }).map(function (x) { return x.name; });
            var sel = h('select', { class: 'filter', 'aria-label': 'Rito', onchange: function () { go('#/liturgia' + (sel.value ? '?rito=' + sel.value : '')); } },
                [''].concat(dirs).map(function (k) { return h('option', { value: k }, RITI_LIT[k]); }));
            sel.value = rito;
            var today = todayISO();
            var ritoQ = rito ? '&rito=' + rito : '';
            // carica i dettagli dei giorni da oggi in poi (più gli ultimi 7)
            var from = new Date(today); from.setDate(from.getDate() - 7);
            var fromISO = from.toISOString().slice(0, 10);
            var shown = dates.filter(function (x) { return x >= fromISO; });
            return Promise.all(shown.map(function (x) {
                return getJSON(litDir(rito) + x + '.json').then(function (j) { return { d: x, j: j }; }).catch(function () { return { d: x, j: {} }; });
            })).then(function (rows) {
                var notice = rows.length ? null : h('div', { class: 'notice notice-warning' }, h('p', null, 'Nessun giorno disponibile per questo rito.'));
                return h('div', null, head('Liturgia del giorno', addNew('#/liturgia/nuovo?data=' + today + ritoQ, 'Aggiungi giorno'),
                    'Letture, orazioni e santo di ogni giorno. Si aggiornano da soli ogni notte da chiesacattolica.it: qui puoi correggerli. Sono mostrati gli ultimi 7 giorni e quelli futuri (' + dates.length + ' in tutto).'),
                    notice,
                    listTable({
                        rows: rows, filters: sel,
                        search: function (r) { return r.d + ' ' + (r.j.titolo || '') + ' ' + ((r.j.santo || {}).nome || ''); },
                        columns: [
                            { l: 'Data', w: '150px', v: function (r) {
                                var dt = new Date(r.d + 'T12:00:00');
                                return h('div', null, h('b', null, dt.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' })),
                                    r.d === today ? h('span', { style: 'color:#00a32a' }, ' · oggi') : null);
                            } },
                            { l: 'Celebrazione', v: function (r) {
                                var edit = '#/liturgia/modifica?data=' + r.d + ritoQ;
                                return titleCell(r.j.titolo || r.d, edit, [
                                    h('a', { href: edit }, 'Modifica'),
                                    h('a', { href: SITE + 'giorno.html?data=' + r.d, target: '_blank', rel: 'noopener' }, 'Visualizza')
                                ], (r.j.manuale ? '✎ modificato a mano · ' : '') + ((r.j.sezioni || []).length + ' sezioni'));
                            } },
                            { l: 'Colore', w: '90px', v: function (r) { return r.j.colore || ''; } },
                            { l: 'Santo', w: '28%', v: function (r) { return (r.j.santo || {}).nome || ''; } }
                        ]
                    }));
            });
        });
    };
    function editLiturgia(date, rito, isNew) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) date = todayISO();
        var dir = litDir(rito), path = dir + date + '.json';
        var ritoQ = rito ? '&rito=' + rito : '';
        return getFile(path, true).then(function (f) { return { f: f, obj: JSON.parse(f.text) }; }, function (e) {
            if (e.status !== 404) throw e;
            return { f: null, obj: { data: date, titolo: '', colore: 'verde', sezioni: [
                { titolo: 'Antifona', testo: '' }, { titolo: 'Colletta', testo: '' }, { titolo: 'Prima Lettura', testo: '' },
                { titolo: 'Salmo Responsoriale', testo: '' }, { titolo: 'Seconda Lettura', testo: '' }, { titolo: 'Acclamazione al Vangelo', testo: '' },
                { titolo: 'Vangelo', testo: '' }, { titolo: 'Sulle offerte', testo: '' }, { titolo: 'Antifona alla comunione', testo: '' },
                { titolo: 'Dopo la comunione', testo: '' }], santo: {}, manuale: true } };
        }).then(function (r) {
            var obj = r.obj, exists = !!r.f;
            if (exists && isNew) { go('#/liturgia/modifica?data=' + date + ritoQ, true); return null; }
            if (exists && !obj.manuale) obj.manuale = true;
            var dateIn = h('input', { type: 'date', value: date, disabled: exists });
            var titleIn = h('input', { class: 'title-input', type: 'text', placeholder: 'Celebrazione (es. II domenica di Avvento)', required: true });
            titleIn.value = obj.titolo || '';
            titleIn.addEventListener('input', function () { obj.titolo = titleIn.value; onEdit(); });
            var dt = new Date(date + 'T12:00:00');
            return editScreen({
                title: (exists ? 'Liturgia del ' : 'Nuovo giorno: ') + dt.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + (rito ? ' · ' + RITI_LIT[rito] : ''),
                isNew: !exists, backHash: '#/liturgia' + (rito ? '?rito=' + rito : ''),
                viewUrl: exists ? SITE + 'giorno.html?data=' + date : null,
                main: [titleIn, h('div', { class: 'postbox' }, h('div', { class: 'inside' }, buildForm(LITURGIA_FIELDS, obj)))],
                side: h('div', { class: 'postbox' }, h('h2', null, 'Giorno'), h('div', { class: 'inside' },
                    h('div', { class: 'field' }, h('label', null, 'Data'), dateIn),
                    exists ? h('p', null, h('a', { class: 'button', href: '#/liturgia/modifica?data=' + shiftDate(date, -1) + ritoQ }, '← Giorno prima'), ' ',
                        h('a', { class: 'button', href: '#/liturgia/modifica?data=' + shiftDate(date, 1) + ritoQ }, 'Giorno dopo →')) : null)),
                onSave: function () {
                    var d = dateIn.value || date;
                    var p2 = dir + d + '.json';
                    var out = prune(LITURGIA_FIELDS, clone(obj));
                    out.data = d; out.titolo = (out.titolo || '').trim();
                    out.sezioni = (out.sezioni || []).filter(function (s) { return s.titolo || s.testo; });
                    return getFile(p2, true).then(function (cur) {
                        if (!exists) throw new Error('Esiste già la liturgia del ' + d + ': aprila dall\'elenco.');
                        var data = JSON.parse(cur.text);
                        LITURGIA_FIELDS.forEach(function (f) { delete data[f.k]; });
                        Object.assign(data, out);
                        return putFile(p2, stringifyLike(data, cur.text), cur.sha, commitMsg('Corregge la liturgia del ' + d));
                    }, function (e) {
                        if (e.status !== 404) throw e;
                        var ordered = { data: d, titolo: out.titolo, colore: out.colore };
                        return putFile(p2, JSON.stringify(Object.assign(ordered, out), null, 1), null, commitMsg('Aggiunge la liturgia del ' + d))
                            .then(function () {
                                return commitJSON(dir + 'indice.json', function (idx) {
                                    if (idx.indexOf(d) === -1) { idx.push(d); idx.sort(); }
                                }, commitMsg('Indice liturgia: aggiunge ' + d), []);
                            });
                    }).then(function () {
                        if (!exists) go('#/liturgia/modifica?data=' + d + ritoQ, true); else setDirty(false);
                    });
                }
            });
        });
    }
    function shiftDate(iso, n) { var d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); }

    // ---------- Schede Chiesa ----------
    var CHIESA = DATA + 'chiesa.json';
    VIEWS.schede = function (p) {
        if (p.action === 'modifica' || p.action === 'nuovo') return editScheda(p.params.get('id'));
        return getJSON(CHIESA, true).then(function (d) {
            var rows = Object.keys(d).map(function (k) { return { k: k, s: d[k] }; });
            return h('div', null, head('Schede Chiesa', addNew('#/schede/nuovo'),
                'Le schede di approfondimento aperte da dettaglio-chiesa.html?id=… (Papa, cardinali, santi, concili…). Le nuove schede vanno collegate dalla pagina Chiesa o dalle schede correlate.'),
                listTable({
                    rows: rows, search: function (r) { return r.k + ' ' + r.s.titolo + ' ' + r.s.sezione; },
                    columns: [
                        { l: 'Titolo', v: function (r) {
                            var edit = '#/schede/modifica?id=' + encodeURIComponent(r.k);
                            return titleCell(r.s.titolo, edit, [
                                h('a', { href: edit }, 'Modifica'),
                                h('a', { href: SITE + 'dettaglio-chiesa.html?id=' + encodeURIComponent(r.k), target: '_blank', rel: 'noopener' }, 'Visualizza'),
                                delLink('Cestina', function () { deleteScheda(r.k, r.s.titolo); })
                            ]);
                        } },
                        { l: 'Sezione', w: '240px', v: function (r) { return r.s.sezione || ''; } },
                        { l: 'Codice', w: '160px', v: function (r) { return h('code', null, r.k); } }
                    ]
                }));
        });
    };
    function deleteScheda(k, t) {
        if (!confirm('Eliminare la scheda "' + t + '"? I link a dettaglio-chiesa.html?id=' + k + ' smetteranno di funzionare.')) return;
        commitJSON(CHIESA, function (d) { delete d[k]; }, commitMsg('Elimina scheda ' + k))
            .then(function () { toast('Scheda eliminata.'); go('#/schede', true); }).catch(function (e) { toast(e.message, true); });
    }
    function editScheda(id) {
        return getJSON(CHIESA, true).then(function (d) {
            if (id && !d[id]) throw new Error('Scheda non trovata.');
            var obj = id ? clone(d[id]) : {};
            obj._id = id || '';
            // "fonti" può essere testo o elenco
            var fields = SCHEDA_FIELDS.map(function (f) { return f.k === 'fonti' && Array.isArray(obj.fonti) ? Object.assign({}, f, { t: 'lines' }) : f; });
            var titleIn = h('input', { class: 'title-input', type: 'text', placeholder: 'Titolo della scheda', required: true });
            titleIn.value = obj.titolo || '';
            var auto = !id;
            var form = buildForm(fields, obj);
            var idIn = form.querySelector('input[type=text]');
            idIn.addEventListener('input', function () { auto = false; });
            titleIn.addEventListener('input', function () {
                obj.titolo = titleIn.value; onEdit();
                if (auto) { obj._id = slug(titleIn.value); idIn.value = obj._id; }
            });
            return editScreen({
                title: id ? 'Modifica scheda' : 'Nuova scheda', isNew: !id, backHash: '#/schede',
                viewUrl: id ? SITE + 'dettaglio-chiesa.html?id=' + encodeURIComponent(id) : null,
                main: [titleIn, h('div', { class: 'postbox' }, h('div', { class: 'inside' }, form))],
                onDelete: id ? function () { deleteScheda(id, obj.titolo); } : null,
                onSave: function () {
                    var key = slug(obj._id);
                    if (!key) throw new Error('Indica il codice della scheda.');
                    var out = prune(fields, clone(obj)); delete out._id;
                    out.titolo = (out.titolo || '').trim();
                    return commitJSON(CHIESA, function (data) {
                        if (key !== id && data[key]) throw new Error('Esiste già una scheda con codice "' + key + '".');
                        var base = id && data[id] ? data[id] : {};
                        fields.forEach(function (f) { if (f.k) delete base[f.k]; });
                        if (id && key !== id) delete data[id];
                        data[key] = Object.assign({ sezione: out.sezione, titolo: out.titolo }, base, out);
                    }, commitMsg((id ? 'Aggiorna' : 'Nuova') + ' scheda ' + out.titolo)).then(function () {
                        go('#/schede/modifica?id=' + encodeURIComponent(key), true);
                    });
                }
            });
        });
    }

    // ---------- Glossario (modifica rapida in pagina) ----------
    var GLOSS = DATA + 'glossario.json';
    VIEWS.glossario = function () {
        return getJSON(GLOSS, true).catch(function (e) { if (e.status === 404) return { voci: [] }; throw e; }).then(function (d) {
            var voci = (d.voci || []).map(function (v, i) { return { v: v, i: i }; })
                .sort(function (a, b) { return a.v.termine.localeCompare(b.v.termine, 'it'); });
            var form = { termine: '', definizione: '' };
            var tIn = h('input', { type: 'text', required: true, placeholder: 'Es. Diocesi' });
            var dIn = h('textarea', { rows: 4, required: true });
            var submit = h('button', { type: 'submit', class: 'button button-primary' }, 'Aggiungi voce');
            var editing = null;
            var cancel = h('button', { type: 'button', class: 'button', hidden: true, onclick: function () { reset(); } }, 'Annulla');
            function reset() { editing = null; tIn.value = ''; dIn.value = ''; submit.textContent = 'Aggiungi voce'; cancel.hidden = true; setDirty(false); }
            [tIn, dIn].forEach(function (x) { x.addEventListener('input', onEdit); });
            var addForm = h('form', { class: 'postbox', onsubmit: function (e) {
                e.preventDefault();
                form.termine = tIn.value.trim(); form.definizione = dIn.value.trim();
                if (!form.termine || !form.definizione) { toast('Scrivi termine e definizione.', true); return; }
                var ed = editing;
                submit.disabled = true;
                commitJSON(GLOSS, function (data) {
                    data.voci = data.voci || [];
                    var clash = data.voci.findIndex(function (v) { return v.termine.toLowerCase() === form.termine.toLowerCase(); });
                    if (ed) {
                        var i = data.voci.findIndex(function (v) { return v.termine === ed.termine; });
                        if (clash !== -1 && clash !== i) throw new Error('La voce "' + form.termine + '" esiste già.');
                        if (i === -1) data.voci.push({ termine: form.termine, definizione: form.definizione });
                        else { data.voci[i].termine = form.termine; data.voci[i].definizione = form.definizione; }
                    } else {
                        if (clash !== -1) throw new Error('La voce "' + form.termine + '" esiste già.');
                        data.voci.push({ termine: form.termine, definizione: form.definizione });
                    }
                }, commitMsg((ed ? 'Aggiorna' : 'Nuova') + ' voce di glossario: ' + form.termine), { voci: [] })
                    .then(function () { setDirty(false); toast('Glossario salvato.'); router(); })
                    .catch(function (err) { toast(err.message, true); submit.disabled = false; });
            } },
                h('h2', null, 'Aggiungi / modifica voce'),
                h('div', { class: 'inside' },
                    h('div', { class: 'field' }, h('label', null, 'Termine *'), tIn),
                    h('div', { class: 'field' }, h('label', null, 'Definizione *'), dIn),
                    h('p', null, submit, ' ', cancel)));
            return h('div', null, head('Glossario', null, 'Le voci compaiono in ordine alfabetico nella pagina <a href="' + esc(SITE) + 'glossario.html" target="_blank" rel="noopener">Glossario</a> (alcune anche nella pagina Chiesa).'),
                h('div', { class: 'edit-layout', style: 'grid-template-columns: 340px minmax(0,1fr)' },
                    h('div', { class: 'side' }, addForm),
                    listTable({
                        rows: voci, search: function (r) { return r.v.termine + ' ' + r.v.definizione; },
                        empty: 'Il glossario è vuoto: aggiungi la prima voce.',
                        columns: [
                            { l: 'Termine', w: '30%', v: function (r) {
                                return titleCell(r.v.termine, '#/glossario', [
                                    h('button', { type: 'button', class: 'button-link', onclick: function () {
                                        editing = r.v; tIn.value = r.v.termine; dIn.value = r.v.definizione;
                                        submit.textContent = 'Aggiorna voce'; cancel.hidden = false; tIn.focus();
                                    } }, 'Modifica'),
                                    delLink('Cestina', function () {
                                        if (!confirm('Eliminare la voce "' + r.v.termine + '"?')) return;
                                        commitJSON(GLOSS, function (data) {
                                            data.voci = data.voci.filter(function (v) { return v.termine !== r.v.termine; });
                                        }, commitMsg('Elimina voce di glossario: ' + r.v.termine)).then(function () { toast('Voce eliminata.'); router(); })
                                            .catch(function (e) { toast(e.message, true); });
                                    })
                                ]);
                            } },
                            { l: 'Definizione', v: function (r) { return r.v.definizione; } }
                        ]
                    })));
        });
    };

    // ---------- Santi (assets/data/santi.json) ----------
    var SANTI = DATA + 'santi.json';
    var GRADI = [{ v: '', l: '— non nel calendario —' }, 'Solennità', 'Festa', 'Memoria', 'Memoria facoltativa', 'Commemorazione'];
    var SANTI_CATS = 'apostoli, martiri, papi, vescovi, dottori, sacerdoti, religiosi, vergini, laici, bibbia, milano';
    var SANTO_FIELDS = [
        { t: 'row', fields: [
            { k: '_id', l: 'Codice (indirizzo)', t: 'text', required: true, help: 'Usato nel link santi.html#codice. Solo lettere minuscole, numeri e trattini.' },
            { k: 'tit', l: 'Titolo', t: 'text', ph: 'Es. vescovo e dottore della Chiesa' }
        ] },
        { k: 'cat', l: 'Categorie', t: 'lines', rows: 3, help: 'Una per riga, tra: ' + SANTI_CATS + '.' },
        { t: 'row', fields: [
            { k: 'rom', l: 'Data nel rito romano (MM-GG)', t: 'text', ph: 'Es. 12-07' },
            { k: 'rom_g', l: 'Grado nel rito romano', t: 'select', options: GRADI }
        ] },
        { t: 'row', fields: [
            { k: 'amb', l: 'Data nel rito ambrosiano (MM-GG)', t: 'text', ph: 'Es. 12-07' },
            { k: 'amb_g', l: 'Grado nel rito ambrosiano', t: 'select', options: GRADI }
        ] },
        { k: 'amb_n', l: 'Nome della celebrazione ambrosiana (se diverso)', t: 'text' },
        { t: 'row', fields: [
            { k: 'nasc', l: 'Nascita', t: 'text', ph: 'Luogo, data' },
            { k: 'morte', l: 'Morte', t: 'text', ph: 'Luogo, data' }
        ] },
        { k: 'vita', l: 'Vita', t: 'textarea', rows: 7, required: true },
        { k: 'opere', l: 'Opere', t: 'textarea', rows: 3 },
        { k: 'miracoli', l: 'Miracoli e tradizioni', t: 'textarea', rows: 3 },
        { k: 'patrono', l: 'Patronati', t: 'text', help: 'Inizia con "di…", "dei…": sul sito diventa "Patrono di…".' },
        { k: 'simboli', l: 'Come si riconosce nell\'arte', t: 'text' },
        { k: 'altre', l: 'Altre celebrazioni', t: 'textarea', rows: 2 },
        { t: 'row', fields: [
            { k: 'img', l: 'Immagine (nome del file su Wikimedia Commons)', t: 'text', ph: 'Es. Sant Ambrogio.jpg' },
            { k: 'aut', l: 'Autore dell\'immagine', t: 'text' }
        ] },
        { k: 'lic', l: 'Licenza dell\'immagine', t: 'text', ph: 'Es. Pubblico dominio, CC BY-SA 4.0' }
    ];
    function mdLabel(md) {
        if (!md) return '';
        var m = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
        var p = md.split('-'); return parseInt(p[1], 10) + ' ' + (m[parseInt(p[0], 10) - 1] || '');
    }
    VIEWS.santi = function (p) {
        if (p.action === 'modifica' || p.action === 'nuovo') return editSanto(p.params.get('id'));
        return getJSON(SANTI, true).then(function (d) {
            var rows = (d.santi || []).slice().sort(function (a, b) { return (a.rom || a.amb || '').localeCompare(b.rom || b.amb || ''); });
            return h('div', null, head('Santi', addNew('#/santi/nuovo'),
                'Le schede della pagina <a href="' + esc(SITE) + 'santi.html" target="_blank" rel="noopener">Santi</a>. Qui si modifica il testo italiano: i campi inglesi (*_en) vanno aggiornati a mano nel file dati.'),
                listTable({
                    rows: rows, search: function (s) { return s.n + ' ' + s.id + ' ' + (s.patrono || '') + ' ' + (s.tit || ''); },
                    columns: [
                        { l: 'Nome', v: function (s) {
                            var edit = '#/santi/modifica?id=' + encodeURIComponent(s.id);
                            return titleCell(s.n, edit, [
                                h('a', { href: edit }, 'Modifica'),
                                h('a', { href: SITE + 'santi.html#' + encodeURIComponent(s.id), target: '_blank', rel: 'noopener' }, 'Visualizza'),
                                delLink('Cestina', function () { deleteSanto(s.id, s.n); })
                            ]);
                        } },
                        { l: 'Romano', w: '150px', v: function (s) { return s.rom ? mdLabel(s.rom) + (s.rom_g ? ' · ' + s.rom_g : '') : '—'; } },
                        { l: 'Ambrosiano', w: '150px', v: function (s) { return s.amb ? mdLabel(s.amb) + (s.amb_g ? ' · ' + s.amb_g : '') : '—'; } },
                        { l: 'Immagine', w: '90px', v: function (s) { return s.img ? 'sì' : '—'; } }
                    ]
                }));
        });
    };
    function deleteSanto(id, n) {
        if (!confirm('Eliminare la scheda "' + n + '"?')) return;
        commitJSON(SANTI, function (d) { d.santi = (d.santi || []).filter(function (s) { return s.id !== id; }); }, commitMsg('Elimina santo ' + id))
            .then(function () { toast('Scheda eliminata.'); go('#/santi', true); }).catch(function (e) { toast(e.message, true); });
    }
    function editSanto(id) {
        return getJSON(SANTI, true).then(function (d) {
            var cur = id ? (d.santi || []).filter(function (s) { return s.id === id; })[0] : null;
            if (id && !cur) throw new Error('Scheda non trovata.');
            var obj = cur ? clone(cur) : {};
            obj._id = id || '';
            var titleIn = h('input', { class: 'title-input', type: 'text', placeholder: 'Nome (es. Sant\'Ambrogio)', required: true });
            titleIn.value = obj.n || '';
            var auto = !id;
            var form = buildForm(SANTO_FIELDS, obj);
            var idIn = form.querySelector('input[type=text]');
            idIn.addEventListener('input', function () { auto = false; });
            titleIn.addEventListener('input', function () {
                obj.n = titleIn.value; onEdit();
                if (auto) { obj._id = slug(titleIn.value.replace(/^(san|santa|santo|sant'|santi|sante|beato|beata|beati|beate)\s*/i, '')); idIn.value = obj._id; }
            });
            return editScreen({
                title: id ? 'Modifica santo' : 'Nuovo santo', isNew: !id, backHash: '#/santi',
                viewUrl: id ? SITE + 'santi.html#' + encodeURIComponent(id) : null,
                main: [titleIn, h('div', { class: 'postbox' }, h('div', { class: 'inside' }, form))],
                onDelete: id ? function () { deleteSanto(id, obj.n); } : null,
                onSave: function () {
                    var key = slug(obj._id);
                    if (!key) throw new Error('Indica il codice della scheda.');
                    if (!(obj.n || '').trim()) throw new Error('Indica il nome.');
                    ['rom', 'amb'].forEach(function (k) {
                        if (obj[k] && !/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(obj[k].trim())) throw new Error('Data non valida: usa il formato MM-GG (es. 12-07).');
                    });
                    if (!obj.rom && !obj.amb) throw new Error('Indica almeno una data (rito romano o ambrosiano).');
                    var out = prune(SANTO_FIELDS, clone(obj)); delete out._id;
                    out.n = out.n.trim();
                    return commitJSON(SANTI, function (data) {
                        data.santi = data.santi || [];
                        var i = data.santi.findIndex(function (s) { return s.id === id; });
                        if (key !== id && data.santi.some(function (s) { return s.id === key; })) throw new Error('Esiste già un santo con codice "' + key + '".');
                        var base = i !== -1 ? data.santi[i] : {};
                        // campi gestiti dal modulo: si tolgono e si riscrivono; i campi *_en restano
                        SANTO_FIELDS.forEach(function f(x) { if (x.fields) x.fields.forEach(f); else if (x.k) delete base[x.k]; });
                        var rec = Object.assign({ id: key, n: out.n }, base, out, { id: key });
                        if (i !== -1) data.santi[i] = rec; else data.santi.push(rec);
                    }, commitMsg((id ? 'Aggiorna' : 'Nuovo') + ' santo: ' + out.n)).then(function () {
                        go('#/santi/modifica?id=' + encodeURIComponent(key), true);
                    });
                }
            });
        });
    }

    // ---------- Media ----------
    var MEDIA_DIR = 'assets/img/uploads';
    VIEWS.media = function () {
        function listImgs(path) {
            return listDir(path).catch(function () { return []; }).then(function (items) {
                var files = items.filter(function (x) { return x.type === 'file' && /\.(png|jpe?g|gif|svg|webp|avif)$/i.test(x.name); });
                var dirs = items.filter(function (x) { return x.type === 'dir'; });
                return Promise.all(dirs.map(function (d) { return listImgs(d.path); })).then(function (sub) {
                    return files.concat.apply(files, sub);
                });
            });
        }
        return listImgs('assets/img').then(function (files) {
            var input = h('input', { type: 'file', multiple: true, accept: 'image/*', hidden: true });
            var status = h('p', { class: 'description' });
            function upload(list) {
                var arr = Array.prototype.slice.call(list);
                if (!arr.length) return;
                var i = 0;
                (function next() {
                    if (i >= arr.length) { toast('Caricamento completato.'); router(); return; }
                    var file = arr[i++];
                    if (file.size > 10 * 1024 * 1024) { toast(file.name + ' supera 10 MB: riducila prima di caricarla.', true); return next(); }
                    var name = slug(file.name.replace(/\.[^.]+$/, '')) + '.' + file.name.split('.').pop().toLowerCase();
                    status.innerHTML = '<span class="spinner"></span> Carico ' + esc(name) + '…';
                    file.arrayBuffer().then(function (buf) {
                        var path = MEDIA_DIR + '/' + name;
                        return api(contentsPath(path) + '?ref=' + cfg.branch).then(function (j) { return j.sha; }, function () { return null; })
                            .then(function (sha) {
                                if (sha && !confirm(name + ' esiste già. Sostituirla?')) return;
                                return putFile(path, bytesToB64(new Uint8Array(buf)), sha, commitMsg('Carica immagine ' + name), true);
                            });
                    }).then(next, function (e) { toast(e.message, true); next(); });
                })();
            }
            input.addEventListener('change', function () { upload(input.files); });
            var drop = h('div', { class: 'dropzone' },
                h('p', null, 'Trascina qui le immagini oppure ',
                    h('button', { type: 'button', class: 'button', onclick: function () { input.click(); } }, 'Scegli file')),
                h('p', { class: 'description', style: 'margin:0' }, 'Vengono salvate in ', h('code', null, MEDIA_DIR + '/'), '. Consiglio: JPG o WebP sotto 500 KB.'), input, status);
            ['dragover', 'dragenter'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
            ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function () { drop.classList.remove('over'); }); });
            drop.addEventListener('drop', function (e) { e.preventDefault(); upload(e.dataTransfer.files); });
            return h('div', null, head('Libreria media'), drop,
                h('div', { class: 'media-grid' }, files.map(function (f) {
                    return h('div', { class: 'media-item' },
                        h('div', { class: 'thumb' }, h('img', { src: SITE + f.path, alt: '', loading: 'lazy' })),
                        h('div', null, f.name),
                        h('div', { style: 'color:#646970' }, Math.round(f.size / 1024) + ' KB'),
                        h('div', { style: 'margin-top:4px' },
                            h('button', { type: 'button', class: 'button-link', onclick: function () {
                                navigator.clipboard.writeText(f.path).then(function () { toast('Percorso copiato: ' + f.path); }, function () { prompt('Percorso dell\'immagine:', f.path); });
                            } }, 'Copia percorso'),
                            ' | ',
                            delLink('Elimina', function () {
                                if (!confirm('Eliminare ' + f.path + '? Se è usata in una pagina, l\'immagine non comparirà più.')) return;
                                deleteFile(f.path, f.sha, commitMsg('Elimina immagine ' + f.name)).then(function () { toast('Immagine eliminata.'); router(); }).catch(function (e) { toast(e.message, true); });
                            })));
                })));
        });
    };

    // ---------- File dati (avanzato) ----------
    VIEWS.file = function (p) {
        var path = p.params.get('path');
        if (path) return editRawFile(path);
        var dir = p.params.get('dir') || 'assets/data';
        return listDir(dir).then(function (items) {
            items = items.filter(function (x) { return x.type === 'dir' || /\.(json|js|css|md|yml|txt)$/i.test(x.name); });
            if (dir === 'assets/data') items = items.filter(function (x) { return x.name !== 'bibbia'; });
            var up = dir.indexOf('/') !== -1 && dir !== 'assets/data' ? dir.slice(0, dir.lastIndexOf('/')) : null;
            return h('div', null, head('File dati', null, 'Modifica diretta dei file del sito. <b>Attenzione:</b> un errore qui può rompere una pagina. Usa le sezioni apposite quando possibile; per la Bibbia usa <a href="#/bibbia">Testo biblico</a>.'),
                h('p', null, 'Cartella: ', h('code', null, dir), up ? [' ', h('a', { href: '#/file?dir=' + encodeURIComponent(up) }, '↑ cartella superiore')] : null,
                    ' · Altre cartelle: ', h('a', { href: '#/file?dir=assets/js' }, 'assets/js'), ', ', h('a', { href: '#/file?dir=assets/css' }, 'assets/css')),
                listTable({
                    rows: items.sort(function (a, b) { return (a.type === 'dir' ? 0 : 1) - (b.type === 'dir' ? 0 : 1) || a.name.localeCompare(b.name); }),
                    search: function (r) { return r.name; }, limit: 1000,
                    columns: [
                        { l: 'Nome', v: function (r) {
                            return r.type === 'dir' ? h('a', { href: '#/file?dir=' + encodeURIComponent(r.path), class: 'title' }, '📁 ' + r.name)
                                : h('a', { href: '#/file?path=' + encodeURIComponent(r.path) }, r.name);
                        } },
                        { l: 'Dimensione', w: '120px', v: function (r) { return r.type === 'dir' ? '' : Math.max(1, Math.round(r.size / 1024)) + ' KB'; } }
                    ]
                }));
        });
    }
    function editRawFile(path) {
        return getFile(path, true).then(function (f) {
            var isJSON = /\.json$/i.test(path);
            var code = h('textarea', { class: 'code', spellcheck: 'false' });
            code.value = f.text;
            code.addEventListener('input', onEdit);
            var err = h('div', { class: 'notice notice-error', hidden: true });
            return editScreen({
                title: path.split('/').pop(), backHash: '#/file?dir=' + encodeURIComponent(path.slice(0, path.lastIndexOf('/'))),
                main: [err, h('div', { class: 'editor-box' }, code), h('p', { class: 'description' }, path)],
                onSave: function () {
                    err.hidden = true;
                    if (isJSON) {
                        try { JSON.parse(code.value); } catch (e) {
                            err.hidden = false; err.textContent = 'JSON non valido, non salvato: ' + e.message;
                            throw new Error('JSON non valido.');
                        }
                    }
                    return getFile(path, true).then(function (cur) {
                        if (cur.sha !== f.sha && !confirm('Il file è stato modificato da qualcun altro dopo che l\'hai aperto. Sovrascrivere comunque?')) throw new Error('Salvataggio annullato.');
                        return putFile(path, code.value, cur.sha, commitMsg('Modifica ' + path));
                    }).then(function () { f = cache[path]; setDirty(false); });
                }
            });
        });
    }

    // ---------- Impostazioni ----------
    VIEWS.impostazioni = function () {
        var o = clone(cfg);
        var fields = [
            { k: 'owner', l: 'Proprietario del repository', t: 'text', required: true },
            { k: 'repo', l: 'Nome del repository', t: 'text', required: true },
            { k: 'branch', l: 'Ramo pubblicato', t: 'text', required: true, help: 'Il ramo da cui GitHub Pages pubblica il sito (di solito main).' }
        ];
        var form = h('form', { class: 'postbox', style: 'max-width:640px', onsubmit: function (e) {
            e.preventDefault();
            cfg = Object.assign(cfg, o); saveCfg(); cache = {}; libri = null; setDirty(false);
            toast('Impostazioni salvate.');
        } }, h('div', { class: 'inside' }, buildForm(fields, o),
            h('button', { type: 'submit', class: 'button button-primary' }, 'Salva le modifiche'),
            ' ', h('button', { type: 'button', class: 'button', onclick: function () { cfg = Object.assign({}, DEFAULTS); saveCfg(); cache = {}; router(); } }, 'Ripristina predefiniti')));
        return h('div', null, head('Impostazioni'), form,
            h('div', { class: 'postbox', style: 'max-width:640px' }, h('h2', null, 'Accesso'), h('div', { class: 'inside' },
                h('p', null, 'Connesso come ', h('b', null, user ? user.login : '?'), '. La chiave di accesso è salvata ',
                    localStorage.getItem('cc-admin-token') ? 'in questo browser (Ricordami).' : 'solo fino alla chiusura della scheda.'),
                h('p', null, 'Se la chiave viene smarrita o scade, revocala e creane una nuova su ',
                    h('a', { href: 'https://github.com/settings/personal-access-tokens', target: '_blank', rel: 'noopener' }, 'GitHub → Personal access tokens'), '.'),
                h('button', { type: 'button', class: 'button', onclick: logout }, 'Esci e dimentica la chiave'))));
    };

    // ------------------------------------------------------------------
    // Accesso
    // ------------------------------------------------------------------
    function logout() {
        token = ''; user = null; cache = {};
        localStorage.removeItem('cc-admin-token'); sessionStorage.removeItem('cc-admin-token');
        showLogin();
    }
    function showLogin(msg) {
        document.getElementById('app').hidden = true;
        document.getElementById('login').hidden = false;
        var e = document.getElementById('login-error');
        e.hidden = !msg; e.textContent = msg || '';
        document.getElementById('token').focus();
    }
    function verify() {
        return Promise.all([api('/user').catch(function () { return null; }), api(repoPath(''))]).then(function (r) {
            var repo = r[1];
            if (repo.permissions && !repo.permissions.push) throw new Error('Questa chiave può leggere il sito ma non modificarlo: serve il permesso "Contents: Read and write".');
            user = r[0] || { login: cfg.owner };
            return user;
        });
    }
    function start() {
        document.getElementById('login').hidden = true;
        document.getElementById('app').hidden = false;
        document.getElementById('ab-user').textContent = 'Ciao, ' + (user.name || user.login);
        content = document.getElementById('content');
        router();
    }
    document.getElementById('login-form').addEventListener('submit', function (e) {
        e.preventDefault();
        var btn = e.target.querySelector('button');
        token = document.getElementById('token').value.trim();
        btn.disabled = true;
        verify().then(function () {
            sessionStorage.setItem('cc-admin-token', token);
            if (document.getElementById('remember').checked) localStorage.setItem('cc-admin-token', token);
            else localStorage.removeItem('cc-admin-token');
            document.getElementById('token').value = '';
            start();
        }).catch(function (err) { token = ''; showLogin(err.message); }).then(function () { btn.disabled = false; });
    });
    document.getElementById('logout').addEventListener('click', logout);

    if (token) verify().then(start).catch(function (err) { showLogin(err.message); });
    else showLogin();
})();
