#!/usr/bin/env python3
"""Importa la Liturgia delle Ore (rito romano e ambrosiano).

Uso (dalla radice del repository):
    python3 tools/importa_ore.py                      # da oggi per i prossimi 40 giorni, entrambi i riti
    python3 tools/importa_ore.py 2026-12-01 60        # da una data per N giorni
    python3 tools/importa_ore.py 2026-12-01 7 romano  # un solo rito (romano | ambrosiano)
    aggiungere --forza per scaricare di nuovo i giorni già presenti

Fonti:
  rito romano     https://www.chiesacattolica.it/la-liturgia-delle-ore/ (CEI)
  rito ambrosiano https://www.chiesadimilano.it/liturgia-delle-ore (Arcidiocesi di Milano)

Scrive assets/data/ore/<rito>/AAAA-MM-GG.json:
  {data, titolo, fonte, copyright, url, ore: [{id, nome, html}]}
e aggiorna assets/data/ore/<rito>/indice.json. L'HTML delle ore è ripulito: restano solo
pochi tag (p, br, strong, em, h4, span) con classi del sito, nessun attributo esterno.
I testi sono protetti da diritti: si pubblicano con l'autorizzazione già ottenuta.
Richiede beautifulsoup4.
"""
import datetime as dt
import json
import os
import re
import sys
import time
import urllib.request

from bs4 import BeautifulSoup, NavigableString, Tag, Comment

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'data', 'ore')
UA = {'User-Agent': 'Mozilla/5.0 (compatible; PaneEParolaLiturgia/1.0; +https://centro-chiesa.it)'}

CEI = 'https://www.chiesacattolica.it/la-liturgia-delle-ore/?data-liturgia={d}'
CEI_ORA = 'https://www.chiesacattolica.it/la-liturgia-delle-ore/?data-liturgia={d}&ora={o}'
MILANO = 'https://www.chiesadimilano.it/liturgia-delle-ore'

NOMI_ROMANO = {
    'invitatorio': 'Invitatorio',
    'ufficio-delle-letture': 'Ufficio delle letture',
    'lodi-mattutine': 'Lodi mattutine',
    'ora-media': 'Ora media',
    'vespri': 'Vespri',
    'primi-vespri': 'Primi Vespri',
    'secondi-vespri': 'Vespri',
    'compieta': 'Compieta',
    'compieta-dopo-i-primi-vespri': 'Compieta (dopo i Primi Vespri)',
    'compieta-dopo-i-secondi-vespri': 'Compieta',
}
# Un giorno con meno ore di così è incompleto
ORE_ATTESE = {'romano': 6, 'ambrosiano': 5}
ID_AMBROSIANO = {'UDL': 'ufficio-delle-letture', 'LODI': 'lodi-mattutine', 'ORAMEDIA': 'ora-media',
                 'VESPR0': 'vespri', 'VESPRI': 'vespri', 'COMPIETA': 'compieta'}

# Classi dei siti di origine -> (tag, classe) nel nostro HTML
CLASSI = {
    'lo_titolo': ('h4', 'ore-titolo'),
    'lo_sottotitolo': ('p', 'ore-sub'),
    'lo_sottotitolonoi': ('p', 'ore-sub'),
    'lo_antifona': ('span', 'ore-ant'),
    'lo_rosso': ('span', 'rubric'),
    'lo_nota': ('p', 'ore-nota'),
    'lo_rif': ('p', 'ore-rif'),
    'lo_versetto': ('p', 'ore-v'),
    'lo_normal': ('span', None),
}
TENUTI = {'p': 'p', 'br': 'br', 'strong': 'strong', 'b': 'strong', 'em': 'em', 'i': 'em',
          'h2': 'h4', 'h3': 'h4', 'h4': 'h4', 'h5': 'h4', 'h6': 'h4'}
BLOCCHI = {'p', 'h4'}
MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto',
        'settembre', 'ottobre', 'novembre', 'dicembre']


def fetch(url, tries=5):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=90) as r:
                return r.read().decode('utf-8', 'replace')
        except Exception as e:  # noqa: BLE001
            if i == tries - 1:
                raise
            print('  riprovo', url, e, file=sys.stderr)
            time.sleep(5 * (i + 1))


# ---------------------------------------------------------------- pulizia HTML

def _pulisci_nodo(node, soup):
    """Trasforma ricorsivamente un nodo in HTML del sito (tag e classi ammessi)."""
    for child in list(node.children):
        if isinstance(child, Comment):
            child.extract()
            continue
        if isinstance(child, NavigableString):
            continue
        if not isinstance(child, Tag):
            child.extract()
            continue
        if child.name in ('script', 'style', 'iframe', 'audio', 'img', 'form', 'button', 'noscript', 'svg', 'ul', 'nav'):
            child.decompose()
            continue
        _pulisci_nodo(child, soup)
        cls = next((c for c in (child.get('class') or []) if c in CLASSI), None)
        style = (child.get('style') or '').replace(' ', '').lower()
        if cls:
            tag, klass = CLASSI[cls]
        elif child.name in TENUTI:
            tag, klass = TENUTI[child.name], None
        elif child.name in ('div', 'span') and ('color:#c42b25' in style or 'color:#ff0000' in style or 'color:red' in style):
            tag, klass = ('p' if child.name == 'div' else 'span'), 'rubric'
        elif child.name == 'div':
            tag, klass = 'p', None
        else:
            child.unwrap()
            continue
        child.name = tag
        child.attrs = {'class': [klass]} if klass else {}


def _linearizza(root):
    """Trasforma l'albero (già ripulito) in una sequenza piatta di blocchi <p>/<h4>:
    un blocco dentro un altro blocco chiude quello esterno, che riprende dopo."""
    blocchi = []
    cur = {'tag': 'p', 'cls': None, 'html': []}

    def chiudi(tag, cls):
        nonlocal cur
        if ''.join(cur['html']).strip():
            blocchi.append(cur)
        cur = {'tag': tag, 'cls': cls, 'html': []}

    def visita(node, tag, cls):
        for c in node.children:
            if isinstance(c, NavigableString):
                cur['html'].append(html_escape(str(c)))
            elif c.name in BLOCCHI:
                k = (c.get('class') or [None])[0]
                chiudi(c.name, k)
                visita(c, c.name, k)
                chiudi(tag, cls)
            elif c.name == 'br':
                cur['html'].append('<br>')
            else:
                k = (c.get('class') or [None])[0]
                attr = ' class="%s"' % k if k else ''
                if c.find(BLOCCHI):  # elemento in linea che contiene blocchi: lo sciogliamo
                    visita(c, tag, cls)
                else:
                    cur['html'].append('<%s%s>' % (c.name, attr))
                    visita(c, tag, cls)
                    cur['html'].append('</%s>' % c.name)
    visita(root, 'p', None)
    chiudi('p', None)
    return blocchi


def html_escape(t):
    return t.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')


def pulisci_html(fragment):
    soup = BeautifulSoup(fragment, 'html.parser')
    _pulisci_nodo(soup, soup)
    righe = []
    for b in _linearizza(soup):
        attr = ' class="%s"' % b['cls'] if b['cls'] else ''
        righe.append('<%s%s>%s</%s>' % (b['tag'], attr, ''.join(b['html']), b['tag']))
    html = '\n'.join(righe)
    html = html.replace('\xa0', ' ').replace('\u200b', '')
    html = re.sub(r'[ \t\r]+', ' ', html)
    html = re.sub(r' *\n(?!<p|<h4)', ' ', html)
    for _ in range(3):
        html = re.sub(r'\s*<br>\s*</(strong|em|span)>', r'</\1><br>', html)
    html = re.sub(r'(<br>\s*)+(</p>|</h4>)', r'\2', html)
    html = re.sub(r'(<p[^>]*>|<h4[^>]*>)\s*(<br>\s*)+', r'\1', html)
    html = re.sub(r'\s*<br>\s*', '<br>', html)
    html = re.sub(r'(<br>){3,}', '<br><br>', html)
    for _ in range(3):
        html = re.sub(r'<(strong|em|span)( class="[^"]*")?>\s*</\1>', '', html)
        html = re.sub(r'<(p|h4)( class="[^"]*")?>\s*(<br>)*\s*</\1>\n?', '', html)
    html = re.sub(r'(<span[^>]*>)<br>', r'<br>\1', html)
    html = re.sub(r'<(p|h4)([^>]*)> +', r'<\1\2>', html)
    html = re.sub(r' +</(p|h4)>', r'</\1>', html)
    return html.strip()


# ---------------------------------------------------------------- rito romano

def romano(giorno):
    d = giorno.replace('-', '')
    first = fetch(CEI.format(d=d))
    s = BeautifulSoup(first, 'html.parser')
    ore = []
    for a in s.select('.cci-liturgia-ore-menu a[data-liturgiatitolo]'):
        oid = a['data-liturgiatitolo']
        if oid not in [o[0] for o in ore]:
            ore.append((oid, re.sub(r'\s+', ' ', a.get_text(' ', strip=True))))
    if not ore:
        raise ValueError('nessuna ora nel menu')
    titolo_el = s.select_one('.cci-opere-giorni-liturgia')
    out = {'data': giorno, 'titolo': re.sub(r'\s+', ' ', titolo_el.get_text(' ', strip=True)) if titolo_el else '',
           'fonte': 'CEI – Liturgia delle Ore (chiesacattolica.it)',
           'copyright': 'Testi della Liturgia delle Ore © Fondazione di Religione Santi Francesco d’Assisi e Caterina da Siena (CEI).',
           'url': CEI.format(d=d), 'ore': []}
    for oid, label in ore:
        html = fetch(CEI_ORA.format(d=d, o=oid))
        page = BeautifulSoup(html, 'html.parser')
        body = page.select_one('.cci-liturgia-ore')
        if body is None:
            raise ValueError('ora senza testo: ' + oid)
        testo = pulisci_html(body.decode_contents())
        if len(testo) < 200:
            raise ValueError('testo troppo corto: ' + oid)
        out['ore'].append({'id': oid, 'nome': NOMI_ROMANO.get(oid, label), 'html': testo})
        time.sleep(0.5)
    return out


# ---------------------------------------------------------------- rito ambrosiano

def calendario_ambrosiano():
    """Mappa data ISO -> URL della pagina del giorno (dal calendario del sito)."""
    s = BeautifulSoup(fetch(MILANO), 'html.parser')
    out = {}
    for a in s.select('a[data-date][href]'):
        if 'giorno_liturgia_ore' not in a['href']:
            continue
        y, m, g = (int(x) for x in a['data-date'].split('-'))
        out[dt.date(y, m, g).isoformat()] = a['href']
    return out


def _nome_ambrosiano(h3, oid):
    t = re.sub(r'\s+', ' ', h3).strip().lower()
    t = t[:1].upper() + t[1:]
    return t.replace('vespri', 'Vespri').replace('Ora media', 'Ora media')


def ambrosiano(giorno, url):
    s = BeautifulSoup(fetch(url), 'html.parser')
    titolo = s.select_one('h1.entry-title') or s.find('title')
    titolo = re.sub(r'\s*-\s*Chiesa di Milano\s*$', '', titolo.get_text(' ', strip=True)) if titolo else ''
    out = {'data': giorno, 'titolo': titolo,
           'fonte': 'Chiesa di Milano – Liturgia delle Ore ambrosiana (chiesadimilano.it)',
           'copyright': 'Testi della Liturgia delle Ore ambrosiana © Arcidiocesi di Milano; testi biblici © CEI.',
           'url': url, 'ore': []}
    for sec in s.select('div.spaziolodi[id]'):
        h3 = sec.find('h3')
        nome = h3.get_text(' ', strip=True) if h3 else sec['id']
        if h3:
            h3.decompose()
        oid = ID_AMBROSIANO.get(sec['id'].upper(), re.sub(r'[^a-z]+', '-', nome.lower()).strip('-'))
        for a in sec.find_all('a'):
            if 'inizio' in a.get_text().lower():
                (a.find_parent('p') or a).decompose()
        # Le intestazioni (INNO, SALMODIA, ORAZIONE...) sono <strong> in maiuscolo: diventano titoli
        for st in sec.find_all('strong'):
            righe = [r.strip() for r in st.get_text('\n').split('\n') if r.strip()]
            lettere = re.sub(r'[^A-Za-zÀ-Ùà-ù]', '', righe[0]) if righe else ''
            if len(lettere) >= 4 and righe[0] == righe[0].upper():
                st.name = 'div'
                st['class'] = ['lo_titolo']
        testo = pulisci_html(sec.decode_contents())
        # il primo titolo ripete il nome dell'ora: lo togliamo
        testo = re.sub(r'^<h4 class="ore-titolo">[^<]{0,60}(<br>[^<]{0,60})?</h4>\n?', '', testo)
        if len(testo) < 200:
            continue
        ids = [o['id'] for o in out['ore']]
        if oid in ids:
            oid += '-' + str(ids.count(oid) + 1)
        out['ore'].append({'id': oid, 'nome': _nome_ambrosiano(nome, oid), 'html': testo})
    if not out['ore']:
        raise ValueError('nessuna ora: ' + url)
    return out


# ---------------------------------------------------------------- main

def salva(rito, data):
    d = os.path.join(OUT, rito)
    os.makedirs(d, exist_ok=True)
    with open(os.path.join(d, data['data'] + '.json'), 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))


def ore_salvate(path):
    """Quante ore ci sono nel file del giorno (0 se il file manca)."""
    if not os.path.exists(path):
        return 0
    with open(path, encoding='utf-8') as f:
        return len(json.load(f)['ore'])


def aggiorna_indice(rito):
    d = os.path.join(OUT, rito)
    if not os.path.isdir(d):
        return
    giorni = sorted(f[:-5] for f in os.listdir(d) if re.match(r'^\d{4}-\d\d-\d\d\.json$', f))
    with open(os.path.join(d, 'indice.json'), 'w', encoding='utf-8') as f:
        json.dump(giorni, f)


def pota(rito, oggi, tieni=14):
    """Toglie i giorni più vecchi di `tieni` giorni, per non far crescere il repository."""
    d = os.path.join(OUT, rito)
    if not os.path.isdir(d):
        return
    limite = (oggi - dt.timedelta(days=tieni)).isoformat()
    for f in os.listdir(d):
        if re.match(r'^\d{4}-\d\d-\d\d\.json$', f) and f[:-5] < limite:
            os.remove(os.path.join(d, f))


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    forza = '--forza' in sys.argv
    start = dt.date.fromisoformat(args[0]) if args else dt.date.today()
    days = int(args[1]) if len(args) > 1 else 40
    riti = [args[2]] if len(args) > 2 else ['romano', 'ambrosiano']
    errori = 0
    for rito in riti:
        cal = calendario_ambrosiano() if rito == 'ambrosiano' else None
        if cal:
            print('ambrosiano: calendario', min(cal), '→', max(cal))
        for n in range(days):
            g = (start + dt.timedelta(days=n)).isoformat()
            path = os.path.join(OUT, rito, g + '.json')
            vecchie = ore_salvate(path)
            # Le fonti a volte pubblicano prima solo una parte delle ore, o le correggono:
            # si riscaricano i giorni incompleti e i prossimi tre giorni.
            vicino = 0 <= (dt.date.fromisoformat(g) - dt.date.today()).days <= 3
            if vecchie >= ORE_ATTESE[rito] and not vicino and not forza:
                continue
            try:
                if rito == 'romano':
                    data = romano(g)
                else:
                    if g not in cal:
                        print(rito, g, 'non ancora pubblicato')
                        continue
                    data = ambrosiano(g, cal[g])
                if len(data['ore']) < vecchie:
                    print(rito, g, 'la fonte ha meno ore di quelle salvate: non sovrascritto')
                    continue
                salva(rito, data)
                print(rito, g, data['titolo'][:60], '·', len(data['ore']), 'ore')
            except Exception as e:  # noqa: BLE001
                errori += 1
                print(rito, g, 'ERRORE', e, file=sys.stderr)
        pota(rito, dt.date.today())
        aggiorna_indice(rito)
    if errori:
        print(errori, 'errori', file=sys.stderr)


if __name__ == '__main__':
    main()
