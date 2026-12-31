#!/usr/bin/env python3
"""Crea gli indici per la ricerca del sito (cerca.html).

    python3 tools/crea_indice_ricerca.py

Scrive:
- assets/data/ricerca.json: pagine, libri, introduzioni, commenti, schede Chiesa,
  glossario, lezioni di catechismo, preghiere e paramenti;
- assets/data/ricerca-bibbia.json: tutto il testo biblico CEI in forma compatta,
  caricato dalla pagina di ricerca solo quando serve;
- assets/data/ricerca-bibbia-en.json: lo stesso per la World English Bible (versione inglese).
Per ogni voce, se esistono i campi *_en, scrive anche n_en e t_en (ricerca in inglese).
Va rieseguito quando cambiano i file in assets/data (lo fa anche la Action notturna).
"""
import json
import os
import re
import unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'assets', 'data')


def load(name):
    with open(os.path.join(DATA, name), encoding='utf-8') as f:
        return json.load(f)


def flat(x):
    """Testo semplice da stringhe, liste e dizionari annidati."""
    if x is None:
        return ''
    if isinstance(x, str):
        return re.sub(r'<[^>]+>', ' ', x)
    if isinstance(x, list):
        return ' '.join(flat(i) for i in x)
    if isinstance(x, dict):
        return ' '.join(flat(v) for v in x.values())
    return str(x)


def short(s, n=600):
    s = re.sub(r'\s+', ' ', s).strip()
    return s[:n]


def main():
    items = []

    def add(tipo, titolo, testo, url, titolo_en=None, testo_en=None):
        d = {'k': tipo, 'n': titolo, 't': short(testo), 'u': url}
        if titolo_en:
            d['n_en'] = titolo_en
        if testo_en and testo_en.strip():
            d['t_en'] = short(testo_en)
        items.append(d)

    def en(obj, field):
        return obj.get(field + '_en', obj.get(field)) if isinstance(obj, dict) else None

    pagine = [
        ('Home', 'index.html', 'Liturgia di oggi, versetto del giorno, sezioni del sito', 'Home', "Today's liturgy, verse of the day, sections of the site"),
        ('Bibbia', 'bibbia.html', 'Tutti i 73 libri della Bibbia CEI capitolo per capitolo', 'Bible', 'All 73 books of the Bible, chapter by chapter'),
        ('Oggi – liturgia del giorno', 'giorno.html', 'Santo del giorno, letture, Vangelo, colore liturgico, rito romano e ambrosiano', 'Today – liturgy of the day', 'Saint of the day, readings, Gospel, liturgical colour, Roman and Ambrosian rites'),
        ('Liturgia delle Ore', 'ore.html', 'Ufficio delle letture, Lodi mattutine, Ora media, Vespri, Compieta, breviario, rito romano e ambrosiano', 'Liturgy of the Hours', 'Office of Readings, Morning, Daytime, Evening and Night Prayer, breviary, Roman and Ambrosian rites'),
        ('La Messa', 'messa.html', 'Messale romano e ambrosiano, rito della Messa, ordinario, prefazi, preghiere eucaristiche, Messa del giorno, fedele, celebrante, diacono, lettore, ministranti, chierichetti, voce guida, capire la Messa', 'The Mass', 'Roman and Ambrosian Missal, Order of Mass, prefaces, Eucharistic Prayers, Mass of the day, faithful, priest, deacon, reader, servers, guide, understanding the Mass'),
        ('Paramenti', 'paramenti.html', 'Colori liturgici e vesti del sacerdote, del diacono e del vescovo', 'Vestments', 'Liturgical colours and the vestments of the priest, deacon and bishop'),
        ('Chiesa', 'chiesa.html', 'Gerarchia, luoghi, santi, documenti, glossario', 'Church', 'Hierarchy, places, saints, documents, glossary'),
        ('Catechismo', 'catechismo.html', 'Percorsi di catechismo per anni con lezioni', 'Catechism', 'Catechism paths by year with lessons'),
        ('Preghiere', 'preghiere.html', 'Padre nostro, Ave Maria, Credo, Ti adoro del mattino e della sera, Rosario e altre preghiere', 'Prayers', 'Our Father, Hail Mary, Creed, morning and evening prayers, Rosary and other prayers'),
        ('Calendario liturgico', 'calendario.html', 'Calendario del mese con tempi, feste, santi e colori liturgici', 'Liturgical calendar', 'Monthly calendar with seasons, feasts, saints and liturgical colours'),
        ('Santi', 'santi.html', 'Vite dei santi del calendario romano e ambrosiano: opere, miracoli, patronati, feste', 'Saints', 'Lives of the saints of the Roman and Ambrosian calendars: works, miracles, patronages, feasts'),
        ('Glossario', 'glossario.html', 'Le parole della fede spiegate in modo semplice', 'Glossary', 'The words of faith explained simply'),
        ('Chi siamo', 'chi-siamo.html', 'Chi siamo, contatti, scopo del sito', 'About us', 'About us, contacts, purpose of the site'),
        ('Fonti', 'fonti.html', 'Fonti dei testi biblici, liturgici e delle immagini', 'Sources', 'Sources of the biblical and liturgical texts and of the images'),
        ('Privacy', 'privacy.html', 'Informativa privacy e cookie', 'Privacy', 'Privacy and cookie policy'),
    ]
    for n, u, t, n_en, t_en in pagine:
        add('pagina', n, t, u, n_en, t_en)

    libri = load('libri.json')
    intro = load('introduzioni.json')
    try:
        intro_en = load('introduzioni-en.json')
    except FileNotFoundError:
        intro_en = {}
    for g in libri['gruppi']:
        add('bibbia', g['nome'], flat(intro.get(g['id'])), 'introduzione.html?id=' + g['id'], g.get('nome_en'), flat(intro_en.get(g['id'])))
        for b in g['libri']:
            add('bibbia', b['nome'], b.get('cei', '') + ' ' + flat(intro.get(b['id'])), 'introduzione.html?id=' + b['id'], b.get('nome_en'), flat(intro_en.get(b['id'])))
    nomi = {b['id']: b['nome'] for g in libri['gruppi'] for b in g['libri']}
    nomi_en = {b['id']: b.get('nome_en', b['nome']) for g in libri['gruppi'] for b in g['libri']}

    # Commenti: un file per libro in commenti/ (italiano) e commenti-en/ (inglese), con gli stessi campi
    def commenti(cartella, libro):
        esiste = os.path.exists(os.path.join(DATA, cartella, libro + '.json'))
        return load('%s/%s.json' % (cartella, libro)) if esiste else {}

    voci = []
    for libro in nomi:
        inglese = commenti('commenti-en', libro)
        for cap, c in commenti('commenti', libro).items():
            voci.append((libro, cap, dict(c, **{k + '_en': v for k, v in inglese.get(cap, {}).items()})))
    for libro, cap, c in voci:
        add('commento', '%s %s – %s' % (nomi.get(libro, libro), cap, c.get('tema', '')), flat({k: v for k, v in c.items() if not k.endswith('_en')}), 'capitolo.html?libro=%s&cap=%s' % (libro, cap),
            '%s %s – %s' % (nomi_en.get(libro, libro), cap, en(c, 'tema') or ''), flat([en(c, 'sintesi'), en(c, 'commento'), en(c, 'domande'), en(c, 'commento_bambini'), en(c, 'commento_adulti')]))

    for key, c in load('chiesa.json').items():
        add('chiesa', c.get('titolo', key), flat(c.get('descrizione')) + ' ' + flat(c.get('curiosita')), 'dettaglio-chiesa.html?id=' + key,
            c.get('titolo_en'), flat(c.get('descrizione_en')) + ' ' + flat(c.get('curiosita_en')))

    for v in load('glossario.json').get('voci', []):
        ancora = re.sub(r'[^a-z0-9]+', '-', unicodedata.normalize('NFD', v['termine'].lower()).encode('ascii', 'ignore').decode())
        add('glossario', v['termine'], v.get('definizione', ''), 'glossario.html#voce-' + ancora, v.get('termine_en'), v.get('definizione_en'))

    for s in load('santi.json').get('santi', []):
        add('santo', s['n'], ' '.join(x for x in (s.get('tit'), s.get('patrono'), s.get('vita')) if x), 'santi.html#' + s['id'],
            s.get('n_en'), ' '.join(x for x in (s.get('tit_en'), s.get('patrono_en'), s.get('vita_en')) if x))

    for a in load('catechismo.json')['anni']:
        for l in a.get('lezioni', []):
            add('catechismo', l['titolo'], '%s %s %s %s' % (a.get('nome', ''), l.get('sintesi', ''), l.get('obiettivo', ''), l.get('parola', '')), 'lezione-catechismo.html?lezione=' + l['id'],
                l.get('titolo_en'), '%s %s %s %s' % (en(a, 'nome') or '', en(l, 'sintesi') or '', en(l, 'obiettivo') or '', en(l, 'parola') or ''))

    pr = load('preghiere.json')
    for p in pr['preghiere']:
        add('preghiera', p['n'], flat(p['t']), 'preghiere.html#' + p['id'], p.get('n_en'), flat(p.get('t_en')))
    for m in pr['rosario']['misteri']:
        add('preghiera', 'Rosario – ' + m['n'], ' '.join(x['n'] for x in m['m']), 'preghiere.html#rosario', 'Rosary – ' + m['n_en'], ' '.join(x.get('n_en', x['n']) for x in m['m']))

    for k, p in load('paramenti.json')['paramenti'].items():
        add('paramenti', p['n'], '%s %s %s' % (p.get('d', ''), p.get('u', ''), p.get('amb', '')), 'paramenti.html?paramento=' + k, p.get('n_en'),
            '%s %s %s' % (p.get('d_en', ''), p.get('u_en', ''), p.get('amb_en', '')))

    with open(os.path.join(DATA, 'ricerca.json'), 'w', encoding='utf-8') as f:
        json.dump({'voci': items}, f, ensure_ascii=False, separators=(',', ':'))

    for folder, out, names in (('bibbia', 'ricerca-bibbia.json', nomi), ('bible-en', 'ricerca-bibbia-en.json', nomi_en)):
        bib = []
        for g in libri['gruppi']:
            for b in g['libri']:
                for c in range(1, b['capitoli'] + 1):
                    path = os.path.join(DATA, folder, '%s-%d.json' % (b['id'], c))
                    if not os.path.exists(path):
                        continue
                    with open(path, encoding='utf-8') as f:
                        vv = json.load(f).get('versetti', [])
                    bib.append([b['id'], c, [[v['n'], v['t']] for v in vv if v.get('t')]])
        with open(os.path.join(DATA, out), 'w', encoding='utf-8') as f:
            json.dump({'libri': names, 'capitoli': bib}, f, ensure_ascii=False, separators=(',', ':'))
        print(out, 'capitoli', len(bib))
    print('voci', len(items))


if __name__ == '__main__':
    main()
