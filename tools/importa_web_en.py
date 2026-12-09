#!/usr/bin/env python3
"""Testo biblico inglese: World English Bible, Catholic Edition (dominio pubblico).

Converte i file USFM di eBible.org (edizione eng-web-c) nei file
assets/data/bible-en/<libro>-<cap>.json, con la stessa struttura dei capitoli CEI
({"versetti": [{"n": "1", "t": "..."}]}), e scrive assets/data/bible-en/indice.json.

Fonte: https://ebible.org/find/show.php?id=eng-web-c (zip eng-web-c_usfm.zip)
oppure una copia verbatim, es. https://github.com/jogomu/webc (source/usfm).

Uso: python3 tools/importa_web_en.py CARTELLA_USFM

I capitoli seguono la numerazione della CEI: dove la WEB divide diversamente
(Gioele, Malachia) i versetti vengono rimappati. La numerazione dei versetti
resta quella della WEB (nei Salmi il titolo non è numerato).
"""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'data', 'bible-en')

CODES = {
    'GEN': 'gen', 'EXO': 'es', 'LEV': 'lv', 'NUM': 'nm', 'DEU': 'dt', 'JOS': 'gs', 'JDG': 'gdc', 'RUT': 'rt',
    '1SA': '1sam', '2SA': '2sam', '1KI': '1re', '2KI': '2re', '1CH': '1cr', '2CH': '2cr', 'EZR': 'esd', 'NEH': 'ne',
    'TOB': 'tb', 'JDT': 'gdt', 'ESG': 'est', '1MA': '1mac', '2MA': '2mac', 'JOB': 'gb', 'PSA': 'sal', 'PRO': 'pr',
    'ECC': 'qo', 'SNG': 'ct', 'WIS': 'sap', 'SIR': 'sir', 'ISA': 'is', 'JER': 'ger', 'LAM': 'lam', 'BAR': 'bar',
    'EZK': 'ez', 'DAG': 'dn', 'HOS': 'os', 'JOL': 'gl', 'AMO': 'am', 'OBA': 'abd', 'JON': 'gio', 'MIC': 'mi',
    'NAM': 'na', 'HAB': 'ab', 'ZEP': 'sof', 'HAG': 'ag', 'ZEC': 'zc', 'MAL': 'ml', 'MAT': 'mt', 'MRK': 'mc',
    'LUK': 'lc', 'JHN': 'gv', 'ACT': 'atti', 'ROM': 'rm', '1CO': '1cor', '2CO': '2cor', 'GAL': 'gal', 'EPH': 'ef',
    'PHP': 'fil', 'COL': 'col', '1TH': '1ts', '2TH': '2ts', '1TI': '1tm', '2TI': '2tm', 'TIT': 'tt', 'PHM': 'fm',
    'HEB': 'eb', 'JAS': 'gc', '1PE': '1pt', '2PE': '2pt', '1JN': '1gv', '2JN': '2gv', '3JN': '3gv', 'JUD': 'gd',
    'REV': 'ap',
}

# Capitoli WEB -> capitoli CEI, dove sono diversi: (cap_web, da_versetto, cap_cei, scarto)
# Gioele: WEB 2,28-32 = CEI 3,1-5; WEB 3 = CEI 4. Malachia: WEB 4,1-6 = CEI 3,19-24.
REMAP = {
    'gl': [(3, 1, 4, 0), (2, 28, 3, -27)],
    'ml': [(4, 1, 3, 18)],
}

FOOTNOTE = re.compile(r'\\f .*?\\f\*|\\x .*?\\x\*', re.S)
WORD = re.compile(r'\\\+?w ([^|\\]*?)(?:\|[^\\]*?)?\\\+?w\*')
TAG = re.compile(r'\\\+?[a-z0-9]+\*?')


def clean(s):
    s = FOOTNOTE.sub('', s)
    s = WORD.sub(r'\1', s)
    s = TAG.sub('', s)
    return re.sub(r'\s+', ' ', s).strip()


def parse(path):
    """-> (codice, {cap: [{"n", "t", "titolo"?}]})"""
    text = open(path, encoding='utf-8').read()
    code = re.search(r'\\id (\w+)', text).group(1)
    chapters, cap, pending_title = {}, None, None
    for line in text.split('\n'):
        m = re.match(r'\\(\w+)\s?(.*)', line.strip())
        if not m:
            if cap and chapters[cap] and line.strip():
                chapters[cap][-1]['t'] += ' ' + line.strip()
            continue
        tag, rest = m.groups()
        if tag == 'c':
            cap = int(rest.split()[0]); chapters[cap] = []
        elif tag in ('d', 's1', 'ms1') and cap:
            t = clean(rest)
            if t: pending_title = (pending_title + ' ' + t) if pending_title else t
        elif tag == 'v' and cap:
            num, body = (rest.split(' ', 1) + [''])[:2]
            v = {'n': num, 't': body}
            if pending_title: v['titolo'] = pending_title; pending_title = None
            chapters[cap].append(v)
        elif cap and chapters[cap] and tag in ('p', 'q1', 'q2', 'q3', 'm', 'li1', 'pi1', 'mi', 'nb', 'pc', 'b', 'sp'):
            if rest.strip() and tag != 'sp':
                chapters[cap][-1]['t'] += ' ' + rest
    for c in chapters:
        for v in chapters[c]:
            v['t'] = clean(v['t'])
    return code, chapters


def remap(book, chapters):
    for web_cap, from_v, cei_cap, shift in REMAP.get(book, []):
        moved = [v for v in chapters.get(web_cap, []) if int(re.match(r'\d+', v['n']).group()) >= from_v]
        chapters[web_cap] = [v for v in chapters[web_cap] if v not in moved]
        if not chapters[web_cap]: del chapters[web_cap]
        for v in moved:
            n = int(re.match(r'\d+', v['n']).group()) + shift
            v['n'] = str(n)
        chapters.setdefault(cei_cap, [])
        chapters[cei_cap] = chapters[cei_cap] + moved if web_cap > cei_cap else moved + chapters[cei_cap]
    return chapters


def main():
    src = sys.argv[1]
    libri = json.load(open(os.path.join(ROOT, 'assets', 'data', 'libri.json'), encoding='utf-8'))
    caps = {b['id']: b['capitoli'] for g in libri['gruppi'] for b in g['libri']}
    os.makedirs(OUT, exist_ok=True)
    index, problems, verses = [], [], 0
    for f in sorted(os.listdir(src)):
        if not f.endswith('.usfm'): continue
        code, chapters = parse(os.path.join(src, f))
        book = CODES.get(code)
        if not book: print('salto', code); continue
        chapters = remap(book, chapters)
        if sorted(chapters) != list(range(1, caps[book] + 1)):
            problems.append('%s: capitoli WEB %d, CEI %d' % (book, len(chapters), caps[book]))
        for c, vv in chapters.items():
            if c > caps[book]: continue
            with open(os.path.join(OUT, '%s-%d.json' % (book, c)), 'w', encoding='utf-8') as out:
                json.dump({'versetti': vv}, out, ensure_ascii=False, separators=(',', ':'))
            index.append('%s-%d' % (book, c)); verses += len(vv)
    index.sort()
    json.dump(index, open(os.path.join(OUT, 'indice.json'), 'w'), separators=(',', ':'))
    json.dump({'copyright': 'Bible text: World English Bible, Catholic Edition (public domain), from eBible.org. '
               '“World English Bible” is a trademark of eBible.org.'},
              open(os.path.join(OUT, 'info.json'), 'w'), ensure_ascii=False, indent=1)
    print(len(index), 'capitoli,', verses, 'versetti')
    for p in problems: print('ATTENZIONE', p)


if __name__ == '__main__':
    main()
