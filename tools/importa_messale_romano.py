#!/usr/bin/env python3
"""Estrae il Rito della Messa dal PDF del Messale Romano (terza edizione italiana, CEI 2020)
e lo salva in assets/data/messale-romano/ordinario.json, con lo stesso schema
dell'Ordinario ambrosiano (tools/importa_messale.py), più l'elenco dei prefazi.

Uso:  python3 tools/importa_messale_romano.py /percorso/Messale-Romano.pdf

Il PDF non è nel repository. Nel PDF la pagina stampata N è la pagina PDF N+82.
Riconoscimento basato sullo stile tipografico:
  - rosso (#c41230)                   -> rubrica (le parole nere corpo 11 dentro la rubrica restano rubrica)
  - nero RequiemText Roman 16.7/14.7  -> testo (16.7 = prima formula, 14.7 = formule alternative)
  - nero corpo 13 dopo «Il popolo risponde:» -> risposta
  - nero RequiemFine                  -> preghiera detta sottovoce
  - nero Roman 21.5                   -> parole della consacrazione
  - maiuscoletto nero 18 / rosso 15   -> titoli (prefazi, «I formulario:», «Natale del Signore e Ottava»)
  - simboli * ** + (AppleSymbols)     -> segni per il canto (tolti); ^ rosso -> ✠
Alcuni caratteri dei font del PDF hanno una codifica particolare (π=t, ±=N, ∏=T, ı=1, Ω=ff):
vengono corretti in fix().
"""
import json
import re
import sys
from pathlib import Path

import pymupdf

sys.path.insert(0, str(Path(__file__).resolve().parent))
from importa_messale import speaker_of, LATINO  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets' / 'data' / 'messale-romano' / 'ordinario.json'
OFFSET = 82
BLACK = 0x231F20

# (pagina PDF iniziale, finale) inclusi -> parte
PARTI = [
    (391, 401, 'introduzione', 'Riti di introduzione', 'messa'),
    (402, 406, 'parola', 'Liturgia della Parola', 'messa'),
    (407, 408, 'eucaristica', 'Liturgia eucaristica', 'messa'),
    (409, 409, 'prefazio', 'Preghiera eucaristica: dialogo del prefazio e Santo', 'messa'),
    (410, 492, 'prefazi', 'Prefazi', 'prefazi'),
    (494, 504, 'pe1', 'Preghiera eucaristica I (Canone romano)', 'pe'),
    (505, 512, 'pe2', 'Preghiera eucaristica II', 'pe'),
    (513, 519, 'pe3', 'Preghiera eucaristica III', 'pe'),
    (520, 525, 'pe4', 'Preghiera eucaristica IV', 'pe'),
    (526, 532, 'comunione', 'Riti di comunione', 'messa'),
    (533, 536, 'conclusione', 'Riti di conclusione', 'messa'),
    (537, 560, 'benedizioni', 'Benedizioni solenni e orazioni sul popolo', 'appendice'),
    (1071, 1076, 'aspersione', 'Benedizione e aspersione dell’acqua', 'appendice'),
    (571, 574, 'per1', 'Preghiera eucaristica della Riconciliazione I', 'pe'),
    (575, 578, 'per2', 'Preghiera eucaristica della Riconciliazione II', 'pe'),
    (580, 583, 'pvn1', 'Preghiera eucaristica per varie necessità I: la Chiesa in cammino verso l’unità', 'pe'),
    (584, 587, 'pvn2', 'Preghiera eucaristica per varie necessità II: Dio guida la sua Chiesa', 'pe'),
    (588, 591, 'pvn3', 'Preghiera eucaristica per varie necessità III: Gesù via al Padre', 'pe'),
    (592, 596, 'pvn4', 'Preghiera eucaristica per varie necessità IV: Gesù passò beneficando', 'pe'),
]

RUB_OVERRIDE = [
    ('chiede la benedizione, dicendo sottovoce', 'diacono'),
    ('Se non c’è il diacono', 'sacerdote'),
    ('il lettore acclama', 'lettore'),
    ('Il diacono si fa il segno della croce e risponde', 'diacono'),
    ('Il diacono o il sacerdote', 'sacerdote'),
    ('il diacono o il sacerdote acclama', 'sacerdote'),
    ('Il diacono, o il sacerdote, versa nel calice', 'sacerdote'),
    ('insieme al popolo', 'tutti'),
    ('assoluzione del sacerdote', 'sacerdote'),
    ('Tutti rispondono', 'popolo'),
    ('Il comunicando risponde', 'popolo'),
    ('sul popolo, continua', 'sacerdote'),
    ('seguenti antifone', 'tutti'),
    ('R/.', 'popolo'),
    ('Il popolo acclama', 'popolo'),
]
TUTTI = ('Credo in un solo Dio', 'Io credo in Dio', 'Confesso a Dio', 'per mia colpa', 'E supplico',
         'Gloria a Dio nell', 'Glória in excélsis', 'Padre nostro che sei', 'Pater noster', 'Santo, Santo, Santo',
         'Sanctus, Sanctus', 'Agnello di Dio', 'Agnus Dei', 'O Signore, non sono degno', 'Credo in unum Deum', 'Credo in Deum')

FIX = str.maketrans({'π': 't', '±': 'N', '∏': 'T', 'ı': '1', '\u03a9': 'ff', '\u2126': 'ff', '≈': 'ffi', '√': 'ffl', '≠': 'N',
                     '\xad': '\u00ad'})
CEL = re.compile(r'((CP|CC|[1-4]C)\s*)+')


def fix(t):
    return t.translate(FIX)


def norm(t):
    return re.sub(r'\s+', ' ', t.replace('\t', ' ')).strip()


def join(lines, verse):
    out = ''
    for ln in lines:
        ln = ln.strip()
        if not ln:
            continue
        if not out:
            out = ln
        elif out.endswith('\u00ad'):
            out = out[:-1] + ln
        elif re.search(r'[A-Za-zÀ-ü]-$', out) and re.match(r'^[a-zà-ü]', ln):
            out = out[:-1] + ln
        else:
            out += ('\n' if verse else ' ') + ln
    return out.replace('\u00ad', '')


def seg_kind(sp):
    f, size, red = sp['font'], round(sp['size'], 1), sp['color'] != BLACK
    if 'AppleSymbols' in f or 'Rotis' in f:
        return 'sym'
    if red:
        if 'SmallCap' in f and size >= 14.5 and len(sp['text'].strip()) > 4:
            return 'h'
        return 'r'
    if 'SmallCap' in f and size >= 16.9:
        return 'H'          # titolo di parte o di prefazio
    if 'SmallCap' in f and 14.5 <= size < 17.5 and sp['text'].strip() and len(sp['text'].strip()) > 2:
        return 'h'
    if 'Italic' in f and size >= 12.5:
        return 'sub'
    if 'Fine' in f:
        return 'quiet'
    if size <= 11.5:
        return 'rk'        # nero piccolo dentro una rubrica
    if abs(size - 13.0) < 0.3:
        return 'resp'
    if size >= 20:
        return 'cons'
    return 'x'


def line_segments(line):
    """Divide una riga in tratti omogenei (rubrica, testo, titolo...)."""
    segs = []
    kinds = {seg_kind(sp) for sp in line['spans'] if sp['text'].strip()}
    solo_nero_piccolo = kinds == {'rk'}   # riga tutta nera in corpo piccolo: antifone dell'aspersione
    for sp in line['spans']:
        tx = fix(sp['text'])
        if not tx.strip() and not segs:
            continue
        k = seg_kind(sp)
        if k == 'rk' and solo_nero_piccolo:
            k = 'x'
        if k == 'sym':
            if '^' in tx or '✠' in tx:
                k, tx = (segs[-1][0] if segs else 'x'), ' ✠ '
            else:
                continue
        if k == 'r' and tx.strip() == '^':
            k, tx = (segs[-1][0] if segs and segs[-1][0] != 'r' else 'x'), ' ✠ '
        if k == 'rk':
            k = 'r'
        size = round(sp['size'], 1)
        if segs and (segs[-1][0] == k or (k in ('x', 'quiet', 'cons', 'resp') and not tx.strip())):
            segs[-1][1] += tx
            continue
        segs.append([k, tx, size])
    # titolo spezzato in più tratti (numero in altro font, iniziale in tondo): un solo titolo
    if any(k == 'h' for k, _, _ in segs) and all(k == 'h' or len(tx.strip()) <= 4 for k, tx, _ in segs):
        return [['h', ''.join(tx for _, tx, _ in segs), max(sz for _, _, sz in segs)]]
    # segni rossi brevi dentro il testo ([, ], N., ✠): restano nel testo
    out = []
    for i, (k, tx, size) in enumerate(segs):
        if k == 'r' and len(tx.strip()) <= 6 and any(s[0] in ('x', 'quiet', 'cons') for s in segs):
            if out and out[-1][0] in ('x', 'quiet', 'cons'):
                out[-1][1] += tx
                continue
            nxt = next((s for s in segs[i + 1:] if s[0] in ('x', 'quiet', 'cons')), None)
            if nxt is not None:
                nxt[1] = tx + nxt[1]
                continue
        if out and out[-1][0] == k:
            out[-1][1] += tx
        else:
            out.append([k, tx, size])
    return [s for s in out if s[1].strip()]


def parse(pdf):
    doc = pymupdf.open(pdf)
    parts, prefazi = [], []
    for a, b, pid, titolo, gruppo in PARTI:
        part = {'id': pid, 'titolo': titolo, 'gruppo': gruppo, 'blocchi': []}
        blocks = part['blocchi']
        state = {'speaker': None, 'fresh': False, 'last': None, 'force': None}

        def close():
            last = state['last']
            if not last:
                return
            k, who, lines, ex = last
            state['last'] = None
            if k == 'r':
                rub = norm(join(lines, False))
                if not rub:
                    return
                blocks.append({'k': 'r', 't': rub})
                if rub.startswith('–'):
                    return
                w = next((v for k2, v in RUB_OVERRIDE if k2 in rub), None) or speaker_of(rub)
                if w or rub.rstrip().endswith(':'):
                    state['force'] = None
                state['fresh'] = bool(w)
                if w:
                    state['speaker'] = w
                elif not rub.rstrip().endswith(':'):
                    state['speaker'] = None
            elif k in ('h', 'H'):
                t = norm(' '.join(lines))
                b2 = {'k': 'h', 't': t}
                if k == 'H':
                    b2['lv'] = 1
                blocks.append(b2)
                state['fresh'] = False
            elif k == 'sub':
                blocks.append({'k': 'h', 't': norm(' '.join(lines)), 'sub': 1})
            else:
                t = join(lines, True)
                t = re.sub(r'[ \t]+', ' ', t)
                t = re.sub(r' *\n *', '\n', t).strip()
                t = re.sub(r'\s+([,.;:])', r'\1', t)
                if not t:
                    return
                bl = {'k': 'x', 't': t, 'chi': who}
                bl.update({kk: vv for kk, vv in ex.items() if vv})
                blocks.append(bl)
                state['fresh'] = False

        def add_text(kind, tx, size):
            style = {'resp': 'resp', 'quiet': 'quiet', 'cons': 'cons'}.get(kind, 'big')
            alt = kind == 'x' and size < 15.5
            sp = state['speaker']
            last = state['last']
            fresh = state['fresh'] and not (last and last[0] == 'x' and last[3].get('st') != style)
            who = sp or ('popolo' if kind == 'resp' else 'sacerdote')
            if kind != 'resp' and who in ('popolo',) and not fresh:
                who = 'sacerdote'
            if tx.strip().startswith(TUTTI):
                who = 'tutti'
                state['force'] = 'tutti'
            elif state['force'] and kind != 'resp':
                who = state['force']
            if last and last[0] == 'x' and last[3].get('st') == style and last[1] == who and bool(last[3].get('alt')) == alt:
                last[2].append(tx)
                return
            close()
            ex = {'st': style}
            if style == 'quiet':
                ex['sv'] = True
            if alt:
                ex['alt'] = True
            state['last'] = ['x', who, [tx], ex]

        for pn in range(a, b + 1):
            page = doc[pn]
            for blk in page.get_text('dict')['blocks']:
                for ln in blk.get('lines', []):
                    y = ln['bbox'][1]
                    segs = line_segments(ln)
                    if not segs:
                        continue
                    # testatine e numeri di pagina in alto (i titoli di parte maiuscoletto 20 sono anch'essi in alto)
                    if y < 45 and not (segs[0][0] == 'H' and segs[0][2] >= 19.5):
                        continue
                    if y < 60 and segs[0][0] == 'H' and segs[0][2] >= 19.5:
                        continue  # titolo della parte: lo dà PARTI
                    # riferimenti biblici rossi a destra (corpo 9)
                    if len(segs) == 1 and segs[0][0] == 'r' and segs[0][2] <= 9.5:
                        tgt = state['last'] if state['last'] and state['last'][0] == 'x' else None
                        if tgt:
                            tgt[3]['rif'] = norm(segs[0][1])
                        elif blocks and blocks[-1]['k'] == 'x':
                            blocks[-1]['rif'] = norm(segs[0][1])
                        continue
                    for k, tx, size in segs:
                        if k == 'r' and CEL.fullmatch(tx.strip()):
                            continue  # sigle dei concelebranti (CP, CC...): non le riporto
                        if k == 'r':
                            tx = CEL.sub('', tx) if CEL.match(tx.strip()) else tx
                        tx = tx.replace('()', '').replace('( )', '')
                        if not tx.strip():
                            continue
                        if k in ('h', 'H', 'sub'):
                            last = state['last']
                            if last and last[0] == k:
                                last[2].append(tx)
                            else:
                                close()
                                state['last'] = [k, None, [tx], {}]
                            continue
                        if k == 'r':
                            last = state['last']
                            if last and last[0] == 'r':
                                prev = last[2][-1].rstrip()
                                if not re.search(r'[.:]$', prev) or prev.endswith('\u00ad'):
                                    last[2].append(tx)
                                    continue
                            close()
                            state['last'] = ['r', None, [tx], {}]
                            continue
                        if state['last'] and state['last'][0] != 'x':
                            close()
                        add_text(k, tx, size)
        close()
        # pulizia
        clean = []
        for bl in blocks:
            if bl['k'] == 'x':
                if bl.get('st') in ('big', None):
                    bl.pop('st', None)
                if LATINO.search(bl['t']) or re.search(r'\b(Dóminus|Deus|caelis|nóbis|excélsis)\b', bl['t']):
                    bl['lat'] = True
            clean.append(bl)
        prev = None
        for bl in clean:
            if bl['k'] != 'x':
                continue
            if bl.get('lat') and prev and not prev.get('lat'):
                bl['chi'] = prev['chi']
            if not bl.get('lat'):
                prev = bl
        part['blocchi'] = clean
        if pid == 'prefazi':
            prefazi = split_prefazi(clean)
            continue
        parts.append(part)
    return parts, prefazi


def split_prefazi(blocks):
    """I prefazi: ogni titolo di livello 1 (Prefazio dell’Avvento I) apre un prefazio."""
    out, cur = [], None
    for bl in blocks:
        if bl['k'] == 'h' and bl.get('lv') == 1 and bl['t'].startswith('Prefazio'):
            t = re.sub(r'\*$', '', bl['t']).strip()
            cur = {'id': 'pf-' + re.sub(r'[^a-z0-9]+', '-', t.lower().replace('’', ' ')).strip('-'), 'titolo': t, 'blocchi': []}
            out.append(cur)
            continue
        if bl['k'] == 'h' and bl.get('lv') == 1 and cur is not None and not cur['blocchi']:
            cur['titolo'] = norm(cur['titolo'] + ' ' + bl['t'])
            cur['id'] = 'pf-' + re.sub(r'[^a-z0-9]+', '-', cur['titolo'].lower().replace('’', ' ')).strip('-')
            continue
        if bl['k'] == 'h' and bl.get('sub') and cur is not None and not cur.get('sotto'):
            cur['sotto'] = bl['t']
            continue
        if cur is not None:
            cur['blocchi'].append(bl)
    return out


def rifinisci(blocchi):
    """Correzioni dopo l'analisi riga per riga:
    - una risposta (st resp) è sempre dell'assemblea, non del sacerdote;
    - nelle litanie (invocazione / R/. / risposta) l'invocazione successiva torna a chi la guidava;
    - 'Oppure:' introduce un'alternativa dello stesso ministro (alt); senza 'Oppure' alt non serve;
    - dopo 'Il popolo risponde:' il testo è la risposta (st resp)."""
    prev_rub = ''
    last_x = None      # ultimo blocco di testo
    leader = None      # chi guidava l'ultima invocazione
    for b in blocchi:
        if b['k'] == 'r':
            prev_rub = b['t'].strip()
            continue
        if b['k'] != 'x':
            prev_rub, last_x = '', None
            continue
        oppure = prev_rub.lower().startswith('oppure')
        if re.match(r'(Antifona|Inno)\b', prev_rub):
            b['chi'] = 'tutti'
        if b['t'].startswith('V/.'):
            b['t'] = b['t'][3:].strip()
        if b['t'].startswith('R/.') and 'V/.' not in b['t']:
            b['t'] = b['t'][3:].strip()
            b['chi'], b['st'] = 'popolo', 'resp'
        if b.get('st') == 'resp' and b.get('chi') in ('sacerdote', 'diacono'):
            b['chi'] = 'popolo'
        if b.get('st') != 'resp' and last_x is not None and last_x.get('st') == 'resp' \
                and b.get('chi') in ('popolo', 'tutti') and prev_rub in ('', 'R/.') and leader:
            b['chi'] = leader
        if oppure and last_x is not None and 'R/.' not in b['t']:
            if last_x.get('st') == 'resp' and leader and not b['t'].startswith(TUTTI):
                b['chi'] = leader
                b.pop('st', None)
            else:
                b['chi'] = last_x.get('chi', b.get('chi'))
        if oppure or (prev_rub == '' and b.get('alt') and last_x is not None and last_x.get('alt')):
            b['alt'] = True
        else:
            b.pop('alt', None)
        if re.search(r'rispond|acclamazione|prosegue acclamando|popolo conclude', prev_rub) \
                and b.get('chi') in ('popolo', 'tutti') and not oppure and not b['t'].startswith(TUTTI):
            b['st'] = 'resp'
            b['chi'] = 'popolo'
        if b.get('st') != 'resp':
            leader = b.get('chi')
        last_x = b
        prev_rub = ''
    return blocchi


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    parts, prefazi = parse(sys.argv[1])
    for p in parts + prefazi:   # rubrica con una parola nera in mezzo: «Seguono le Invocazioni Kýrie, eléison, se non...»
        bl, out = p['blocchi'], []
        for b in bl:
            if b['k'] == 'r' and re.match(r'[,;a-z]', b['t']) and len(out) >= 2 and out[-1]['k'] == 'x' \
                    and len(out[-1]['t']) < 40 and out[-2]['k'] == 'r':
                x = out.pop()
                out[-1]['t'] = norm(out[-1]['t'] + ' ' + x['t'] + b['t'])
                continue
            out.append(b)
        p['blocchi'] = out
    # le invocazioni alternative dell'atto penitenziale (pp. 313-317) vanno in appendice
    intro = next(p for p in parts if p['id'] == 'introduzione')
    bl = intro['blocchi']
    a = next(i for i, b in enumerate(bl) if b['k'] == 'r' and b['t'].startswith('Si possono utilizzare anche le altre invocazioni'))
    z = next(i for i, b in enumerate(bl) if b['k'] == 'r' and b['t'].startswith('Seguono le Invocazioni'))
    inv = {'id': 'invocazioni', 'titolo': 'Altre invocazioni per l’atto penitenziale', 'gruppo': 'appendice', 'blocchi': bl[a + 1:z]}
    intro['blocchi'] = bl[:a + 1] + bl[z:]
    parts.append(inv)
    for p in parts + prefazi:
        rifinisci(p['blocchi'])
    for p in parts + prefazi:   # «R/.» da solo: la risposta è già segnata come tale
        p['blocchi'] = [b for b in p['blocchi'] if not (b['k'] == 'r' and b['t'].strip() in ('R/.', 'V/.'))]
    for p in parts:   # i titoli grandi ripetono il titolo della parte
        p['blocchi'] = [b for b in p['blocchi'] if not (b['k'] == 'h' and (b.get('lv') == 1 or b['t'] == 'o Canone Romano'))]
    data = {
        'fonte': 'Messale Romano, terza edizione italiana (CEI 2020), Rito della Messa con il popolo e Appendice',
        'parti': parts,
        'prefazi': prefazi,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding='utf-8')
    n = sum(len(p['blocchi']) for p in parts)
    print(f'{len(parts)} parti, {n} blocchi, {len(prefazi)} prefazi -> {OUT}')


if __name__ == '__main__':
    main()
