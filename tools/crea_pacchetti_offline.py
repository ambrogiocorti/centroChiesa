#!/usr/bin/env python3
"""Crea assets/data/offline.json: l'elenco dei "pacchetti" che la pagina
uso-offline.html permette di scaricare sul dispositivo (Bibbia, commenti,
ricerca, liturgia dei prossimi giorni), con i file e la dimensione di ognuno.

Si rilancia dopo aver aggiunto o tolto file di dati (lo fa anche l'Action
notturna, perché i giorni di liturgia cambiano ogni giorno):
    python3 tools/crea_pacchetti_offline.py
"""
import datetime
import glob
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'assets', 'data')


def rel(p):
    return os.path.relpath(p, ROOT).replace(os.sep, '/')


def files_in(*patterns):
    out = []
    for pat in patterns:
        out += sorted(glob.glob(os.path.join(DATA, pat)))
    return [p for p in out if os.path.isfile(p)]


def pack(pid, paths):
    return {'id': pid, 'file': [rel(p) for p in paths], 'byte': sum(os.path.getsize(p) for p in paths)}


def main():
    ieri = (datetime.date.today() - datetime.timedelta(days=1)).isoformat()
    giorni = []
    for d in ('liturgia', 'liturgia/ambrosiano', 'ore/romano', 'ore/ambrosiano'):
        for p in files_in(d + '/*.json'):
            nome = os.path.basename(p)[:-5]
            if nome == 'indice' or nome >= ieri:
                giorni.append(p)
    pacchetti = [
        pack('bibbia', files_in('bibbia/*.json')),
        pack('bible-en', files_in('bible-en/*.json')),
        pack('commenti', files_in('commenti/*.json', 'commenti-en/*.json', 'introduzioni.json', 'introduzioni-en.json')),
        pack('liturgia', giorni),
        pack('messale', files_in('messale/proprio/*.json')),
        pack('messale-romano', files_in('messale-romano/proprio/*.json')),
        pack('ricerca', files_in('ricerca.json', 'ricerca-bibbia.json', 'ricerca-bibbia-en.json')),
    ]
    out = {'generato': datetime.date.today().isoformat(), 'pacchetti': pacchetti}
    with open(os.path.join(DATA, 'offline.json'), 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    for p in pacchetti:
        print('%-9s %5d file  %5.1f MB' % (p['id'], len(p['file']), p['byte'] / 1e6))


if __name__ == '__main__':
    main()
