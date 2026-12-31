#!/usr/bin/env python3
"""Importa il testo CEI 2008 da bibbiaedu.it in assets/data/bibbia/.

Uso (dalla radice del repository):
    python3 tools/importa_cei.py              # tutti i libri
    python3 tools/importa_cei.py lc gen       # solo alcuni libri (id di libri.json)

Il testo CEI è protetto da diritti: usare solo con l'autorizzazione della CEI.
Le note e i commenti di bibbiaedu.it NON vengono importati.
"""
import json, os, re, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from bs4 import BeautifulSoup

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'assets', 'data')
OUT = os.path.join(DATA, 'bibbia')
BASE = 'https://www.bibbiaedu.it/CEI2008/{t}/{b}/{c}/'
# Lettere ebraiche che aprono i versetti dei poemi alfabetici (Lamentazioni, Proverbi 31, Naum 1)
LETTERE = 'Alef|Bet|Ghimel|Dalet|He|Vau|Zain|Het|Tet|Iod|Caf|Lamed|Mem|Nun|Samec|Ain|Pe|Sade|Kof|Res|Sin|Tau'
# Parole attaccate alla lettera ebraica nella pagina di origine (Salmi 111 e 112)
REFUSI = [('AlefBeato', 'Alef Beato'), ('Bete nei', 'Bet e nei'), ('Daletle ', 'Dalet le ')]
UA = 'PaneEParola-import/1.0 (+https://centro-chiesa.it)'


def fetch(url, tries=6):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=120) as r:
                return r.read().decode('utf-8')
        except Exception as e:  # rete instabile: riprova con attesa crescente
            if i == tries - 1:
                raise
            time.sleep(15 * (i + 1))


def clean(text):
    text = text.replace('\xa0', ' ')
    return re.sub(r'\s+', ' ', text).strip()


def parse(html):
    soup = BeautifulSoup(html, 'html.parser')
    verses = []
    heading = None
    for span in soup.select('span.verse, span.verse_chapter_text'):
        if span.find_parent(class_='notes'):
            continue
        if 'verse_chapter_text' in span.get('class', []):
            # intestazioni di sezione, es. "TESTO GRECO" / "TESTO EBRAICO" in Ester
            h = clean(span.get_text(' '))
            if h:
                heading = h.capitalize()
            continue
        for n in span.select('.notes'):
            n.extract()
        num_el = span.find('button') or span.find('sup')
        num = clean(num_el.get_text()) if num_el else ''
        if num_el:
            num_el.extract()
        for c in span.find_all(string=lambda x: x.__class__.__name__ == 'Comment'):
            c.extract()
        for br in span.find_all('br'):
            br.replace_with(' ')
        text = clean(span.get_text(''))
        text = re.sub(r'\s+([,.;:!?])', r'\1', text)
        text = re.sub(r"(\w)' (?=\w)", r"\1'", text)  # apostrofo prima di una parola in corsivo
        text = re.sub(r"\b([Vv]a|[Dd]a|[Ff]a|[Ss]ta|[Dd]i|[Pp]o|[Bb]e|[Mm]o)'(?=\w)", r"\1' ", text)  # va' in, po' di: qui lo spazio resta
        text = re.sub(r'\b(%s) ?\d+ ?(?=\W?[^\W\d])' % LETTERE, r'\1 ', text)  # acrostici: "Bet 2Piange" -> "Bet Piange"
        text = re.sub(r"\b[EÈ]' ?(?=\w)", 'È ', text)
        for male, bene in REFUSI:
            text = text.replace(male, bene)
        if not text:
            continue
        if num:
            v = {'n': num, 't': text}
            if heading:
                v['titolo'] = heading
                heading = None
            verses.append(v)
        elif verses:  # continuazione dello stesso versetto (es. poesia su più righe)
            verses[-1]['t'] += ' ' + text
        else:
            verses.append({'n': '', 't': text})
    return verses


def job(args):
    testamento, book, cap = args
    key = '%s-%d' % (book['id'], cap)
    path = os.path.join(OUT, key + '.json')
    if os.path.exists(path):
        return key, 'skip', 0
    url = BASE.format(t=testamento, b=book['cei'], c=cap)
    verses = parse(fetch(url))
    if not verses:
        return key, 'EMPTY ' + url, 0
    with open(path, 'w', encoding='utf-8') as f:
        json.dump({'versetti': verses}, f, ensure_ascii=False, separators=(',', ':'))
    time.sleep(0.5)
    return key, 'ok', len(verses)


def main():
    os.makedirs(OUT, exist_ok=True)
    libri = json.load(open(os.path.join(DATA, 'libri.json'), encoding='utf-8'))
    only = set(sys.argv[1:])
    jobs = []
    for g in libri['gruppi']:
        for b in g['libri']:
            if only and b['id'] not in only:
                continue
            for c in range(1, b['capitoli'] + 1):
                jobs.append((g['testamento'], b, c))
    errors = []
    with ThreadPoolExecutor(max_workers=1) as ex:
        for i, (key, status, n) in enumerate(ex.map(lambda j: _safe(j), jobs), 1):
            if status not in ('ok', 'skip'):
                errors.append((key, status))
            print('%4d/%d %-10s %s %s' % (i, len(jobs), key, status, n or ''), flush=True)
    # indice dei capitoli disponibili
    keys = sorted(f[:-5] for f in os.listdir(OUT) if re.match(r'^[0-9a-z]+-\d+\.json$', f))
    with open(os.path.join(OUT, 'indice.json'), 'w', encoding='utf-8') as f:
        json.dump(keys, f, separators=(',', ':'))
    print('capitoli disponibili:', len(keys), '- errori:', len(errors))
    for e in errors:
        print('ERRORE', *e)


def _safe(j):
    try:
        return job(j)
    except Exception as e:
        return '%s-%d' % (j[1]['id'], j[2]), 'ERR %s' % e, 0


if __name__ == '__main__':
    main()
