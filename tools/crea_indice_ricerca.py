#!/usr/bin/env python3
"""Crea gli indici per la ricerca del sito (cerca.html).

    python3 tools/crea_indice_ricerca.py

Scrive:
- assets/data/ricerca.json: pagine, libri, introduzioni, commenti, schede Chiesa,
  glossario, lezioni di catechismo, preghiere e paramenti;
- assets/data/ricerca-bibbia.json: tutto il testo biblico in forma compatta,
  caricato dalla pagina di ricerca solo quando serve.
Va rieseguito quando cambiano i file in assets/data (lo fa anche la Action notturna).
"""
import json
import os
import re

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

    def add(tipo, titolo, testo, url, titolo_en=None):
        d = {'k': tipo, 'n': titolo, 't': short(testo), 'u': url}
        if titolo_en:
            d['n_en'] = titolo_en
        items.append(d)

    pagine = [
        ('Home', 'index.html', 'Liturgia di oggi, versetto del giorno, sezioni del sito'),
        ('Bibbia', 'bibbia.html', 'Tutti i 73 libri della Bibbia CEI capitolo per capitolo'),
        ('Oggi – liturgia del giorno', 'giorno.html', 'Santo del giorno, letture, Vangelo, colore liturgico, rito romano e ambrosiano'),
        ('Liturgia delle Ore', 'ore.html', 'Ufficio delle letture, Lodi mattutine, Ora media, Vespri, Compieta, breviario, rito romano e ambrosiano'),
        ('Paramenti', 'paramenti.html', 'Colori liturgici e vesti del sacerdote, del diacono e del vescovo'),
        ('Chiesa', 'chiesa.html', 'Gerarchia, luoghi, santi, documenti, glossario'),
        ('Catechismo', 'catechismo.html', 'Percorsi di catechismo per anni con lezioni'),
        ('Preghiere', 'preghiere.html', 'Padre nostro, Ave Maria, Credo, Rosario e altre preghiere'),
        ('Chi siamo', 'chi-siamo.html', 'Chi siamo, contatti, scopo del sito'),
        ('Fonti', 'fonti.html', 'Fonti dei testi biblici, liturgici e delle immagini'),
        ('Privacy', 'privacy.html', 'Informativa privacy e cookie'),
    ]
    for n, u, t in pagine:
        add('pagina', n, t, u)

    libri = load('libri.json')
    intro = load('introduzioni.json')
    for g in libri['gruppi']:
        add('bibbia', g['nome'], flat(intro.get(g['id'])), 'introduzione.html?id=' + g['id'], g.get('nome_en'))
        for b in g['libri']:
            add('bibbia', b['nome'], b.get('cei', '') + ' ' + flat(intro.get(b['id'])), 'introduzione.html?id=' + b['id'], b.get('nome_en'))
    nomi = {b['id']: b['nome'] for g in libri['gruppi'] for b in g['libri']}

    for key, c in load('commenti.json').items():
        libro, cap = key.rsplit('-', 1)
        add('commento', '%s %s – %s' % (nomi.get(libro, libro), cap, c.get('tema', '')), flat(c), 'capitolo.html?libro=%s&cap=%s' % (libro, cap))

    for key, c in load('chiesa.json').items():
        add('chiesa', c.get('titolo', key), flat(c.get('descrizione')) + ' ' + flat(c.get('curiosita')), 'dettaglio-chiesa.html?id=' + key)

    for v in load('glossario.json').get('voci', []):
        add('glossario', v['termine'], v.get('definizione', ''), 'chiesa.html#glossario')

    for a in load('catechismo.json')['anni']:
        for l in a.get('lezioni', []):
            add('catechismo', l['titolo'], '%s %s %s %s' % (a.get('nome', ''), l.get('sintesi', ''), l.get('obiettivo', ''), l.get('parola', '')), 'lezione-catechismo.html?lezione=' + l['id'])

    pr = load('preghiere.json')
    for p in pr['preghiere']:
        add('preghiera', p['n'], flat(p['t']), 'preghiere.html#' + p['id'], p.get('n_en'))
    for m in pr['rosario']['misteri']:
        add('preghiera', 'Rosario – ' + m['n'], ' '.join(x['n'] for x in m['m']), 'preghiere.html#rosario', 'Rosary – ' + m['n_en'])

    for k, p in load('paramenti.json')['paramenti'].items():
        add('paramenti', p['n'], '%s %s %s' % (p.get('d', ''), p.get('u', ''), p.get('amb', '')), 'paramenti.html?paramento=' + k, p.get('n_en'))

    with open(os.path.join(DATA, 'ricerca.json'), 'w', encoding='utf-8') as f:
        json.dump({'voci': items}, f, ensure_ascii=False, separators=(',', ':'))

    bib = []
    for g in libri['gruppi']:
        for b in g['libri']:
            for c in range(1, b['capitoli'] + 1):
                path = os.path.join(DATA, 'bibbia', '%s-%d.json' % (b['id'], c))
                if not os.path.exists(path):
                    continue
                with open(path, encoding='utf-8') as f:
                    vv = json.load(f).get('versetti', [])
                bib.append([b['id'], c, [[v['n'], v['t']] for v in vv if v.get('t')]])
    with open(os.path.join(DATA, 'ricerca-bibbia.json'), 'w', encoding='utf-8') as f:
        json.dump({'libri': nomi, 'capitoli': bib}, f, ensure_ascii=False, separators=(',', ':'))
    print('voci', len(items), 'capitoli', len(bib))


if __name__ == '__main__':
    main()
