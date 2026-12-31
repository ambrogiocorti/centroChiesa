#!/usr/bin/env python3
"""Importa la liturgia del giorno (Messa e santo) dal sito della CEI.

Uso (dalla radice del repository):
    python3 tools/importa_liturgia.py                  # da oggi per i prossimi 40 giorni
    python3 tools/importa_liturgia.py 2026-12-01 60    # da una data per N giorni

Scrive assets/data/liturgia/AAAA-MM-GG.json. I testi liturgici CEI sono
protetti da diritti: usare solo con l'autorizzazione della CEI.
"""
import datetime, json, os, re, sys, time, urllib.request
from bs4 import BeautifulSoup, NavigableString

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'data', 'liturgia')
MESSA = 'https://www.chiesacattolica.it/liturgia-del-giorno/?data-liturgia={d}'
SANTO = 'https://www.chiesacattolica.it/santo-del-giorno/?data-liturgia={d}'
UA = 'PaneEParola-import/1.0 (+https://centro-chiesa.it)'


def fetch(url, tries=5):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=90) as r:
                return r.read().decode('utf-8')
        except Exception:
            if i == tries - 1:
                raise
            time.sleep(10 * (i + 1))


def clean(s):
    return re.sub(r'[ \t\xa0]+', ' ', s).strip()


def to_text(el):
    """Testo con a capo per <br> e righe vuote tra i paragrafi."""
    for br in el.find_all('br'):
        br.replace_with('\n')
    paras = el.find_all('p')
    blocks = []
    leaves = [p for p in paras if not p.find('p')] or [el]
    for p in leaves:
        lines = [clean(l) for l in p.get_text('').split('\n')]
        txt = '\n'.join(l for l in lines if l is not None).strip('\n')
        txt = re.sub(r'\n{3,}', '\n\n', txt)
        if txt.strip():
            blocks.append(txt.strip())
    return '\n\n'.join(blocks)


def parse_messa(html):
    s = BeautifulSoup(html, 'html.parser')
    main = s.find(id='cci_documenti_main_content')
    if not main:
        return None
    title = main.find(class_='cci_content_single_title')
    color = main.find(class_='cci-colore-liturgico')
    out = {
        'titolo': clean(title.get_text(' ')) if title else '',
        'colore': clean(color.find('span').get_text()).lower() if color and color.find('span') else '',
        'sezioni': [],
        'altre_messe': []  # formulari alternativi (es. memorie facoltative)
    }
    groups = {}
    for box in main.select('.cci-liturgia-giorno-dettagli-content'):
        coll = box.find_parent('div', class_='collapse')
        if coll is not None:
            key = id(coll)
            if key not in groups:
                h3 = coll.find_previous_sibling('h3')
                c = coll.find(class_='cci-colore-liturgico')
                groups[key] = {'titolo': clean(h3.get_text(' ')) if h3 else '',
                               'colore': clean(c.find('span').get_text()).lower() if c and c.find('span') else '',
                               'sezioni': []}
                out['altre_messe'].append(groups[key])
            target = groups[key]['sezioni']
        else:
            target = out['sezioni']
        h = box.find(class_='cci-liturgia-giorno-section-title')
        sec = {'titolo': clean(h.get_text(' ')) if h else ''}
        sub = box.find(class_='cci-liturgia-giorno-section-subtitle')
        if sub:
            sec['sottotitolo'] = clean(sub.get_text(' '))
        ver = box.find(class_='cci-liturgia-giorno-section-versetto')
        if ver:
            sec['intro'] = clean(ver.get_text(' '))
        content = box.find(class_='cci-liturgia-giorno-section-content')
        if not content:
            continue
        link = content.select_one('.bibbiaedu-linked a')
        if link and sec['titolo'] not in ('Antifona', 'Antifona alla comunione', 'Acclamazione al Vangelo'):
            sec['rif'] = clean(link.get_text(' '))
            # riga introduttiva prima del riferimento, es. "Dal libro della Genesi"
            first_p = content.find('p')
            span = link.find_parent(class_='bibbiaedu-linked')
            intro = ''
            for node in span.previous_siblings:
                intro = (node if isinstance(node, NavigableString) else node.get_text('')) + intro
            intro = clean(intro.replace('\n', ' '))
            if intro:
                sec['intro'] = intro
            for node in list(span.previous_siblings):
                node.extract()
            # il riferimento può essere spezzato in più link (es. "Ef 1,3-6.11-12"): fino al primo a capo
            rif = ''
            node = span
            while node is not None and not (getattr(node, 'name', None) == 'br' or (isinstance(node, NavigableString) and '\n' in node)):
                nxt = node.next_sibling
                rif += node if isinstance(node, NavigableString) else node.get_text('')
                node.extract()
                node = nxt
            rif = re.sub(r'\s+', '', rif)
            sec['rif'] = re.sub(r'^(\d?[A-Za-z]+)', r'\1 ', rif) if rif else sec['rif']
        text = to_text(content).strip()
        text = re.sub(r'^[\s.]+', '', text)
        # A volte la pagina non ha il link al riferimento, che resta in testo semplice:
        # «Dal libro del profeta Isaìa / Is 55,1-11 / testo»
        if 'rif' not in sec and sec['titolo'] in ('Prima Lettura', 'Seconda Lettura', 'Vangelo'):
            m = re.match(r'(D[^\n]{5,150})\n+(\d? ?[A-Z][a-z]{1,4} ?\d+,[\da-z.,;–-]+)\n+', text)
            if m:
                sec['intro'] = m.group(1).strip()
                sec['rif'] = re.sub(r'^(\d?) ?([A-Za-z]+) ?', r'\1\2 ', m.group(2))
                text = text[m.end():]
        sec['testo'] = text
        if not sec['titolo']:
            sec['rubrica'] = True  # indicazione come "Si dice il Credo."
        if text:
            target.append(sec)
    if not out['sezioni'] and out['altre_messe']:
        first = out['altre_messe'].pop(0)
        out['sezioni'] = first['sezioni']
        out['colore'] = out['colore'] or first['colore']
    if not out['altre_messe']:
        del out['altre_messe']
    return out


def parse_santo(html):
    s = BeautifulSoup(html, 'html.parser')
    h = s.find(class_='santo_del_giorno_h')
    if not h:
        return None
    grado = s.find(class_='cci-santo-del-giorno-provenienza')
    marti = s.find(class_='cci-santo-del-giorno-fonte-container')
    altri = [clean(x.get_text(' ')) for x in s.select('.cci-santo-del-giorno-accordion-nome')]
    return {
        'nome': clean(h.get_text(' ')),
        'grado': clean(grado.get_text(' ')) if grado else '',
        'martirologio': clean(marti.get_text(' ')) if marti else '',
        'altri': [a for a in altri if a]
    }


def import_day(day):
    d = day.strftime('%Y%m%d')
    path = os.path.join(OUT, day.isoformat() + '.json')
    if os.path.exists(path):
        if (day - datetime.date.today()).days > 3:
            return 'già presente'
        with open(path, encoding='utf-8') as f:
            if json.load(f).get('manuale'):
                return 'modificato a mano dal pannello admin, non sovrascritto'
    data = {'data': day.isoformat()}
    data.update(parse_messa(fetch(MESSA.format(d=d))) or {})
    santo = parse_santo(fetch(SANTO.format(d=d)))
    if santo:
        data['santo'] = santo
    data['fonte'] = 'Liturgia del giorno e Santo del giorno – chiesacattolica.it (CEI)'
    if not data.get('sezioni'):
        raise RuntimeError('nessuna sezione trovata')
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    return len(data['sezioni'])


def pota(oggi, tieni=14):
    """Toglie i giorni più vecchi di `tieni` giorni, come per la Liturgia delle Ore."""
    limite = (oggi - datetime.timedelta(days=tieni)).isoformat()
    for f in os.listdir(OUT):
        if re.match(r'^\d{4}-\d{2}-\d{2}\.json$', f) and f[:-5] < limite:
            os.remove(os.path.join(OUT, f))


def main():
    os.makedirs(OUT, exist_ok=True)
    start = datetime.date.fromisoformat(sys.argv[1]) if len(sys.argv) > 1 else datetime.date.today()
    days = int(sys.argv[2]) if len(sys.argv) > 2 else 40
    errors = 0
    for i in range(days):
        day = start + datetime.timedelta(days=i)
        try:
            n = import_day(day)
            print(day, 'ok', n, flush=True)
        except Exception as e:
            errors += 1
            print(day, 'ERRORE', e, flush=True)
        time.sleep(1)
    pota(datetime.date.today())
    # indice delle date disponibili
    dates = sorted(f[:-5] for f in os.listdir(OUT) if re.match(r'^\d{4}-\d{2}-\d{2}\.json$', f))
    with open(os.path.join(OUT, 'indice.json'), 'w', encoding='utf-8') as f:
        json.dump(dates, f)
    print('date disponibili:', len(dates), '- errori:', errors)
    sys.exit(1 if errors == days else 0)


if __name__ == '__main__':
    main()
