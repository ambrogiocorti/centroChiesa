#!/usr/bin/env python3
"""Estrae dal PDF del Messale Romano (terza edizione italiana, CEI 2020) tutti i formulari
di Messa (Proprio del Tempo, Proprio dei Santi, Comuni, Messe rituali, per varie necessità,
votive, dei defunti, Appendice) e li salva in assets/data/messale-romano/proprio/.

Uso:  python3 tools/importa_proprio_messale_romano.py /percorso/Messale-Romano.pdf

Uscita (stesso schema del Messale ambrosiano, assets/data/messale/proprio/):
  indice.json   {fonte, sezioni:[{id,titolo}], formulari:[{id,titolo,sotto?,sez,file,p,gruppo?,data?,grado?}]}
  <file>.json   {id: {titolo, sotto, data, grado, note, blocchi}}

Blocchi: {k:'h', t, rif}  titolo di sezione (Antifona d'ingresso, Colletta, Sulle offerte...)
         {k:'x', t, sz}   testo (sz 11 = antifona, 14 = orazione/prefazio)
         {k:'r', t}       rubrica (rosso)
Pagina del PDF = pagina stampata + 82.
"""
import json
import re
import sys
import unicodedata
from pathlib import Path

import pymupdf

sys.path.insert(0, str(Path(__file__).resolve().parent))
from importa_messale_romano import FIX, join, norm  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets' / 'data' / 'messale-romano' / 'proprio'
OFFSET = 82
BLACK = 0x231f20

# Pagine stampate (dall'Indice generale)
SEZIONI = [
    ('tempo', 'Proprio del Tempo', 1, 306),
    ('santi', 'Proprio dei Santi', 517, 692),
    ('comune', 'Comuni', 693, 759),
    ('rituali', 'Messe rituali', 760, 849),
    ('necessita', 'Messe e orazioni per varie necessità', 850, 919),
    ('votive', 'Messe votive', 920, 951),
    ('defunti', 'Messe dei defunti', 952, 987),
    ('appendice', 'Appendice: collette e orazioni alternative', 988, 1102),
]
SALTA = [(989, 994)]  # aspersione: già nel Rito della Messa (ordinario.json)
MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto',
        'settembre', 'ottobre', 'novembre', 'dicembre']
RX_DATA = re.compile(r'^(\d{1,2})\s+(' + '|'.join(MESI) + r')$', re.I)
GRADI = ('Solennità', 'Festa', 'Memoria', 'Memoria facoltativa')
EXTRA = str.maketrans({'ﬂ': 'fl', 'ﬁ': 'fi', '\u03a9': 'ff', '\u2126': 'ff'})


def fix(t):
    return t.translate(FIX).translate(EXTRA)


def slug(t):
    t = unicodedata.normalize('NFKD', t.lower().replace('’', ' '))
    t = ''.join(c for c in t if not unicodedata.combining(c))
    return re.sub(r'[^a-z0-9]+', '-', t).strip('-')[:60].strip('-')


def red(sp):
    return sp['color'] != BLACK


def line_info(line):
    """Riassume una riga: tipo, testo, misura."""
    spans = [s for s in line['spans'] if s['text'].strip()]
    if not spans:
        return None
    y = line['bbox'][1]
    x = line['bbox'][0]
    text = ''
    for s in line['spans']:
        f = s['font']
        t = fix(s['text'])
        if 'AppleSymbols' in f or 'Rotis' in f:
            if '^' in t or '✠' in t:
                text += ' ✠ '
            continue
        if red(s) and t.strip() == '^':
            text += ' ✠ '
            continue
        text += t
    text = text.replace('\t', ' ')
    if not text.strip():
        return None
    main = max(spans, key=lambda s: len(s['text'].strip()))
    size = round(main['size'], 1)
    sc = 'SmallCap' in main['font']
    reds = [s for s in spans if red(s) and s['text'].strip() not in ('★',)]
    any_red = bool(reds)
    all_red = all(red(s) or s['text'].strip() in ('',) or s['size'] < 11.5 and not red(s) and s['text'].strip().isdigit()
                  for s in spans)
    info = {'y': y, 'x': x, 't': text, 'size': size, 'sc': sc, 'red': red(main), 'any_red': any_red,
            'all_red': all_red}
    t = norm(text)
    if y < 45 and size <= 11.5:
        info['k'] = 'rh' if (sc and red(main)) else 'skip'
    elif red(main) and RX_DATA.match(t):
        info['k'] = 'data'
    elif not red(main) and sc and size >= 15.5:
        info['k'] = 'T'
    elif not red(main) and size >= 15.5 and abs(size - 16.0) < 0.5 and not sc:
        info['k'] = 'T2'      # seconda riga del titolo, in tondo (es. «vescovi e dottori della Chiesa»)
    elif red(main) and sc and size >= 13.5:
        info['k'] = 'h'
    elif red(main) and size >= 11.8 and t.startswith('Ant.'):
        info['k'] = 'h'
    elif red(main) and size >= 11.8 and re.fullmatch(r'[ABC]', t):
        info['k'] = 'abc'
    elif red(main) and size <= 9.5:
        info['k'] = 'rif'
    elif any_red and size <= 12.5:
        info['k'] = 'r'
    elif size >= 13.5:
        info['k'] = 'x'
        info['sz'] = 14
    else:
        info['k'] = 'x'
        info['sz'] = 11
    return info


def sezione_of(pp):
    for sid, _, a, b in SEZIONI:
        if a <= pp <= b:
            return sid
    return None


NUM = re.compile(r'^\d{1,2}\.\s*$')
SUB = re.compile(r'(Messa\b|Celebrazione della|Veglia Pasquale|Ingresso solenne)')
PARTE_RITO = re.compile(r'((Prima|Seconda|Terza|Quarta) parte\b|Commemorazione dell’ingresso|Accoglienza degli oli)')
WEEKDAY = re.compile(r'^(Lunedì|Martedì|Mercoledì|Giovedì|Venerdì|Sabato)$')
MOBILI = re.compile(r'Madre della Chiesa|Cuore immacolato')
ANT = {'Ant. d’ingresso': 'Antifona d’ingresso', 'Ant. alla comunione': 'Antifona alla comunione'}


def head_title(t):
    t = norm(t).rstrip(':').strip()
    for k, v in ANT.items():
        if t.startswith(k):
            return v + t[len(k):]
    return t


def parse(pdf):
    doc = pymupdf.open(pdf)
    forms = []
    cur = None
    state = {'parte': None, 'rh': None, 'data': None, 'main': None, 'sez': None, 'path': []}
    buf = {'k': None, 'lines': [], 'y': 0, 'sz': None}

    def flush():
        if cur is not None and buf['lines']:
            if buf['k'] == 'x':
                b = {'k': 'x', 't': join(buf['lines'], True), 'sz': buf['sz']}
                rif = buf.get('rif') or state.pop('rif', None)
                if rif:
                    b['rif'] = rif
                cur['blocchi'].append(b)
            elif buf['k'] == 'r':
                cur['blocchi'].append({'k': 'r', 't': norm(join(buf['lines'], False))})
            elif buf['k'] == 'note':
                cur['note'] = (cur.get('note', '') + ' ' + norm(join(buf['lines'], False))).strip()
        buf['k'], buf['lines'], buf['sz'] = None, [], None
        buf.pop('rif', None)

    def new_form(titolo, sotto=None):
        nonlocal cur
        flush()
        cur = {'titolo': titolo, 'sotto': sotto, 'sez': state['sez'], 'p': pp, 'blocchi': [],
               'gruppo': state['rh'] if state['sez'] in ('tempo', 'appendice') else state['parte'], 'parte': state['parte'],
               'rh': state['rh']}
        if state['data']:
            cur['data'] = state['data']
            state['data'] = None
            if state.pop('inh', None):
                cur['_inh'] = True
        forms.append(cur)

    for pp in range(SEZIONI[0][2], SEZIONI[-1][3] + 1):
        sez = sezione_of(pp)
        if sez is None or any(a <= pp <= b for a, b in SALTA):
            flush()
            cur = None if sez is None else cur
            continue
        if sez != state['sez']:
            flush()
            cur = None
            state.update({'sez': sez, 'parte': None, 'rh': None, 'main': None, 'path': []})
        page = doc[pp + OFFSET - 1]
        lines = []
        for b in page.get_text('dict')['blocks']:
            for ln in b.get('lines', []):
                i = line_info(ln)
                if i:
                    lines.append(i)
        lines.sort(key=lambda i: (round(i['y'] / 4), i['x']))
        merged = []
        for i in lines:   # titoli spezzati in più righe alla stessa altezza («VII» + «domenica»)
            if merged and i['k'] in ('T', 'T2') and merged[-1]['k'] in ('T', 'T2') and abs(i['y'] - merged[-1]['y']) < 8 and i['x'] > merged[-1]['x']:
                merged[-1]['t'] = merged[-1]['t'].rstrip() + ' ' + i['t'].lstrip()
                if i['k'] == 'T':
                    merged[-1]['k'] = 'T'
                continue
            merged.append(i)
 
        out = []   # titolo a margine su due righe, con il testo della colonna accanto in mezzo
        for i in merged:
            if i['k'] in ('T', 'T2') and (re.match(r'[a-zà-ü(]', norm(i['t'])) or True):
                prev = next((o for o in reversed(out) if o['k'] in ('T', 'T2') and abs(o['x'] - i['x']) < 8
                             and 0 < i['y'] - o['y'] < 25), None)
                if prev is not None and (re.match(r'[a-zà-ü(]', norm(i['t'])) or re.fullmatch(r'[IVXL]+', norm(prev['t']))):
                    prev['t'] = prev['t'].rstrip() + ' ' + i['t'].lstrip()
                    continue
            out.append(i)
        lines = out
        rh = [i for i in lines if i['k'] == 'rh']
        if rh:
            state['rh'] = norm(rh[0]['t'])
        prev_y = None
        for i in lines:
            k, t = i['k'], norm(i['t'])
            if k == 'skip':
                continue
            if k == 'rh':
                continue
            if k == 'data':
                if cur is not None and not cur['blocchi'] and (not cur.get('data') or cur.get('_inh')) and cur['p'] == pp and sez == 'santi' \
                        and buf['k'] is None and prev_y is not None and i['y'] > prev_y - 40:
                    cur['data'] = t.lower()
                    cur.pop('_inh', None)
                    if state['main'] is not None:
                        state['main'] = (state['main'][0], t.lower())
                else:
                    state['data'] = t.lower()
                continue
            if k == 'h' and sez == 'appendice' and i['size'] >= 17.5:
                flush()
                state['path'] = [x for x in state['path'] if x[0] < 2] + [(2, t)]
                cur = None
                prev_y = i['y']
                continue
            if k in ('T', 'T2'):
                size = i['size']
                if size >= 22 or (sez == 'santi' and size >= 19.5 and t.lower() in MESI):
                    flush()
                    state['parte'] = t
                    state['main'] = None
                    state['path'] = []
                    cur = None
                    prev_y = i['y']
                    continue
                cont = cur is not None and not cur['blocchi'] and buf['k'] is None and prev_y is not None \
                    and 0 <= i['y'] - prev_y < 30 and not NUM.match(t)
                if cont and (cur.get('_tsize') == size or re.match(r'[a-zà-ü(]', t)):
                    if k == 'T2' or re.match(r'[a-zà-ü]', t) and cur.get('_tsize') != size:
                        if sez in ('tempo', 'santi'):
                            cur['sotto'] = norm((cur.get('sotto') or '') + ' ' + t)
                        else:
                            cur['_path'][-1] = (cur['_path'][-1][0], norm(cur['_path'][-1][1] + ' ' + t))
                    else:
                        if sez in ('tempo', 'santi'):
                            cur['titolo'] = norm(cur['titolo'] + ' ' + t)
                            if state['main'] is not None and not cur.get('sotto'):
                                state['main'] = (cur['titolo'], state['main'][1])
                        else:
                            cur['_path'][-1] = (cur['_path'][-1][0], norm(cur['_path'][-1][1] + ' ' + t))
                    prev_y = i['y']
                    continue
                t = re.sub(r'^([IVXL]+)(?=(domenica|settimana))', r'\1 ', t).rstrip(':').strip()
                lastb = cur['blocchi'][-1] if cur is not None and cur['blocchi'] else None
                if lastb is not None and lastb['k'] == 'h' and lastb.get('lv') == 1 and buf['k'] is None \
                        and prev_y is not None and 0 <= i['y'] - prev_y < 30:
                    lastb['t'] = norm(lastb['t'] + ' ' + t)
                    prev_y = i['y']
                    continue
                if sez in ('tempo', 'santi'):
                    if PARTE_RITO.match(t) and cur is not None:
                        flush()
                        cur['blocchi'].append({'k': 'h', 't': t, 'lv': 1})
                        prev_y = i['y']
                        continue
                    if SUB.match(t) and state['main'] is not None:
                        main_t, main_data = state['main']
                        new_form(main_t, t)
                        if main_data and not cur.get('data'):
                            cur['data'] = main_data
                    elif NUM.match(t) and state['main'] is not None:
                        main_t, main_data = state['main']
                        new_form(main_t, 'formulario ' + t.strip('.'))
                        if main_data and not cur.get('data'):
                            cur['data'] = main_data
                    else:
                        if sez == 'santi' and not state['data'] and forms and forms[-1]['sez'] == 'santi' \
                                and pp - forms[-1]['p'] <= 1 and forms[-1].get('data') and not MOBILI.search(t):
                            state['data'] = forms[-1]['data']
                            state['inh'] = True
                        if sez == 'tempo' and WEEKDAY.match(t) and state['rh'] and 'settimana' in state['rh'].lower():
                            t = t + ' della ' + state['rh'][0].lower() + state['rh'][1:] if not state['rh'][0].isupper() or not re.match(r'[IVX]', state['rh']) else t + ' della ' + state['rh']
                        if sez == 'tempo' and re.fullmatch(r'[IVXL]+ domenica', t):
                            t += ' del Tempo Ordinario'
                        new_form(t)
                        state['main'] = (t, cur.get('data'))
                else:
                    lv = 4 if NUM.fullmatch(t) else (1 if size >= 19.5 else 2 if size >= 17 else 3)
                    if re.fullmatch(r'[A-H]\.', t):
                        lv = 3
                    path = [x for x in state['path'] if x[0] < lv]
                    path.append((lv, t))
                    state['path'] = path
                    new_form(t)
                    cur['_path'] = path
                cur['_tsize'] = size
                prev_y = i['y']
                continue
            if cur is None:
                continue
            if k == 'r' and not cur['blocchi'] and buf['k'] is None and t in GRADI and not cur.get('grado'):
                cur['grado'] = t
                continue
            if k == 'h':
                flush()
                ht = head_title(t)
                if cur['blocchi'] and cur['blocchi'][-1]['k'] == 'h' and not any(
                        b['k'] != 'h' for b in cur['blocchi'][-1:]) and i['y'] - (prev_y or 0) < 22 and not ht.startswith('Antifona'):
                    cur['blocchi'][-1]['t'] = norm(cur['blocchi'][-1]['t'] + ' ' + ht)
                else:
                    cur['blocchi'].append({'k': 'h', 't': ht})
                prev_y = i['y']
                continue
            if k == 'rif':
                tgt = cur['blocchi'][-1] if cur['blocchi'] else None
                if tgt is not None and tgt['k'] == 'h' and not tgt.get('rif') and buf['k'] is None:
                    tgt['rif'] = t
                elif buf['k'] == 'x' and not buf.get('rif') and len(buf['lines']) <= 1:
                    buf['rif'] = t
                else:
                    state['rif'] = t      # va al prossimo testo (antifone alternative, anni A B C)
                continue
            if k == 'abc':
                flush()
                cur['blocchi'].append({'k': 'r', 't': 'Anno ' + t})
                prev_y = i['y']
                continue
            # testo o rubrica: prima del primo titolo di sezione il testo nero è la notizia storica
            kind = k
            if k == 'x' and not any(b['k'] == 'h' for b in cur['blocchi']) and i.get('sz') == 11:
                kind = 'note'
            gap = prev_y is not None and i['y'] - prev_y > (26 if i.get('sz') == 14 else 19)
            if buf['k'] != kind or gap or (kind == 'x' and buf['sz'] != i.get('sz')):
                flush()
                buf['k'], buf['sz'] = kind, i.get('sz')
            buf['lines'].append(i['t'])
            prev_y = i['y']
        flush()
    return forms


def label(t):
    t = t.strip()
    if NUM.fullmatch(t):
        return 'formulario ' + t.strip('.').strip()
    if re.fullmatch(r'[A-H]\.', t):
        return 'formulario ' + t[0]
    return t


def strip_num(t):
    return re.sub(r'^([IVXL]+|\d{1,2}|[A-H])\.\s+', '', t)


def finish(forms):
    pend = None
    out = []
    for f in forms:
        f.pop('_tsize', None)
        f.pop('_inh', None)
        f.pop('rh', None) if f['sez'] != 'appendice' else None
        path = f.pop('_path', None)
        if path is not None:
            texts = [x[1] for x in path]
            if f['sez'] in ('necessita', 'votive'):
                l1 = [x[1] for x in path if x[0] == 1]
                rest = [x for x in path if x[0] > 1]
                if rest:
                    f['titolo'] = strip_num(rest[0][1])
                    f['sotto'] = ' · '.join(label(x[1]) for x in rest[1:]) or None
                else:
                    f['titolo'], f['sotto'] = strip_num(texts[0]), None
                f['gruppo'] = strip_num(l1[0]) if l1 and rest else None
            elif f['sez'] == 'appendice':
                f['titolo'] = strip_num(texts[0])
                f['sotto'] = ' · '.join(label(x) for x in texts[1:]) or None
                f['gruppo'] = None
            else:
                f['titolo'] = strip_num(texts[0])
                f['sotto'] = ' · '.join(label(x) for x in texts[1:]) or None
                f['gruppo'] = None
        f['titolo'] = norm(f['titolo'])
        bl = [b for b in f['blocchi'] if b.get('t', '').strip() or b['k'] == 'sep']
        while bl and bl[-1]['k'] == 'h':
            bl.pop()
        for b in bl:
            if b['k'] == 'r' and b['t'] in ('A', 'B', 'C'):
                b['t'] = 'Anno ' + b['t']
        if f['sez'] == 'tempo' and re.search(r'domenica', f['titolo'], re.I):
            f['gruppo'] = None
        # rubrica spezzata da un testo nero breve (es. «Si dice il Gloria.»): già nella stessa riga
        for b in bl:
            if b['k'] == 'h' and not b.get('lv'):
                b['t'] = re.sub(r'^\d+\.\s+', '', b['t'])   # «20. Colletta» (Settimana Santa, Veglia)
        f['blocchi'] = bl
        if not bl:
            # titolo con sola nota storica (es. Natività di san Giovanni Battista): la nota passa alle sue Messe
            if f.get('note'):
                pend = f
            continue
        if pend is not None and f['titolo'] == pend['titolo'] and not f.get('note'):
            f['note'] = pend['note']
            for k in ('data', 'grado'):
                if not f.get(k) and pend.get(k):
                    f[k] = pend[k]
        elif pend is not None and f['titolo'] != pend['titolo']:
            pend = None
        out.append(f)
    return out


def disambigua(forms):
    seen = {}
    for f in forms:
        base = slug(f['titolo'] + (' ' + f['sotto'] if f.get('sotto') else ''))
        if f.get('data'):
            base = slug(f['data']) + '-' + base
        base = (f['sez'][0] + '-' + base)[:70].strip('-')
        n = seen.get(base, 0) + 1
        seen[base] = n
        f['id'] = base if n == 1 else f'{base}-{n}'


def file_of(f):
    if f['sez'] == 'tempo':
        p = slug(f.get('parte') or 'tempo')
        return 'tempo-' + (p.replace('tempo-di-', '').replace('tempo-', '') or 'altro')
    if f['sez'] == 'santi':
        m = (f.get('data') or '').split(' ')[-1]
        return 'santi-' + (m if m in MESI else 'altri')
    return f['sez']


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    forms = finish(parse(sys.argv[1]))
    disambigua(forms)
    files, indice = {}, []
    for f in forms:
        fn = file_of(f)
        e = {'id': f['id'], 'titolo': f['titolo'], 'sez': f['sez'], 'file': fn, 'p': f['p']}
        f.pop('rh', None)
        for k in ('sotto', 'gruppo', 'data', 'grado'):
            if f.get(k):
                e[k] = f[k]
        indice.append(e)
        files.setdefault(fn, {})[f['id']] = {k: f[k] for k in ('titolo', 'sotto', 'data', 'grado', 'note', 'blocchi') if f.get(k)}
    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob('*.json'):
        old.unlink()
    for fn, d in files.items():
        (OUT / f'{fn}.json').write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    data = {'fonte': 'Messale Romano, terza edizione italiana (CEI 2020)',
            'sezioni': [{'id': s, 'titolo': t} for s, t, _, _ in SEZIONI],
            'formulari': indice}
    (OUT / 'indice.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    size = sum(p.stat().st_size for p in OUT.glob('*.json'))
    print(f'{len(indice)} formulari in {len(files)} file ({size // 1024} KB) -> {OUT}')


if __name__ == '__main__':
    main()
