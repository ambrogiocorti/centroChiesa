# Centro Chiesa

Sito statico ([centro-chiesa.it](https://centro-chiesa.it)) che spiega la fede cattolica in modo semplice: Bibbia con commenti per i giovani, liturgia del giorno, colori e paramenti, struttura della Chiesa e catechismo.

## Pagine

| Pagina | Contenuto |
| --- | --- |
| `index.html` | Home: liturgia di oggi, accesso alle sezioni, contatti |
| `bibbia.html` | Indice dei 73 libri con ricerca e scelta del capitolo |
| `capitolo.html?libro=lc&cap=15` | Capitolo: sintesi, testo (quando presente), commento e domande |
| `giorno.html` | Tempo liturgico, colore e celebrazione di una data (rito romano, 1962, ambrosiano) |
| `paramenti.html` | Significato dei colori liturgici e dei paramenti |
| `chiesa.html` | Mappa della Chiesa, gerarchia, storia, glossario |
| `dettaglio-chiesa.html?id=pope` | Schede di approfondimento |
| `catechismo.html`, `lezione-catechismo.html?lezione=1-1` | Percorsi per anno e lezioni |

## Struttura

```
assets/
  css/style.css          stile unico, tema chiaro/scuro
  js/main.js             menu e footer comuni, utilità (CC.*)
  js/lang.js             traduzioni EN (l'italiano è nell'HTML)
  js/theme.js            tema chiaro/scuro
  js/bible-menu.js       voce "Bibbia" con sottomenu
  js/liturgy.js          calcolo di tempo, colore e solennità
  js/*-loader.js         caricatori di capitoli, lezioni, schede
  data/libri.json        libri e numero di capitoli
  data/commenti.json     commenti per capitolo (chiave "libro-capitolo")
  data/catechismo.json   anni e lezioni
  data/chiesa.json       schede della sezione Chiesa
  data/bibbia/           testo dei capitoli (elencati in indice.json)
  img/                   logo, favicon, segnaposto
```

## Aggiungere contenuti

- **Commento a un capitolo**: aggiungi una voce in `assets/data/commenti.json`, ad esempio `"mc-4": { "tema", "sintesi", "commento": [...], "domande": [...] }`.
- **Testo biblico**: il testo CEI 2008 completo (1.328 capitoli, note escluse) è in `assets/data/bibbia/<libro>-<capitolo>.json`, pubblicato con l'autorizzazione della parrocchia. Si rigenera con `python3 tools/importa_cei.py [id libri]` (richiede `beautifulsoup4` e accesso a bibbiaedu.it; salta i capitoli già presenti). La dicitura di copyright è in `assets/data/bibbia/info.json`. I versetti assenti nei manoscritti più antichi (es. Mt 17,21) sono marcati `"omesso": true`.
- **Lezione di catechismo**: aggiungi un oggetto nell'array `lezioni` dell'anno in `assets/data/catechismo.json`.
- **Scheda della Chiesa**: aggiungi una chiave in `assets/data/chiesa.json` e il link `dettaglio-chiesa.html?id=<chiave>` in `chiesa.html`.

## Sviluppo locale

Le pagine caricano i dati con `fetch`, quindi serve un piccolo server:

```
python3 -m http.server 8000
```

e poi apri http://localhost:8000.

## Licenza

Vedi [LICENSE.md](LICENSE.md).
