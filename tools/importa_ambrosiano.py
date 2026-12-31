#!/usr/bin/env python3
"""Importa le letture e i testi della Messa ambrosiana da chiesadimilano.it.

Uso:  python3 tools/importa_ambrosiano.py [AAAA-MM-GG] [giorni]
      (predefinito: oggi e i 40 giorni successivi)

Il calendario delle letture (https://www.chiesadimilano.it/letture-rito-ambrosiano)
elenca per ogni giorno il link alla pagina con i testi. Per ogni giorno scrive
assets/data/liturgia/ambrosiano/AAAA-MM-GG.json con lo stesso formato del rito romano:
{data, titolo, fonte, url, sezioni: [{titolo, rif, sottotitolo, testo, alternativa}]}
e aggiorna indice.json. Richiede beautifulsoup4.
"""
import datetime as dt
import json
import os
import re
import sys
import time
import urllib.request

from bs4 import BeautifulSoup, NavigableString

BASE = 'https://www.chiesadimilano.it'
INDEX_URL = BASE + '/letture-rito-ambrosiano'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'data', 'liturgia', 'ambrosiano')
UA = {'User-Agent': 'Mozilla/5.0 (compatible; PaneEParolaLiturgia/1.0)'}
MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto',
        'settembre', 'ottobre', 'novembre', 'dicembre']
TITOLI = {'LETTURA': 'Lettura', 'SALMO': 'Salmo', 'EPISTOLA': 'Epistola', 'VANGELO': 'Vangelo',
          'LETTURA VIGILIARE': 'Lettura vigiliare'}
LIBRI = {}
try:
    _l = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'data', 'libri.json'), encoding='utf-8'))
    for _g in _l['gruppi']:
        for _b in _g['libri']:
            LIBRI[_b['nome'].upper()] = _b.get('cei') or _b['nome']
except OSError:
    pass
SOLO_NUMERI = re.compile(r"^\d+,\s?\d")
RIF = re.compile(r"^(Sal|[1-3]?\s?[A-Z][a-zà-ù]{0,3})\s?\d+([,\s(]|$)")


def fetch(url, tries=5):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read().decode('utf-8', 'replace')
        except Exception as e:  # noqa: BLE001
            if i == tries - 1:
                raise
            print('  riprovo', url, e, file=sys.stderr)
            time.sleep(5 * (i + 1))


def calendario():
    """Mappa data ISO -> URL della pagina del giorno."""
    soup = BeautifulSoup(fetch(INDEX_URL), 'html.parser')
    out = {}
    for a in soup.find_all('a', title=True):
        m = re.match(r'^(\d{1,2}) (\w+) (\d{4})$', a['title'].strip())
        if not m or m.group(2).lower() not in MESI:
            continue
        d = dt.date(int(m.group(3)), MESI.index(m.group(2).lower()) + 1, int(m.group(1)))
        href = a.get('href', '')
        if href.startswith('/'):
            href = BASE + href
        if href.startswith(BASE):
            out[d.isoformat()] = href
    return out


def pulisci(s):
    s = s.replace('\xa0', ' ')
    s = re.sub(r'[ \t]+', ' ', s)
    s = re.sub(r' *\n *', '\n', s)
    s = re.sub(r' ([,.;:!?»])', r'\1', s)
    return s.strip()


def titolo_sezione(h):
    h = re.sub(r'\s+', ' ', h).strip().rstrip(':')
    if h in TITOLI:
        return TITOLI[h]
    t = h[:1] + h[1:].lower()
    return t.replace(' vangelo', ' Vangelo').replace('liturgia della parola', 'Liturgia della Parola')


def parse(html):
    soup = BeautifulSoup(html, 'html.parser')
    ec = soup.select_one('div.entry-content')
    if ec is None:
        return None
    for bad in ec.select('audio, script, style, noscript, .postimageinsidecontent, #ta-fine-articolo, iframe'):
        bad.decompose()
    # A volte l'intestazione è il testo iniziale di un <h5> senza <strong> (es. «VANGELO Mt 10, 1-10»)
    for h in ec.find_all(['h4', 'h5', 'h6']):
        if h.find('strong'):
            continue
        for br in h.find_all('br'):
            br.replace_with(NavigableString('\n'))
        m = re.match(r"\s*([A-ZÀ-Ù’' ]{4,}?)\s+(\S.*)", h.get_text(), re.S)
        if m:
            h.clear()
            h.append(NavigableString('\n@@H:' + m.group(1).strip() + '@@\n' + m.group(2)))
    # Le intestazioni sono <strong> in maiuscolo; i testi in grassetto minuscolo (es. «Amen») restano nel testo
    for st in ec.find_all('strong'):
        t = st.get_text(' ', strip=True)
        letters = re.sub(r'[^A-Za-zÀ-Ùà-ù]', '', t)
        if len(letters) >= 4 and t == t.upper():
            st.replace_with(NavigableString('\n@@H:' + re.sub(r'\s+', ' ', t) + '@@\n'))
    for br in ec.find_all('br'):
        br.replace_with(NavigableString('\n'))
    for blk in ec.find_all(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'div', 'li']):
        blk.insert_after(NavigableString('\n\n'))
    text = ec.get_text()
    # Intestazioni di un'altra celebrazione scritte in parte in minuscolo
    # (es. «LITURGIA VIGILIARE VESPERTINA dell’Epifania del Signore»)
    text = re.sub(r'(?m)^[ \t\xa0]*((?:MESSA|LITURGIA|CELEBRAZIONE)(?: [A-ZÀ-Ù’\']{2,})+(?: [^\n@]*)?)[ \t\xa0]*$',
                  lambda m: '@@H:' + m.group(1).strip() + '@@', text)
    parts = re.split(r'@@H:(.*?)@@', text)
    principale = sezioni = []
    messe = []
    alternativa = False
    for i in range(1, len(parts), 2):
        head, body = parts[i], pulisci(parts[i + 1])
        lines = body.split('\n')
        sec = {'titolo': titolo_sezione(head)}

        def skip_blank():
            while lines and not lines[0].strip():
                lines.pop(0)
        if alternativa:
            sec['alternativa'] = True
            alternativa = False
        # Riferimento biblico e sottotitolo ("Lettura del profeta Isaia") nelle prime righe
        skip_blank()
        # Letture con il nome del libro come intestazione (es. «GEREMIA» / «3, 6a; 5, 25-31»)
        if lines and SOLO_NUMERI.match(lines[0]) and len(lines[0]) < 80:
            libro = LIBRI.get(re.sub(r'\s+', ' ', head).strip())
            lines[0] = (libro + ' ' if libro else '') + lines[0]
            if sec['titolo'] not in ('Lettura', 'Epistola', 'Vangelo', 'Salmo'):
                sec['titolo'] = 'Lettura'
        elif lines and RIF.match(lines[0]) and sec['titolo'] in ('Profeti', 'Profeta') :
            sec['titolo'] = 'Lettura'
        if lines and RIF.match(lines[0]) and len(lines[0]) < 80:
            sec['rif'] = lines.pop(0).strip()
            skip_blank()
            if lines and len(lines[0]) < 120 and re.match(r'^(Lettura|Lettera|Prima|Seconda|Terza|Dal|Dalla|Inizio)', lines[0]):
                sec['sottotitolo'] = lines.pop(0).strip()
                # «Gv 1, 1-10» con sottotitolo «prima lettera di san Giovanni»: manca il numero del libro
                n = re.search(r'\b(prima|seconda|terza|primo|secondo)\b (lettera|libro)', sec['sottotitolo'], re.I)
                if n and re.match(r'^[A-Z][a-z]', sec['rif']):
                    sec['rif'] = {'prima': '1', 'primo': '1', 'seconda': '2', 'secondo': '2', 'terza': '3'}[n.group(1).lower()] + sec['rif']
        elif lines and sec['titolo'] == 'Lettura vigiliare' and len(lines[0]) < 120:
            sec['sottotitolo'] = lines.pop(0).strip()
        skip_blank()
        testo = '\n'.join(lines)
        testo = re.sub(r'\n{3,}', '\n\n', testo).strip()
        # «oppure» alla fine introduce un testo alternativo nella sezione seguente
        if re.search(r'(^|\n\n)oppure$', testo, re.I):
            testo = re.sub(r'(^|\n\n)oppure$', '', testo, flags=re.I).strip()
            alternativa = True
        # Nei testi in prosa le righe singole sono a capo del sito, non del testo: le uniamo
        paras = [p for p in testo.split('\n\n') if p.strip()]
        sec['testo'] = '\n\n'.join(paras)
        if not sec['testo'] and not sec.get('rif') and re.match(r'^(MESSA|LITURGIA|CELEBRAZIONE|VESPRI)', head.strip()):
            # Intestazione di un'altra celebrazione nello stesso giorno (es. Messa della notte di Natale)
            messe.append({'titolo': re.sub(r'\s+', ' ', head).strip(), 'sezioni': []})
            sezioni = messe[-1]['sezioni']
            continue
        if sec['testo'] or sec.get('rif'):
            sezioni.append(sec)
    title = soup.select_one('h1.entry-title')
    return {
        'titolo': title.get_text(' ', strip=True) if title else '',
        'sezioni': principale,
        'altre_messe': [m for m in messe if m['sezioni']],
    }


def importa(giorno, url):
    path = os.path.join(OUT, giorno + '.json')
    data = parse(fetch(url))
    if not data or not any(s['titolo'] == 'Vangelo' for s in data['sezioni']):
        raise ValueError('pagina senza Vangelo: ' + url)
    if not data['altre_messe']:
        del data['altre_messe']
    data = {'data': giorno, **data,
            'fonte': 'Chiesa di Milano – Letture rito ambrosiano (chiesadimilano.it)',
            'copyright': 'Testi liturgici del rito ambrosiano © Arcidiocesi di Milano; testi biblici © CEI.',
            'url': url}
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    return data


def pota(oggi, tieni=14):
    """Toglie i giorni più vecchi di `tieni` giorni, come per la Liturgia delle Ore."""
    limite = (oggi - dt.timedelta(days=tieni)).isoformat()
    for f in os.listdir(OUT):
        if re.match(r'^\d{4}-\d{2}-\d{2}\.json$', f) and f[:-5] < limite:
            os.remove(os.path.join(OUT, f))


def main():
    start = dt.date.fromisoformat(sys.argv[1]) if len(sys.argv) > 1 else dt.date.today()
    days = int(sys.argv[2]) if len(sys.argv) > 2 else 40
    os.makedirs(OUT, exist_ok=True)
    cal = calendario()
    print('giorni nel calendario:', len(cal), min(cal), '→', max(cal))
    ok = err = 0
    for n in range(days):
        g = (start + dt.timedelta(days=n)).isoformat()
        if g not in cal:
            print(g, 'non presente nel calendario')
            continue
        path = os.path.join(OUT, g + '.json')
        if os.path.exists(path) and (dt.date.fromisoformat(g) - dt.date.today()).days > 3:
            continue
        try:
            d = importa(g, cal[g])
            ok += 1
            print(g, d['titolo'], '·', ', '.join(s['titolo'] + (' ' + s['rif'] if s.get('rif') else '') for s in d['sezioni'] if s.get('rif')))
        except Exception as e:  # noqa: BLE001
            err += 1
            print(g, 'ERRORE', e, file=sys.stderr)
        time.sleep(1)
    pota(dt.date.today())
    files = sorted(f[:-5] for f in os.listdir(OUT) if re.match(r'\d{4}-\d{2}-\d{2}\.json$', f))
    with open(os.path.join(OUT, 'indice.json'), 'w', encoding='utf-8') as f:
        json.dump(files, f)
    print('importati', ok, 'errori', err, 'totale file', len(files))
    if ok == 0 and err > 0:
        sys.exit(1)


if __name__ == '__main__':
    main()
