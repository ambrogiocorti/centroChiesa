#!/usr/bin/env python3
"""Estrae dal PDF del Messale Ambrosiano (II ed. 2024) tutti i formulari di Messa
(Proprio del tempo, Proprio dei santi, Comune, Messe rituali, votive, per varie
necessità, dei defunti) e li salva in assets/data/messale/proprio/.

Uso:  python3 tools/importa_proprio_messale.py /percorso/messale.pdf

Uscita:
  assets/data/messale/proprio/indice.json   elenco dei formulari (id, titolo, sezione, gruppo, data, grado, pagina, file)
  assets/data/messale/proprio/<file>.json   {id: {titolo, sotto, data, grado, note, blocchi}}

Blocchi: {k:'h', t, rif}  titolo di sezione (ALL'INGRESSO, SUI DONI, ...)
         {k:'x', t, sz}   testo (sz 12 = antifona, 14 = orazione/prefazio, 16 = testo maggiore)
         {k:'r', t}       rubrica (rosso)
         {k:'sep'}        separatore
Il numero di pagina stampato viene letto dal piè di pagina di ogni pagina del PDF.
"""
import json
import re
import sys
import unicodedata
from pathlib import Path

import pymupdf

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets' / 'data' / 'messale' / 'proprio'

# Pagine stampate (dall'Indice generale): sezione -> (prima, ultima)
SEZIONI = [
    ('tempo', 'Proprio del tempo', 1, 492),
    ('santi', 'Proprio dei santi', 633, 968),
    ('comune', 'Comune dei santi', 969, 1064),
    ('rituali', 'Messe rituali', 1065, 1192),
    ('votive', 'Messe votive', 1193, 1236),
    ('necessita', 'Messe e orazioni per varie necessità', 1237, 1392),
    ('defunti', 'Messe dei defunti', 1393, 1452),
]
MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto',
        'settembre', 'ottobre', 'novembre', 'dicembre']
RX_DATA = re.compile(r'^(?:lo stesso giorno\s+)?(\d{1,2})\s+(' + '|'.join(MESI) + r')$', re.I)
GRADI = ('SOLENNITÀ', 'FESTA', 'MEMORIA', 'MEMORIA FACOLTATIVA', 'FESTA DEL SIGNORE')


def norm(t):
    return re.sub(r'\s+', ' ', t.replace('\t', ' ')).strip()


def slug(t):
    t = unicodedata.normalize('NFKD', t.lower())
    t = ''.join(c for c in t if not unicodedata.combining(c))
    t = re.sub(r'[^a-z0-9]+', '-', t).strip('-')
    return t[:60].strip('-')


SMALL = {'di', 'del', 'della', 'dello', 'dei', 'delle', 'degli', 'e', 'ed', 'nella', 'nel', 'nei', 'a', 'al', 'alla',
         'ai', 'in', 'per', 'dopo', 'con', 'da', 'dal', 'dalla', 'il', 'la', 'le', 'lo', 'gli', 'o', 'tra', 'fra',
         'sul', 'sulla', 'che', 'de', 'des', 'du', 'van', 'von', 'all’', 'dell’', 'nell’', 'd’', 'sull’', 'l’'}
PROPRI = {'avvento', 'natale', 'epifania', 'quaresima', 'pasqua', 'pentecoste', 'signore', 'gesù', 'cristo',
          'maria', 'dio', 'dedicazione', 'duomo', 'milano', 'martirio', 'san', 'santo', 'santa', 'giovanni',
          'precursore', 'albis', 'depositis', 'ottava', 'autentica', 'palme', 'ascensione', 'trinità', 'giuseppe',
          'incarnazione', 'famiglia', 'battesimo', 'circoncisione', 'risurrezione', 'veglia', 'chiesa', 'spirito',
          'vergine', 'beata', 'verbo', 'sapienza', 'cena', 'passione', 'deposizione', 'pasquale', 'ambrosiani',
          'universo', 're', 'messia', 'abramo', 'samaritana', 'lazzaro', 'cieco', 'traditione', 'symboli',
          'cuore', 'corpo', 'sangue', 'sacratissimo', 'santissimo', 'santissima', 'exceptáto', 'accolto', 'papa',
          'pietro', 'paolo', 'carlo', 'borromeo', 'ambrogio', 'stefano', 'innocenti', 'croce', 'eucaristia', 'trinità'}
ROMAN = re.compile(r'^(i|ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii|xiii|xiv|xv|xvi|xvii)$')


def _cap(w):
    # Sant’ambrogio -> Sant’Ambrogio
    return re.sub(r'(^|[’\'«“(-])(\w)', lambda m: m.group(1) + m.group(2).upper(), w)


def smart_case(t, names=False):
    """Toglie il tutto maiuscolo. names=True: ogni parola maiuscola (nomi dei santi)."""
    words = t.lower().split(' ')
    out = []
    for i, w in enumerate(words):
        nxt = words[i + 1] if i + 1 < len(words) else ''
        core = w.strip('«»“”()",.;:')
        if ROMAN.match(core) and (core != 'i' or i == 0 or nxt in ('domenica', 'settimana', 'feria', 'giorno', 'papa', 'di')
                                  or (i > 0 and words[i - 1] in ('della', 'dopo', 'damaso', 'clemente', 'martino', 'silvestro'))):
            out.append(w.upper())
        elif i == 0:
            out.append(_cap(w))
        elif w in SMALL or re.match(r'^(dell|nell|all|sull|dall|d|l)’$', w):
            out.append(w)
        elif names or core in PROPRI or re.sub(r'^\w+’', '', core) in PROPRI:
            out.append(_cap(w) if names or core in PROPRI else re.sub(r'’(\w)', lambda m: '’' + m.group(1).upper(), w))
        else:
            out.append(w)
    return ' '.join(out)


def mixed_case(t, names):
    """Converte solo le parole tutte maiuscole: «SAN GIOSAFAT vescovo» -> «San Giosafat, vescovo»."""
    t = norm(t)
    words = t.split(' ')
    caps = [is_caps(w) and len(re.sub(r'[^A-Za-zÀ-ÿ]', '', w)) > 0 for w in words]
    if all(caps):
        return smart_case(t, names)
    out, run = [], []
    def flush_run(first):
        if run:
            conv = smart_case(' '.join(run), names)
            if not first and not names:
                conv = conv[0].lower() + conv[1:] if not ROMAN.match(run[0].lower()) and run[0].lower() not in PROPRI else conv
            if not first and names and run[0] in ('E', 'ED', 'DI', 'DA', 'DE'):
                conv = conv[0].lower() + conv[1:]
            out.append(conv)
            run.clear()
    for w, c in zip(words, caps):
        if c and not (len(w) == 1 and w in 'E' and not run and out and False):
            run.append(w)
        else:
            flush_run(not out)
            out.append(w)
    flush_run(not out)
    s = ' '.join(out)
    if names:
        s = re.sub(r'^((?:\S+ )*?\S*[A-ZÀ-Ü][^ ]*) ((?:vescov|presbiter|diacon|vergin|martir|abate|papa|religios|monac|eremit|dottor|apostol|evangelist|re |regin|laic|sacerdot|fondat|patron|sposo|mart)\S*.*)$', lambda m: m.group(1) + (', ' if ' E ' not in t and ' e Compagni' not in m.group(1) else ' ') + m.group(2), s, count=1)
    return s


def is_caps(t):
    letters = re.sub(r'[^A-Za-zÀ-ÿĘ]', '', t)
    return bool(letters) and letters == letters.upper()


def printed_page(page):
    for b in page.get_text('dict')['blocks']:
        for l in b.get('lines', []):
            if l['bbox'][1] < 770:
                continue
            for s in l['spans']:
                t = s['text'].strip()
                if s['color'] == 0 and abs(s['size'] - 11) < 0.2 and re.fullmatch(r'\d{1,4}', t):
                    return int(t)
    return None


def line_info(line):
    spans = [s for s in line['spans'] if s['text'].strip()]
    if not spans:
        return None
    if any('gre' in s['font'].lower() for s in spans):
        return None
    if line['bbox'][1] > 770:
        return None  # piè di pagina (numero e testatina)
    red = lambda s: s['color'] != 0
    black = [s for s in spans if not red(s)]
    # carattere guida: il primo nero di testo se la riga comincia con un segno rosso breve
    s0 = spans[0]
    if red(s0) and len(s0['text'].strip()) <= 4 and black and len(spans) > 1:
        s0 = black[0]
    size = round(max(s['size'] for s in spans if s['font'] == s0['font'] or s is s0), 1)
    size = round(s0['size'], 1)
    font = s0['font'].replace('PlantinMTPro-', '')
    text, prev = '', None
    for sp in spans:
        tx = sp['text']
        if prev is not None and text and not text.endswith(' ') and not tx.startswith(' ') and sp['bbox'][0] - prev['bbox'][2] > 1.5 \
                and re.search(r'\w$', text) and re.match(r'\w', tx) and 'SC' not in sp['font']:
            text += ' '
        if prev is not None and 'SC' in sp['font'] and text and not text.endswith(' ') and not tx.startswith((' ', ',', '.', ':', ';')):
            if not (prev['size'] > sp['size'] + 2 and re.search(r'(^|\s)[A-ZÀ-Ü]$', text)):
                text += ' '
        text += tx
        prev = sp
    t = norm(text)
    if not t:
        return None
    if 14.2 <= size <= 14.5 and font == 'Regular':
        return None  # sillabe sotto le note
    info = {'t': t, 'size': size, 'red': red(s0), 'font': font, 'y': line['bbox'][1], 'x': line['bbox'][0]}
    # titolo di sezione con riferimento biblico rosso più piccolo nella stessa riga
    if red(s0) and abs(size - 12) < 0.2 and 'Semibold' in font:
        head = norm(''.join(s['text'] for s in spans if 'Semibold' in s['font'] and abs(s['size'] - 12) < 0.2 and red(s)))
        rif = norm(''.join(s['text'] for s in spans if s['size'] < 11.5))
        info['head'], info['rif'] = head, rif
    return info


def classify(i):
    t, size, red, font = i['t'], i['size'], i['red'], i['font']
    if re.fullmatch(r'_+', t):
        return 'sep'
    if red and size >= 36 and len(t) <= 2:
        return 'cap'
    if size >= 40:
        return 'part'
    if red and size in (29.5,) or (red and size == 24.0):
        return 'group'
    if red and 15.5 <= size < 16.5 and is_caps(t) and len(t) > 12:
        return 'title'
    if red and 13.5 <= size < 14.5 and re.match(r'^[A-H]\.\s*[A-ZÀ-Ü’\' ]{6,}$', t):
        return 'variant'
    if 16.5 <= size < 36:
        if len(re.sub(r'[^A-Za-zÀ-ÿ0-9]', '', t)) <= 2 and not re.search(r'\d', t):
            return None
        return 'title'
    if red and RX_DATA.match(t) and (size >= 11.3 or t.lower().startswith('lo stesso')):
        return 'date'
    if red and t in GRADI or (red and size >= 11.3 and t.upper() == t and t.split(' ')[0] in ('SOLENNITÀ', 'FESTA', 'MEMORIA')):
        return 'grado'
    if 'head' in i and i['head'] and i['head'] == i['head'].upper() and re.search(r'[A-Z]', i['head']):
        return 'head'
    if red and 'Semibold' in font and 12 <= size < 13.5 and t == t.upper() and re.search(r'[A-Z]{3}', t):
        return 'head'
    if red and size >= 15:
        return 'subtitle'
    if not red and size == 16.0 and 'Semibold' in font:
        return 'text'
    if red:
        return 'rub'
    if not red and font == 'Regular' and size < 13:
        return 'rub'  # numeri e parole in tondo nero dentro una rubrica
    if size <= 11.0 or ('Italic' in font and size <= 12):
        return 'note' if 'Italic' in font else 'rub'
    if not red and 'Italic' in font and size >= 14:
        return 'subtitle'
    return 'text'


def join_lines(lines):
    out = ''
    for ln in lines:
        if not out:
            out = ln
        elif re.search(r'[A-Za-zÀ-ü]-$', out) and re.match(r'^[a-zà-ü]', ln):
            out = out[:-1] + ln
        else:
            out += '\n' + ln
    return out


def join_prose(lines):
    out = ''
    for ln in lines:
        if not out:
            out = ln
        elif re.search(r'[A-Za-zÀ-ü]-$', out) and re.match(r'^[a-zà-ü]', ln):
            out = out[:-1] + ln
        else:
            out += ' ' + ln
    return out


def sezione_of(pp):
    for sid, lab, a, b in SEZIONI:
        if a <= pp <= b:
            return sid
    return None


def parse(pdf):
    doc = pymupdf.open(pdf)
    forms, cur = [], None
    group = {s[0]: None for s in SEZIONI}
    pend = {}          # data/grado/note letti prima del titolo
    buf = None         # blocco di testo/rubrica in costruzione
    cap = ''
    last_kind = None
    title_open = False

    def flush():
        nonlocal buf
        if buf and cur is not None:
            if buf['k'] == 'x':
                b = {'k': 'x', 't': join_lines(buf['lines']), 'sz': buf['sz']}
            else:
                b = {'k': buf['k'], 't': join_prose(buf['lines'])}
            if b['t']:
                cur['blocchi'].append(b)
        buf = None

    for pno in range(len(doc)):
        page = doc[pno]
        pp = printed_page(page)
        if pp is None:
            continue
        sez = sezione_of(pp)
        if sez is None:
            flush()
            cur = None
            continue
        for b in page.get_text('dict')['blocks']:
            for l in b.get('lines', []):
                i = line_info(l)
                if not i:
                    continue
                k = classify(i)
                t = i['t']
                if k is None:
                    continue
                prev_kind, last_kind = last_kind, k
                if k == 'variant':
                    flush()
                    if cur is not None and cur['blocchi']:
                        base = cur.get('base') or cur['raw']
                        cur = {'raw': list(base), 'base': list(base), 'sez': sez, 'gruppo': group[sez], 'pagina': pp,
                               'blocchi': [], 'sotto': re.sub(r'^[A-Z]\.\s*', '', t)}
                        forms.append(cur)
                    elif cur is not None:
                        cur['sotto'] = re.sub(r'^[A-Z]\.\s*', '', t)
                    title_open = False
                    continue
                if k == 'part':
                    continue
                if k == 'group':
                    flush()
                    group[sez] = (group[sez] + ' ' + t) if prev_kind == 'group' else t
                    title_open = False
                    continue
                if k == 'date':
                    flush()
                    if cur is not None and not cur['blocchi'] and title_open and not cur.get('data'):
                        cur['data'] = re.sub(r'^lo stesso giorno\s+', '', t.lower())
                    else:
                        pend = {'data': re.sub(r'^lo stesso giorno\s+', '', t.lower())}
                        title_open = False
                    continue
                if k == 'title':
                    flush()
                    if title_open and cur is not None and not cur['blocchi'] and not cur.get('sotto'):
                        cur['raw'].append(t)
                    else:
                        cur = {'raw': [t], 'sez': sez, 'gruppo': group[sez], 'pagina': pp, 'blocchi': []}
                        cur.update(pend)
                        pend = {}
                        forms.append(cur)
                        title_open = True
                    continue
                if k == 'grado' and cur is not None and not cur['blocchi']:
                    cur['grado'] = t.capitalize().replace('signore', 'Signore')
                    continue
                if k == 'note' and (pend.get('data') or (title_open and cur is not None and not cur['blocchi'])) and not 'Comune' in t:
                    # «A Milano, nella basilica di ...» sopra o sotto il titolo
                    if pend.get('data') and not title_open:
                        pend['luogo'] = t
                    else:
                        cur['luogo'] = (cur.get('luogo', '') + ' ' + t).strip()
                    continue
                if k == 'subtitle' and cur is not None and not cur['blocchi'] and title_open:
                    cur['sotto'] = (cur.get('sotto', '') + ' ' + t).strip()
                    continue
                if cur is None:
                    continue
                title_open = False
                if k == 'cap':
                    flush()
                    cap = t
                    continue
                if k == 'head':
                    flush()
                    h = {'k': 'h', 't': i.get('head') or t}
                    if i.get('rif'):
                        h['rif'] = i['rif']
                    cur['blocchi'].append(h)
                    continue
                if k == 'sep':
                    flush()
                    if cur['blocchi'] and cur['blocchi'][-1]['k'] != 'sep':
                        cur['blocchi'].append({'k': 'sep'})
                    continue
                if k == 'subtitle':
                    flush()
                    cur['blocchi'].append({'k': 'h', 't': t, 'sub': 1})
                    continue
                if k == 'rub' and not buf and cur['blocchi'] and cur['blocchi'][-1]['k'] == 'h' and 'rif' not in cur['blocchi'][-1] \
                        and len(t) < 45 and re.search(r'\d', t) and re.match(r'^(Cf\. )?[1-3]?[A-Z][a-z]{0,3}\b', t):
                    cur['blocchi'][-1]['rif'] = t
                    continue
                if k in ('rub', 'note'):
                    if buf and buf['k'] == 'r' and not re.search(r'[.:]$', buf['lines'][-1]):
                        buf['lines'].append(t)
                    else:
                        flush()
                        buf = {'k': 'r', 'lines': [t]}
                    continue
                # testo
                sz = 12 if i['size'] < 13 else 16 if i['size'] >= 15.5 else 14
                if cap:
                    flush()
                    t = (cap + (' ' if cap in ('O', 'È', 'È ') or cap.endswith(' ') else '') + t).replace('  ', ' ')
                    t = norm(t)
                    cap = ''
                    buf = {'k': 'x', 'lines': [t], 'sz': sz}
                elif buf and buf['k'] == 'x' and buf['sz'] == sz:
                    buf['lines'].append(t)
                else:
                    flush()
                    buf = {'k': 'x', 'lines': [t], 'sz': sz}
    flush()
    return forms


def finish(forms):
    out, seen, prev = [], {}, None
    for f in forms:
        raw0 = f.pop('raw')
        had_num = any(re.fullmatch(r'\d+\.?', x) or re.match(r'^\d\s', x) for x in raw0)
        raw = [re.sub(r'^\d+\.?\s+', '', x) for x in raw0 if not re.fullmatch(r'\d+\.?', x)]
        names = f['sez'] == 'santi' or bool(f.get('data')) and f['sez'] == 'tempo' and re.match(r'(SANT|SAN |SANTO|SANTI)', raw[0] if raw else '')
        tit = [x for x in raw if is_caps(x.split(' ')[0])]
        low = [x for x in raw if x not in tit]
        # «I DOMENICA DI AVVENTO / LA VENUTA DEL SIGNORE», «DOMENICA DELLA SAMARITANA / II DI QUARESIMA»
        if len(tit) > 1 and re.match(r'^[IVX]+ DOMENICA DI (AVVENTO|QUARESIMA)$', tit[0]):
            low = [smart_case(' '.join(tit[1:]))] + low
            tit = tit[:1]
        elif len(tit) > 1 and re.match(r'^[IVX]+ DI (QUARESIMA|PASQUA|AVVENTO)$', tit[-1]):
            low = [smart_case(tit[-1])] + low
            tit = tit[:-1]
        grp = f.get('gruppo') and (smart_case(f['gruppo']) if is_caps(f['gruppo']) else f['gruppo'])
        if not tit and had_num and grp and (not prev or prev.get('gruppo') != grp):
            titolo = grp
        elif not tit and prev and had_num:
            titolo = prev['titolo']
        elif not tit:
            titolo, low = norm(' '.join(low)), []
        else:
            titolo = mixed_case(' '.join(tit), names)
        if low:
            if names and f['sez'] == 'santi':
                titolo += ', ' + norm(' '.join(low))
            else:
                f['sotto'] = norm(' '.join(low) + ' ' + f.get('sotto', ''))
        mnum = re.match(r'^(\d+)\.?(\s|$)', raw0[0]) if raw0 else None
        titolo = re.sub(r'\s+\d$', '', titolo)
        titolo = re.sub(r'^\d+\.?\s+', '', titolo)
        titolo = re.sub(r'^[IVX]+\.\s+(\w)', lambda m: m.group(1).upper(), titolo)
        if mnum:
            f['n'] = int(mnum.group(1))
        if f['sez'] in ('comune', 'votive'):
            f.pop('gruppo', None)
        if f.get('sotto'):
            f['sotto'] = re.sub(r'^\d+\s+', '', f['sotto'])
        if f['sez'] == 'santi' and not f.get('data') and prev and prev['sez'] == 'santi':
            f['data'] = prev.get('data')
        if f.get('gruppo'):
            f['gruppo'] = smart_case(f['gruppo']) if is_caps(f['gruppo']) else f['gruppo']
        firsts = [b for b in f['blocchi'][:3] if b['k'] != 'r']
        if firsts and firsts[0]['k'] == 'h' and firsts[0].get('sub') and not f.get('sotto'):
            f['sotto'] = firsts[0]['t']
            f['blocchi'].remove(firsts[0])
        if not f['blocchi'] and not f.get('data'):
            continue  # titolo di raggruppamento senza testo (es. «Ferie del tempo di Natale»)
        ms = re.search(r'\s+([IVX]+) di (quaresima|pasqua)$', titolo, re.I)
        if ms and f['sez'] == 'tempo':
            f['sotto'] = norm(ms.group(1).upper() + ' di ' + ms.group(2).capitalize() + ' ' + f.get('sotto', ''))
            titolo = titolo[:ms.start()]
        mg = re.search(r'\s+(solennità|festa)( del Signore)?(?=\s|$)', titolo, re.I)
        if mg:
            f.setdefault('grado', mg.group(0).strip().capitalize().replace('signore', 'Signore'))
            titolo = norm(titolo[:mg.start()] + ' ' + titolo[mg.end():])
        f['titolo'] = titolo
        if f.get('sotto'):
            f['sotto'] = mixed_case(f['sotto'], False)
            f['sotto'] = f['sotto'][0].upper() + f['sotto'][1:]
        base = f['sez'] + '-' + (slug(f['data']) + '-' if f.get('data') else '') + slug(titolo + ' ' + f.get('sotto', ''))
        n = seen.get(base, 0) + 1
        seen[base] = n
        f['id'] = base if n == 1 else base + '-' + str(n)
        out.append(f)
        prev = f
    return out


def disambigua(forms):
    from collections import defaultdict
    groups = defaultdict(list)
    for f in forms:
        groups[(f['titolo'], f.get('sotto', ''), f.get('data', ''))].append(f)
    for fs in groups.values():
        if len(fs) > 1:
            intro = [f for f in fs if not any(b['k'] == 'x' for b in f['blocchi'])]
            for f in intro:
                f['sotto'] = (f['sotto'] + ' – ' if f.get('sotto') else '') + 'indicazioni'
            fs = [f for f in fs if f not in intro]
            for i, f in enumerate(fs if len(fs) > 1 else [], 1):
                tag = 'formulario ' + str(f.get('n') or i)
                f['sotto'] = (f['sotto'] + ' – ' + tag) if f.get('sotto') else tag.capitalize()
    return forms


def file_of(f):
    if f['sez'] in ('tempo', 'santi'):
        g = f.get('gruppo') or 'altro'
        if f['sez'] == 'santi' and f.get('data'):
            g = f['data'].split(' ')[1]
        return f['sez'] + '-' + slug(g)
    return f['sez']


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    forms = disambigua(finish(parse(sys.argv[1])))
    OUT.mkdir(parents=True, exist_ok=True)
    for p in OUT.glob('*.json'):
        p.unlink()
    files, index = {}, []
    for f in forms:
        fn = file_of(f)
        files.setdefault(fn, {})[f['id']] = {k: v for k, v in f.items() if k not in ('id', 'sez', 'gruppo', 'pagina') and v}
        e = {'id': f['id'], 'titolo': f['titolo'], 'sez': f['sez'], 'file': fn, 'p': f['pagina']}
        for k in ('gruppo', 'data', 'grado', 'sotto', 'n'):
            if f.get(k):
                e[k] = f[k]
        index.append(e)
    for fn, d in files.items():
        (OUT / (fn + '.json')).write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    meta = {
        'fonte': 'Messale Ambrosiano, II edizione (2024)',
        'sezioni': [{'id': s[0], 'titolo': s[1]} for s in SEZIONI],
        'formulari': index,
    }
    (OUT / 'indice.json').write_text(json.dumps(meta, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(len(index), 'formulari in', len(files), 'file')


if __name__ == '__main__':
    main()
