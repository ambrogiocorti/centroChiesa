#!/usr/bin/env python3
"""Estrae il Rito della Messa (Ordinario) dal PDF del Messale Ambrosiano (II ed. 2024)
e lo salva in assets/data/messale/ordinario.json.

Uso:  python3 tools/importa_messale.py /percorso/messale.pdf

Il PDF non è nel repository. Nel PDF la pagina stampata N è la pagina PDF N+90.
Riconoscimento basato sullo stile tipografico del Messale:
  - rosso (#dc2c39) corpo 11      -> rubrica
  - nero semibold corpo 14/16      -> testo del celebrante (o di chi indica la rubrica)
  - nero semibold corpo 12         -> risposta del popolo
  - nero regular corpo 16          -> preghiera detta sottovoce
  - capolettera rosso >= 36 pt     -> inizio di un testo
  - righe con font 'gre*' o corpo 14.3 -> notazione gregoriana (saltate)
  - CP/CC/1C/2C rossi a margine    -> parti dei concelebranti
"""
import json
import re
import sys
from pathlib import Path

import pymupdf

RED = 0xDC2C39
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets' / 'data' / 'messale' / 'ordinario.json'

# (pagina PDF iniziale, finale) inclusi
RANGES = [(584, 681), (684, 721)]

# Le parti: titolo come appare (maiuscolo, righe unite) -> id, titolo, gruppo
PARTI = [
    ('RITI DI INTRODUZIONE', 'introduzione', 'Riti di introduzione', 'messa'),
    ('LITURGIA DELLA PAROLA', 'parola', 'Liturgia della Parola', 'messa'),
    ('LITURGIA EUCARISTICA', 'eucaristica', 'Liturgia eucaristica', 'messa'),
    ('PREGHIERA EUCARISTICA', 'prefazio', 'Preghiera eucaristica: dialogo e Santo', 'messa'),
    ('PREGHIERA EUCARISTICA I', 'pe1', 'Preghiera eucaristica I', 'pe'),
    ('PREGHIERA EUCARISTICA II', 'pe2', 'Preghiera eucaristica II', 'pe'),
    ('PREGHIERA EUCARISTICA III', 'pe3', 'Preghiera eucaristica III', 'pe'),
    ('PREGHIERA EUCARISTICA IV', 'pe4', 'Preghiera eucaristica IV', 'pe'),
    ('PREGHIERA EUCARISTICA V', 'pe5', 'Preghiera eucaristica V', 'pe'),
    ('PREGHIERA EUCARISTICA VI', 'pe6', 'Preghiera eucaristica VI', 'pe'),
    ('RITI DI COMUNIONE', 'comunione', 'Riti di comunione', 'messa'),
    ('RITI DI CONCLUSIONE', 'conclusione', 'Riti di conclusione', 'messa'),
    ('BENEDIZIONI SOLENNI', 'benedizioni', 'Benedizioni solenni', 'appendice'),
    ('RITO PER L’ASPERSIONE DOMENICALE DELL’ACQUA BENEDETTA', 'aspersione', 'Aspersione domenicale dell’acqua benedetta', 'appendice'),
    ('PREGHIERE EUCARISTICHE DELLA RICONCILIAZIONE', None, None, None),
    ('PREGHIERA EUCARISTICA DELLA RICONCILIAZIONE I', 'per1', 'Preghiera eucaristica della Riconciliazione I', 'pe'),
    ('PREGHIERA EUCARISTICA DELLA RICONCILIAZIONE II', 'per2', 'Preghiera eucaristica della Riconciliazione II', 'pe'),
    ('PREGHIERA EUCARISTICA PER LE MESSE PER VARIE NECESSITÀ', None, None, None),
    ('1. LA CHIESA IN CAMMINO VERSO L’UNITÀ', 'pvn1', 'Preghiera eucaristica per varie necessità 1: la Chiesa in cammino verso l’unità', 'pe'),
    ('2. DIO GUIDA LA SUA CHIESA SULLA VIA DELLA SALVEZZA', 'pvn2', 'Preghiera eucaristica per varie necessità 2: Dio guida la sua Chiesa', 'pe'),
    ('3. GESÙ VIA AL PADRE', 'pvn3', 'Preghiera eucaristica per varie necessità 3: Gesù via al Padre', 'pe'),
    ('4. GESÙ PASSÒ BENEFICANDO', 'pvn4', 'Preghiera eucaristica per varie necessità 4: Gesù passò beneficando', 'pe'),
]


# Rubriche in cui il soggetto non si ricava in automatico
RUB_OVERRIDE = [
    ('il diacono chiede la benedizione', 'diacono'),
    ('Per indicare la fine dell’Epistola', 'lettore'),
    ('Se non c’è il diacono', 'sacerdote'),
    ('da parte del sacerdote', 'sacerdote'),
    ('e tutti rispondono', 'tutti'),
]
# Testi detti da tutti anche se la rubrica non lo dice esplicitamente
TUTTI = ('Credo in', 'Io credo in', 'e per opera dello Spirito', 'Et incarnátus', 'il quale fu concepito',
         'Confesso a Dio', 'per mia colpa', 'E supplico', 'Gloria a Dio nell', 'Glória in excélsis')


# Testi in latino (versioni per il canto): la vista Fedele li nasconde
LATINO = re.compile(r'\b(Deum|Dómin\w*|Patrem|Sanctus|Pater noster|Glória|cælis?|Iesu|Spíritu|nobis|incarnátus)\b')


def norm(t):
    return re.sub(r'\s+', ' ', t.replace('\t', ' ')).strip()


def speaker_of(rubric):
    """Chi parla dopo una rubrica che termina con ':' (None se non si capisce)."""
    r = rubric.strip()
    if not r.endswith(':'):
        return None
    # ultima frase
    last = re.split(r'(?<=[.;])\s+', r)[-1].lower()
    if len(last) > 30 and not re.search(r'\b(dic|dett|rispond|acclam|prosegu|continu|cant|aggiung|soggiung|pronunc|conclud|invit|benedic|chied|proclam|preg)', last):
        return None
    if re.search(r'insieme con il popolo|insieme con il sacerdote|tutti insieme|tutti acclamano|^tutti', last):
        return 'tutti'
    last = re.sub(r'\b(al|verso il|ai|dal|del|con il|rivolto al|rivolto verso il) (popolo|fedeli|sacerdote|diacono)\b', '', last)
    keys = [
        (r'\bpopol|\bfedeli\b|assemblea', 'popolo'),
        (r'\btutti\b', 'tutti'),
        (r'\bdiacon', 'diacono'),
        (r'\blettor', 'lettore'),
        (r'\bsalmista|\bcantor', 'salmista'),
        (r'\bconcelebranti\b', 'concelebranti'),
        (r'\bsacerdot|\bvescov|\bpresident|\bcelebrante', 'sacerdote'),
        (r'\bministr', 'ministro'),
    ]
    best = None
    for rx, who in keys:
        m = re.search(rx, last)
        if m and (best is None or m.start() < best[0]):
            best = (m.start(), who)
    return best[1] if best else None


def line_info(line):
    spans = [s for s in line['spans'] if s['text'].strip()]
    if not spans:
        return None
    if any('gre' in s['font'].lower() for s in spans):
        return None
    s0 = spans[0]
    # una riga che comincia con un segno rosso (†, [, N.) ma prosegue in nero è testo
    if s0['color'] == RED and len(s0['text'].strip()) <= 3 and len(spans) > 1:
        blk_sp = [s for s in spans if s['color'] != RED and s['size'] >= 12]
        if blk_sp:
            s0 = blk_sp[0]
    size = round(s0['size'], 1)
    red = s0['color'] == RED
    font = s0['font'].replace('PlantinMTPro-', '')
    text = ''
    prev = None
    for sp in spans:
        tx = sp['text']
        if prev is not None and 'SC' in sp['font'] and text and not text.endswith(' ') and not tx.startswith((' ', ',', '.', ':', ';')):
            # parole in maiuscoletto: ogni parola è uno span; non separo il capolettera (P|rendete)
            if not (prev['size'] > sp['size'] + 2 and re.search(r'(^|\s)[A-ZÀ-Ü]$', text)):
                text += ' '
        text += tx
        prev = sp
    t = norm(text)
    y = line['bbox'][1]
    kind = None
    if size == 7.7 and 'SC' in font:
        return None  # testatina
    if not red and size == 11.0 and 'Semibold' in font and re.fullmatch(r'[0-9IVXLC]+', t):
        return None  # numero di pagina
    if 14.0 <= size <= 14.6 and font in ('Regular',):
        return None  # sillabe sotto le note
    if t.startswith('®'):
        return {'kind': 'resp', 'text': norm(re.sub(r'^®\.?', '', t)), 'y': y, 'y1': line['bbox'][3], 'size': 12.0, 'who': 'popolo'}
    if re.fullmatch(r'_+', t):
        kind = 'sep'
    elif red and size >= 36:
        kind = 'cap'
    elif size >= 47:
        kind = 'part'
    elif not red and size in (24.0, 29.5):
        kind = 'h2'
    elif red and size >= 23:
        kind = 'h3'
    elif red and size == 14.0 and font == 'Light':
        kind = 'marker'
    elif (red and size == 14.0 and font in ('Regular', 'Italic')) or (not red and size == 14.0 and font == 'Italic') or (red and size == 10.0 and 'Italic' in font):
        kind = 'h4'
    elif red and font.startswith('DEHONIANE') and t.startswith('®'):
        kind = 'resp'
        t = norm(t[1:])
    elif red and size >= 12 and re.match(r'^[a-z]\)', t):
        return {'kind': 'text', 'text': norm(t[2:]), 'y': y, 'label': t[:2], 'size': size}
    elif red and font.startswith('DEHONIANE') and t.startswith('©'):
        return {'kind': 'text', 'text': norm(t[1:]), 'y': y, 'size': size, 'who': 'sacerdote'}
    elif red and size == 16.0:
        kind = 'text'  # riga che comincia con [ o † dentro un testo
    elif red:
        kind = 'rub'
    elif size == 12.0 and 'Semibold' in font:
        kind = 'resp'
    elif size == 16.0 and font == 'Regular':
        kind = 'quiet'
    elif size == 11.0:
        kind = 'rub'  # parola nera dentro una rubrica (es. Kýrie eléison)
    else:
        kind = 'text'
    return {'kind': kind, 'text': t, 'y': y, 'y1': line['bbox'][3], 'size': size, 'raw': text}


def join_lines(lines, verse=True):
    out = ''
    for ln in lines:
        if not out:
            out = ln
        elif re.search(r'[A-Za-zÀ-ü]-$', out) and re.match(r'^[A-Za-zÀ-ü]', ln):
            out = out[:-1] + ln
        else:
            out += ('\n' if verse else ' ') + ln
    return out


def parse(pdf):
    doc = pymupdf.open(pdf)
    parts, cur = [], None
    blocks = []
    pending_cap = ''
    pending_cel = None
    speaker = None
    h2buf = []
    part_by_title = {p[0]: p for p in PARTI}

    def flush_h2():
        nonlocal cur, blocks, speaker
        if not h2buf:
            return
        title = norm(' '.join(h2buf)).upper()
        h2buf.clear()
        p = part_by_title.get(title)
        if not p:
            print('Titolo non riconosciuto:', title, file=sys.stderr)
            return
        if p[1] is None:
            cur = None
            return
        cur = {'id': p[1], 'titolo': p[2], 'gruppo': p[3], 'blocchi': []}
        parts.append(cur)
        blocks = cur['blocchi']
        speaker = None

    def add(kind, text, **kw):
        if cur is None:
            return
        b = {'k': kind, 't': text}
        b.update({k: v for k, v in kw.items() if v})
        blocks.append(b)

    fresh = [False]  # il soggetto viene dalla rubrica appena prima?
    minister = ['sacerdote']
    last = None  # ultimo blocco aperto: (kind, who, lines list, page block id)

    def close():
        nonlocal last, speaker
        if last is None:
            return
        k, who, lines, extra = last
        if k == 'r':
            rub = join_lines(lines, verse=False)
            add('r', rub)
            if rub.startswith('–'):
                last = None
                return
            w = next((v for k2, v in RUB_OVERRIDE if k2 in rub), None) or speaker_of(rub)
            fresh[0] = bool(w)
            if w:
                speaker = w
            elif not rub.rstrip().endswith(':'):
                speaker = None
        elif k == 'h':
            ht = join_lines(lines, verse=False)
            if norm(ht).upper() in part_by_title:
                last = None
                h2buf.append(ht)
                flush_h2()
                return
            add('h', ht)
            fresh[0] = False
        else:
            add('x', join_lines(lines), chi=who, **extra)
            fresh[0] = False
        last = None

    for a, b in RANGES:
        for pn in range(a - 1, b):
            page = doc[pn]
            infos = []
            for bi, blk in enumerate(page.get_text('dict')['blocks']):
                for ln in blk.get('lines', []):
                    inf = line_info(ln)
                    if inf:
                        inf['blk'] = (pn, bi)
                        infos.append(inf)
            # marcatori dei concelebranti: li attacco alla riga di testo alla stessa altezza
            markers = [i for i in infos if i['kind'] == 'marker']
            infos = [i for i in infos if i['kind'] != 'marker']
            for m in markers:
                caps = [i for i in infos if i['kind'] == 'cap' and i['y'] - 4 <= m['y'] <= i['y1']]
                if caps:
                    caps[0]['marker'] = m['text']
                    continue
                cands = [i for i in infos if i['kind'] in ('text', 'quiet', 'resp') and abs(i['y'] - m['y']) < 8]
                if cands:
                    min(cands, key=lambda i: abs(i['y'] - m['y']))['marker'] = m['text']
            for inf in infos:
                k, t = inf['kind'], inf['text']
                if k != 'h2' and h2buf:
                    flush_h2()
                if k == 'h2':
                    close()
                    h2buf.append(t)
                    continue
                if k == 'part':
                    continue
                if k == 'sep':
                    close()
                    add('sep', '')
                    continue
                if k == 'cap':
                    close()
                    pending_cap = t
                    pending_cel = inf.get('marker')
                    continue
                if k in ('h3', 'h4'):
                    if last and last[0] == 'h' and last[2]:
                        last[2].append(t)
                        continue
                    close()
                    last = ('h', None, [t], {})
                    # gli h si chiudono come rubriche speciali
                    continue
                if k == 'rub':
                    if last and last[0] == 'h':
                        close()
                    if last and last[0] == 'r':
                        prev = last[2][-1]
                        same_blk = last[3].get('blk') == inf['blk']
                        if same_blk or not re.search(r'[.:]$', prev):
                            last[2].append(t)
                            continue
                    close()
                    last = ('r', None, [t], {'blk': inf['blk']})
                    continue
                # testo
                if last and last[0] == 'h':
                    close()
                if last and last[0] == 'r':
                    close()
                style = {'resp': 'resp', 'quiet': 'quiet'}.get(k, 'big')
                if last and last[0] == 'x' and last[3].get('st') != style:
                    fresh[0] = False
                who = inf.get('who') or speaker or ('popolo' if k == 'resp' else 'sacerdote')
                if not inf.get('who') and not fresh[0] and who in ('popolo', 'tutti') and style != 'resp':
                    who = 'sacerdote'
                if who not in ('popolo', 'tutti'):
                    minister[0] = who
                force = False
                if (pending_cap + t).startswith(TUTTI) or (pending_cap + ' ' + t).startswith(TUTTI):
                    who, force = 'tutti', True
                elif not pending_cap and last and last[0] == 'x' and last[3].get('force') and last[3].get('st') == style:
                    who = last[1]
                t = re.sub(r'^[.,;:]\s+', '', t.replace('I1 ', 'Il '))
                if re.fullmatch(r'[.,;:]', t):
                    continue
                extra = {}
                if style == 'quiet':
                    extra['sv'] = True
                if inf.get('marker'):
                    extra['cel'] = inf['marker']
                if pending_cap and pending_cel:
                    extra['cel'] = pending_cel
                if inf.get('label'):
                    extra['lab'] = inf['label']
                if pending_cap:
                    t = pending_cap + (' ' if len(pending_cap) == 1 and pending_cap == 'O' and t[:1].isupper() else '') + t
                    pending_cap = ''
                    close()
                if last and last[0] == 'x' and last[1] == who and last[3].get('st') == style \
                        and not extra.get('lab') and (not extra.get('cel') or extra.get('cel') == last[3].get('cel')):
                    last[2].append(t)
                    continue
                close()
                ex = dict(extra)
                ex['st'] = style
                if force:
                    ex['force'] = True
                last = ('x', who, [t], ex)
            # fine pagina: i blocchi possono continuare alla pagina successiva
    close()
    flush_h2()
    # pulizia: 'st' -> stile solo se diverso da big; tolgo blk
    for p in parts:
        clean = []
        for bl in p['blocchi']:
            bl.pop('blk', None)
            bl.pop('force', None)
            if bl.get('st') == 'big':
                bl.pop('st')
            if bl['k'] == 'x' and LATINO.search(bl['t']):
                bl['lat'] = True
            if bl['k'] == 'x' and bl['t'].startswith('†'):
                bl['t'] = bl['t'].replace('\n', ' ')
            if bl['k'] == 'r':
                bl['t'] = re.sub(r'\s+([,.;:)])', r'\1', bl['t'])
            if bl['k'] == 'sep' and clean and clean[-1]['k'] == 'sep':
                continue
            clean.append(bl)
        prev = None
        for bl in clean:
            if bl['k'] != 'x':
                continue
            if bl.get('lat') and prev and not prev.get('lat'):
                bl['chi'] = prev['chi']
            if not bl.get('lat'):
                prev = bl
        p['blocchi'] = clean
    return parts


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    parts = parse(sys.argv[1])
    data = {
        'fonte': 'Messale Ambrosiano, II edizione 2024 (Arcidiocesi di Milano, ITL), Rito della Messa con il popolo e Appendice',
        'parti': parts,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding='utf-8')
    n = sum(len(p['blocchi']) for p in parts)
    print(f'{len(parts)} parti, {n} blocchi -> {OUT}')


if __name__ == '__main__':
    main()
